// @vitest-environment node
// What each fetch job does when a service answers with something other than the recorded
// shape. Every case starts from a REAL recording (../fixtures/README.md) and changes one thing;
// the comment on each case says what was changed and where the shape of the failure comes from
// (the publisher's documentation, a recorded reply, or neither). In every case the job must
// stop with a message a maintainer can act on. A stopped job changes nothing (run.test.js).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSources } from "../../registry/lib.mjs";
import * as treasury from "./treasury-fx.mjs";
import * as realYield from "./treasury-real-yield.mjs";
import * as worldBank from "./worldbank-price-levels.mjs";
import * as eurostat from "./eurostat-price-levels.mjs";
import * as pensioner from "./eurostat-pensioner-coefficients.mjs";
import { assertEurostatDataset, cellFlag, eurostatMessage, excerpt, readBody, readJson } from "./shared.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..");
const raw = (name) => readFileSync(join(root, "tools", "refresh", "fixtures", name), "utf8");
const json = (name) => JSON.parse(raw(name));
const { sources } = loadSources(join(root, "data"));
const ctx = { url: "https://example.org/recorded", retrieved: "2026-12-25" };
const reply = (body, { ok = true, status = 200 } = {}) => ({ ok, status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });
const HTML = "<!DOCTYPE html><html><head><title>Site maintenance</title></head><body>Back soon</body></html>";

describe("reading a reply (shared helpers)", () => {
  it("an HTTP error stops with the status and the start of the body", async () => {
    await expect(readBody(reply("Too  many\nrequests", { ok: false, status: 429 }), "https://example.org/api")).rejects.toThrow("HTTP 429 from https://example.org/api: Too many requests");
    await expect(readBody({ ok: false, status: 503 }, "https://example.org/api")).rejects.toThrow(/^HTTP 503 from https:\/\/example.org\/api$/);
  });
  it("a page of HTML or an empty body with HTTP 200 is not JSON, and says so", async () => {
    await expect(readJson(reply(HTML), "https://example.org/api")).rejects.toThrow(/answered HTTP 200 but the body is not JSON \(it starts: <!DOCTYPE html>/);
    await expect(readJson(reply(""), "https://example.org/api")).rejects.toThrow(/nothing, the body is empty/);
    expect(await readJson(reply({ a: 1 }), "https://example.org/api")).toEqual({ a: 1 });
  });
  it("keeps an excerpt to one short line", () => {
    expect(excerpt("a\n\n  b   c", 4)).toBe("a b ");
    expect(excerpt(undefined)).toBe("");
  });
});

describe("treasury-fx: replies that are not the recorded shape", () => {
  const src = sources[treasury.source];
  const body = () => json("treasury-fx.response.json");

  it("the recording itself is one page, which the job requires", () => {
    expect(body().meta["total-pages"]).toBe(1);
    expect(treasury.parse(body(), src, ctx).length).toBeGreaterThan(0);
  });
  it("more than one page: rows are missing from the answer, so stop (meta.total-pages is in the documentation and the recording)", () => {
    const b = body();
    b.meta["total-pages"] = 3;
    expect(() => treasury.parse(b, src, ctx)).toThrow(/response has 3 pages; this job reads one page only/);
  });
  it("no paging information at all: the shape has changed", () => {
    const b = body();
    delete b.meta;
    expect(() => treasury.parse(b, src, ctx)).toThrow(/no meta.total-pages; the shape of the answer has changed/);
  });
  it("an error object in the body (documented shape: error and message)", () => {
    expect(() => treasury.parse({ error: "Invalid Query Param", message: "Invalid query parameter 'fields' with value 'x'." }, src, ctx))
      .toThrow("the API answered with an error: Invalid Query Param (Invalid query parameter 'fields' with value 'x'.)");
  });
  it("a missing figure, which the documentation says arrives as the text \"null\"", () => {
    const b = body();
    b.data[1].exchange_rate = "null";
    expect(() => treasury.parse(b, src, ctx)).toThrow(/unreadable row for Euro Zone-Euro/);
  });
  it("a figure that is a number instead of text, zero, negative or blank (not documented; refused because it is not the recorded shape)", () => {
    for (const bad of [0.881, "0", "-1.2", " ", null]) {
      const b = body();
      b.data[1].exchange_rate = bad;
      expect(() => treasury.parse(b, src, ctx), String(bad)).toThrow(/unreadable row/);
    }
  });
  it("an empty list of rows", () => {
    const b = body();
    b.data = [];
    expect(() => treasury.parse(b, src, ctx)).toThrow(/no rows returned for: Euro Zone-Euro, Mexico-Peso/);
  });
  it("fetchLatest: an HTML page with HTTP 200, and an HTTP error with the service's own words", async () => {
    await expect(treasury.fetchLatest({ fetch: async () => reply(HTML), source: src, today: "2027-01-03" })).rejects.toThrow(/body is not JSON/);
    await expect(treasury.fetchLatest({ fetch: async () => reply({ error: "Invalid Query Param", message: "bad filter" }, { ok: false, status: 400 }), source: src, today: "2027-01-03" }))
      .rejects.toThrow(/HTTP 400 from .*rates_of_exchange: \{"error":"Invalid Query Param"/);
    const ok = await treasury.fetchLatest({ fetch: async () => reply(body()), source: src, today: "2027-01-03" });
    expect(ok.length).toBe(6);
  });
});

describe("treasury-real-yield: replies that are not the recorded shape", () => {
  const src = sources[realYield.source];
  const xml = raw("treasury-real-yield.response.xml");

  it("the recording reads fully: as many days read as entries in the document", () => {
    expect(realYield.readEntries(xml)).toHaveLength(18);
  });
  it("an entry written another way is not skipped silently (not documented; the count must match)", () => {
    const changed = xml.replace("<entry>", '<entry xml:lang="en">');
    expect(() => realYield.readEntries(changed)).toThrow(/the feed has 18 entries but 17 could be read; the shape of the feed has changed/);
  });
  it("no figure for the chosen maturity, as an empty element or as a null element (neither is in the recording; both stop the job)", () => {
    const blanked = xml.replace(/<d:TC_10YEAR([^>]*)>[^<]*<\/d:TC_10YEAR>/g, "<d:TC_10YEAR$1></d:TC_10YEAR>");
    expect(blanked).not.toBe(xml);
    expect(() => realYield.parse(blanked, src, ctx)).toThrow(/no readable TC_10YEAR for \d{4}-\d{2}-\d{2}/);
    const nulled = xml.replace(/<d:TC_10YEAR([^>]*)>[^<]*<\/d:TC_10YEAR>/g, '<d:TC_10YEAR m:null="true" />');
    expect(() => realYield.parse(nulled, src, ctx)).toThrow(/no readable TC_10YEAR/);
  });
  it("a page of HTML with HTTP 200, an empty body, and an HTTP error", async () => {
    expect(() => realYield.parse(HTML, src, ctx)).toThrow(/response is not an Atom feed \(it starts: <!DOCTYPE html>/);
    await expect(realYield.fetchLatest({ fetch: async () => reply(""), source: src, today: "2027-01-03" })).rejects.toThrow(/not an Atom feed \(it starts: nothing, the body is empty\)/);
    await expect(realYield.fetchLatest({ fetch: async () => reply("Service Unavailable", { ok: false, status: 503 }), source: src, today: "2027-01-03" })).rejects.toThrow(/HTTP 503 from .*: Service Unavailable/);
  });
});

describe("worldbank-price-levels: replies that are not the recorded shape", () => {
  const src = sources[worldBank.source];
  const body = () => json("worldbank-price-levels.response.json");

  it("the recording parses", () => {
    expect(worldBank.parse(body(), src, ctx).length).toBeGreaterThan(0);
  });
  it("anything that is not the [paging, rows] pair is shown as received (the JSON error shape is not documented, so it is not interpreted)", () => {
    const madeUp = [{ message: [{ id: "120", key: "Invalid value", value: "The provided parameter value is not valid" }] }];
    expect(() => worldBank.parse(madeUp, src, ctx)).toThrow(/not the \[paging, rows\] pair.*it starts: \[\{"message":\[\{"id":"120"/);
    expect(() => worldBank.parse({}, src, ctx)).toThrow(/not the \[paging, rows\] pair/);
  });
  it("paging information with no rows", () => {
    expect(() => worldBank.parse([{ page: 0, pages: 0, per_page: 0, total: 0 }, null], src, ctx)).toThrow(/the API returned no rows \(it reports a total of 0\)/);
  });
  it("more than one page", () => {
    const b = body();
    b[0].pages = 2;
    expect(() => worldBank.parse(b, src, ctx)).toThrow(/response has 2 pages; this job reads one page only/);
  });
  it("a figure that arrives as text, and a year that is not a year", () => {
    const wanted = new Set(src.job_config.countries.map((c) => c.iso3));
    const a = body();
    const row = a[1].find((r) => wanted.has(r.countryiso3code) && r.value !== null);
    row.value = String(row.value);
    expect(() => worldBank.parse(a, src, ctx)).toThrow(/unreadable row for [A-Z]{3}/);
    const b = body();
    b[1].find((r) => wanted.has(r.countryiso3code) && r.value !== null).date = "2025Q1";
    expect(() => worldBank.parse(b, src, ctx)).toThrow(/unreadable row/);
  });
  it("every year empty for one country", () => {
    const b = body();
    for (const r of b[1]) if (r.countryiso3code === "PRT") r.value = null;
    expect(() => worldBank.parse(b, src, ctx)).toThrow(/no values returned for: PRT/);
  });
  it("fetchLatest: an HTML page with HTTP 200", async () => {
    await expect(worldBank.fetchLatest({ fetch: async () => reply(HTML), source: src, today: "2027-01-03" })).rejects.toThrow(/body is not JSON/);
  });
});

describe("the two Eurostat jobs: replies that are not the recorded shape", () => {
  const src = sources[eurostat.source];
  const pSrc = sources[pensioner.source];
  const body = () => json("eurostat-price-levels.response.json");
  const pBody = () => json("eurostat-pensioner-coefficients.response.json");
  const error = () => json("eurostat-error.response.json");

  it("a recorded error reply (a request the service refused on 2026-12-25) stops both jobs with Eurostat's own words", () => {
    expect(eurostatMessage(error())).toBe('Eurostat answered with an error (id 150): INVALID_QUERY_DIMENSION: Query is invalid as per its structure\'s definition. Dimension "PPP_CAT" is not defined');
    expect(() => eurostat.parse(error(), src, ctx)).toThrow(/Eurostat answered with an error \(id 150\): INVALID_QUERY_DIMENSION/);
    expect(() => pensioner.parse(error(), pSrc, ctx)).toThrow(/Eurostat answered with an error \(id 150\)/);
  });
  it("the error and the try-again-later notice in the form Eurostat's guide prints (not recorded)", () => {
    expect(eurostatMessage({ error: { status: "400", label: "'geo' parameter and 'geoLevel' parameter cannot be set at the same time." } })).toMatch(/^Eurostat answered with an error: 'geo' parameter/);
    const notice = { warning: { status: 413, label: "ASYNCHRONOUS_RESPONSE. Your request will be treated asynchronously. Please try again later." } };
    expect(() => eurostat.parse(notice, src, ctx)).toThrow(/a notice instead of data: ASYNCHRONOUS_RESPONSE.*Nothing was read; the next run asks again/);
    expect(eurostatMessage(body())).toBeNull();
  });
  it("fetchLatest: an HTTP 400 carries the body's text into the message", async () => {
    await expect(eurostat.fetchLatest({ fetch: async () => reply(raw("eurostat-error.response.json"), { ok: false, status: 400 }), source: src, today: "2027-01-03" }))
      .rejects.toThrow(/HTTP 400 from .*prc_ppp_ind_1: \{ "error": \[\{"status": 400,"id": 150/);
    await expect(pensioner.fetchLatest({ fetch: async () => reply(HTML), source: pSrc, today: "2027-01-03" })).rejects.toThrow(/body is not JSON/);
    expect(await eurostat.fetchLatest({ fetch: async () => reply(body()), source: src, today: "2027-01-03" })).toHaveLength(27);
  });
  it("a reply from another dataset than the one the source record names", () => {
    const b = pBody();
    b.extension.id = "PRC_COLC_TOT";
    expect(() => pensioner.parse(b, pSrc, ctx)).toThrow(/asked for dataset PRC_COLC_NAT, response says it is PRC_COLC_TOT/);
    expect(() => assertEurostatDataset({ ...body(), size: [1, 1] }, src)).toThrow(/lists 5 dimensions but 2 sizes/);
  });
  it("a figure that arrives as text, and an empty value map", () => {
    const b = body();
    b.value["0"] = "55.7";
    expect(() => eurostat.parse(b, src, ctx)).toThrow(/unreadable cell for BG 2023: "55.7"/);
    const empty = body();
    empty.value = {};
    expect(() => eurostat.parse(empty, src, ctx)).toThrow(/no values returned for: BG, RO, EL, PT, ES, IT, FR, AT, NL/);
    const p = pBody();
    p.value[Object.keys(p.value)[0]] = "100";
    expect(() => pensioner.parse(p, pSrc, ctx)).toThrow(/unreadable cell/);
  });
  it("a second code in a pinned dimension, and a period that is not a year", () => {
    const b = body();
    b.dimension.ppp_cat18.category.index = { A01: 0, A0101: 1 };
    expect(() => eurostat.parse(b, src, ctx)).toThrow(/expected ppp_cat18=A01, response has A01, A0101/);
    const q = body();
    q.dimension.time.category.index = { "2023-Q1": 0, 2024: 1, 2025: 2 };
    expect(() => eurostat.parse(q, src, ctx)).toThrow(/unreadable cell for BG 2023-Q1/);
  });
  it("a cell flag, when Eurostat sends one, is shown to the reviewer in the evidence (JSON-stat's status map; none in the recordings)", () => {
    expect(cellFlag(body(), 0)).toBe("");
    const b = body();
    b.status = { 2: "p" };
    const flagged = eurostat.parse(b, src, ctx).find((x) => x.paramId === "econ.eu.price_level.bg" && x.effective === "2025-01-01");
    expect(flagged.evidence.excerpt).toContain('Eurostat flag "p"');
    expect(eurostat.parse(b, src, ctx).filter((x) => x.evidence.excerpt.includes("Eurostat flag"))).toHaveLength(1);
  });
});

// Issue 79: the recordings on file were captured through a browser, and two were re-keyed from
// what it showed. The first live run should save raw replies. Each keyless source therefore
// lists, under `probes`, the exact request its job makes, so that
//   pnpm data:refresh --source <id> --record-fixture
// saves the service's own bytes for the same question the job asks.
describe("each keyless job source can record a raw reply for the job's own request", () => {
  const jobs = { [treasury.source]: treasury, [realYield.source]: realYield, [worldBank.source]: worldBank, [eurostat.source]: eurostat, [pensioner.source]: pensioner };

  it("covers the five jobs that need no key; the three that need one have their own tests", () => {
    const withJob = Object.entries(sources).filter(([, s]) => s.job);
    const keyless = withJob.filter(([, s]) => s.auth.type === "none").map(([id]) => id).sort();
    expect(keyless).toEqual(Object.keys(jobs).sort());
    // BLS, BEA and HUD: keyed-jobs.test.js.
    expect(withJob.filter(([, s]) => s.auth.type !== "none").map(([id]) => id).sort()).toEqual(["bea.regional-price-parities", "bls.public-data-api", "hud.fair-market-rents"]);
  });
  it("the probe is the request the job builds from the source record (for 25 December 2026)", () => {
    for (const [id, job] of Object.entries(jobs)) {
      const src = sources[id];
      const probe = (src.probes ?? []).find((p) => p.name === "job-request");
      expect(probe, `${id} needs a job-request probe`).toBeTruthy();
      expect(probe.method).toBe("GET");
      const expected = id === realYield.source ? job.requestUrl(src, "202612") : job.requestUrl(src, "2026-12-25");
      expect(probe.url, id).toBe(expected);
      expect(probe.url).not.toContain("{KEY}");
    }
  });
  it("a job is called live-tested only with the run that proved it: a date, the run's address and what it did", () => {
    for (const id of Object.keys(jobs)) {
      const s = sources[id];
      expect(s.job_status, id).toBe("live-tested");
      expect(s.job_live_run.date, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(s.job_live_run.run, id).toMatch(/^https:\/\/github\.com\/.+\/actions\/runs\/\d+$/);
      expect(s.job_live_run.result.length, id).toBeGreaterThan(20);
    }
  });
});
