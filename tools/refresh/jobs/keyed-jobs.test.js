// @vitest-environment node
// Parser tests for the three fetch jobs that need a key: BLS, BEA and HUD. The inputs are REAL:
// each fixture is a reply the Data recordings workflow saved from the live service on
// 2026-12-26 (run 51987681898), copied byte for byte from ../fixtures/live/ so that a later
// recording cannot move these tests. No test here calls a service or needs a key.
//
// Nothing here compares a recording with the live data folder (see CLAUDE.md): the expected
// figures are written out below, as read in the recordings.
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { loadSources } from "../../registry/lib.mjs";
import { currentSnapshot, loadReleases } from "../delta.mjs";
import { refresh } from "../run.mjs";
import * as bls from "./bls-cpi.mjs";
import * as bea from "./bea-rpp.mjs";
import * as hud from "./hud-fmr.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..");
const fixtureDir = join(root, "tools", "refresh", "fixtures");
const text = (name) => readFileSync(join(fixtureDir, name), "utf8");
const fixture = (name) => JSON.parse(text(name));
const { sources } = loadSources(join(root, "data"));
const ctx = { url: "https://example.org/recorded", retrieved: "2026-12-26" };
const clone = (x) => JSON.parse(JSON.stringify(x));
const byParam = (proposals) => { const out = {}; for (const p of proposals) (out[p.paramId] ??= {})[p.effective] = p.value; return out; };
const TODAY = "2026-12-26";

// The copies are the recordings: a changed byte fails here before it can mislead a parser test.
const SHA256 = {
  "bls-cpi.response.all-items.json": "3a03103e981dbde1e7de57f6e9f642134356594100ad3f224f59083a1c690ae8",
  "bls-cpi.response.medical-care.json": "94ab2a83b3e3ac1e5fe129edf37ecdfb6b9f580115e134f3e1523e729c0ec6cf",
  "bea-rpp.response.metros.json": "0d4c706397accdc62a9b6e722399a0918a9d2358036f2e80ffe3bf32a848b955",
  "bea-rpp.response.states-rents.json": "6ec443268ab16a86ba625aaab821c92a100439f45f5aa76db865deab28ca4ea8",
  "bea-rpp.response.metros-rents.json": "4e94bb9939a5926a86985c3a8f5fcddda3313493ed1d96c26e8eade6c283449a",
  "bea-rpp.response.states.json": "2956d260a8456efb46be4a70aba1205d31394f681d33cc1581b10c24bba16bf4",
  "hud-fmr.response.ca.json": "44d612eaf7111f43cc76dcbe916e99b4443d76e9c4488997916867f65642b83a",
  "hud-fmr.response.fl.json": "d46551d92cef2a0e78bbbc1c7fb5209d0c02e96ef23d7bc0bcde3641c2159d5e",
  "hud-fmr.response.hi.json": "c8043cc7b3c47dca73198995cbbb0359afed4548c26856a39bf690fa4afb8a3d",
  "hud-fmr.response.ms.json": "938676f10e7ece07ac15fb0852144eca7ebb01e1a16945a45355479e2bf71073",
  "hud-fmr.response.ny.json": "3bf0516942e3d2b74b015e31a5e7d066fffc8ff8216757c545a4463050b71734",
  "hud-fmr.response.ok.json": "95580e2e241b89fef0f93e0653068fddc54fddd3b0f7f82a3d09eb318f0b40ae",
  "hud-fmr.response.tx.json": "417ce2749cc83f0f3300aa99a492cd746d8556d293ddca20a9ef9233ad5f4f1f",
  "hud-fmr.response.wv.json": "a9c165aab6ca4395dae5c07e42987e409df9aff950efd9a8a55529cdc62e03eb",
};

describe("the recorded replies the three jobs are tested against", () => {
  it("are byte for byte the files that were recorded", () => {
    for (const [name, sha] of Object.entries(SHA256)) expect(createHash("sha256").update(text(name)).digest("hex"), name).toBe(sha);
  });
  it("hold no key: BEA's echo of the request shows REDACTED", () => {
    for (const name of Object.keys(SHA256)) {
      expect(text(name), name).not.toMatch(/[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}/);
      expect(text(name), name).not.toMatch(/Bearer |registrationkey/i);
    }
    expect(text("bea-rpp.response.states.json")).toContain('{"ParameterName":"USERID","ParameterValue":"REDACTED"}');
  });
});

describe("bls-cpi job, against the recorded replies", () => {
  const src = sources[bls.source];
  const [allItems, medical] = src.job_config.series;

  it("is the job its source record names, and sends the request that was recorded", () => {
    expect(src.job).toBe("tools/refresh/jobs/bls-cpi.mjs");
    expect(bls.yearRange(src, TODAY)).toEqual({ start: 2007, end: 2026 });
    const probe = (name) => src.probes.find((p) => p.name === name);
    expect(bls.requestBody(src, allItems.id, TODAY, "{KEY}")).toBe(probe("all-items-twenty-years").body);
    expect(bls.requestBody(src, medical.id, TODAY, "{KEY}")).toBe(probe("medical-care-trial").body);
  });
  it("reads the yearly average for each year, exactly as BLS gives it, and nothing monthly", () => {
    const a = byParam(bls.parse(fixture("bls-cpi.response.all-items.json"), allItems, ctx))[allItems.param];
    expect(Object.keys(a)).toHaveLength(19); // 2007 to 2025; 2026 had no yearly average yet
    expect(a["2007-01-01"]).toBe(207.342);
    expect(a["2022-01-01"]).toBe(292.655);
    expect(a["2025-01-01"]).toBe(321.943);
    expect(a["2026-01-01"]).toBeUndefined();
    const m = byParam(bls.parse(fixture("bls-cpi.response.medical-care.json"), medical, ctx))[medical.param];
    expect(Object.keys(m)).toHaveLength(19);
    expect(m["2007-01-01"]).toBe(351.054);
    expect(m["2025-01-01"]).toBe(580.102);
  });
  it("each figure carries the row it came from, and the address kept holds no key", () => {
    const p = bls.parse(fixture("bls-cpi.response.all-items.json"), allItems, ctx).find((x) => x.effective === "2025-01-01");
    expect(JSON.parse(p.evidence.excerpt)).toEqual({ seriesID: "CUUR0000SA0", year: "2025", period: "M13", periodName: "Annual", value: "321.943" });
  });
  it("stops instead of guessing", () => {
    const good = fixture("bls-cpi.response.all-items.json");
    const change = (fn) => { const b = clone(good); fn(b); return () => bls.parse(b, allItems, ctx); };
    expect(change((b) => { b.status = "REQUEST_NOT_PROCESSED"; b.message = ["daily threshold reached"]; })).toThrow(/BLS answered REQUEST_NOT_PROCESSED: daily threshold reached/);
    expect(change((b) => { b.Results.series[0].catalog.series_title = "Something else"; })).toThrow(/is titled "Something else"/);
    expect(change((b) => { delete b.Results.series[0].catalog; })).toThrow(/is titled ""/);
    expect(change((b) => { b.Results.series[0].seriesID = "CUUR0000SAH"; })).toThrow(/response is for CUUR0000SAH/);
    expect(change((b) => { b.Results.series.push(b.Results.series[0]); })).toThrow(/asked for one series, response holds 2/);
    expect(change((b) => { b.Results.series[0].data = b.Results.series[0].data.filter((r) => r.period !== "M13"); })).toThrow(/no yearly average/);
    expect(change((b) => { b.Results.series[0].data.find((r) => r.period === "M13").value = "-"; })).toThrow(/unreadable yearly row/);
    // The medical-care reply under the all-items settings: the title check catches a mix-up.
    expect(() => bls.parse(fixture("bls-cpi.response.medical-care.json"), { ...allItems, id: medical.id }, ctx)).toThrow(/is titled "Medical care/);
    expect(() => bls.parse({}, allItems, ctx)).toThrow(/no status/);
  });
});

describe("bea-rpp job, against the recorded replies", () => {
  const src = sources[bea.source];
  const [states, metros, stateRents, metroRents] = src.job_config.tables;

  it("is the job its source record names, and sends the requests that were recorded", () => {
    expect(src.job).toBe("tools/refresh/jobs/bea-rpp.mjs");
    const probe = (name) => src.probes.find((p) => p.name === name);
    expect(bea.requestUrl(src, states, "{KEY}")).toBe(probe("sarpp-states-line-1-trial").url);
    expect(bea.requestUrl(src, metros, "{KEY}")).toBe(probe("marpp-metros-line-1-trial").url);
  });
  it("reads five years for each state and metropolitan area listed, exactly as BEA gives them", () => {
    const s = byParam(bea.parse(fixture("bea-rpp.response.states.json"), states, ctx));
    expect(Object.keys(s)).toHaveLength(8);
    expect(s["econ.us.rpp.state.ca"]).toEqual({ "2021-01-01": 112.106, "2022-01-01": 112.409, "2023-01-01": 112.217, "2024-01-01": 110.912, "2025-01-01": 111.341 });
    expect(s["econ.us.rpp.state.ms"]["2025-01-01"]).toBe(88);
    const m = byParam(bea.parse(fixture("bea-rpp.response.metros.json"), metros, ctx));
    expect(Object.keys(m)).toHaveLength(12);
    expect(m["econ.us.rpp.metro.san-francisco"]["2021-01-01"]).toBe(119.864);
    expect(m["econ.us.rpp.metro.honolulu"]["2025-01-01"]).toBe(110.757);
    for (const v of Object.values({ ...s, ...m })) expect(Object.keys(v)).toHaveLength(5);
  });
  it("reads the rents line the same way, from the replies recorded on 27 December 2026", () => {
    const probe = (name) => src.probes.find((p) => p.name === name);
    expect(bea.requestUrl(src, stateRents, "{KEY}")).toBe(probe("sarpp-states-rents").url);
    expect(bea.requestUrl(src, metroRents, "{KEY}")).toBe(probe("marpp-metros-rents").url);
    expect(src.probes.some((p) => p.pending)).toBe(false); // the job reads them now
    const s = byParam(bea.parse(fixture("bea-rpp.response.states-rents.json"), stateRents, ctx));
    expect(Object.keys(s)).toHaveLength(8);
    expect(s["econ.us.rpp_rents.state.ca"]).toEqual({ "2021-01-01": 164.984, "2022-01-01": 160.12, "2023-01-01": 157.847, "2024-01-01": 154.374, "2025-01-01": 153.761 });
    const m = byParam(bea.parse(fixture("bea-rpp.response.metros-rents.json"), metroRents, ctx));
    expect(Object.keys(m)).toHaveLength(12);
    for (const v of Object.values({ ...s, ...m })) expect(Object.keys(v)).toHaveLength(5);
    for (const name of ["bea-rpp.response.states-rents.json", "bea-rpp.response.metros-rents.json"]) expect(fixture(name).BEAAPI.Results.Statistic).toBe("RPPs: Services: Rents");
    // The all-items reply under the rents settings, and the other way round: the line check stops both.
    expect(() => bea.parse(fixture("bea-rpp.response.states.json"), stateRents, ctx)).toThrow(/line 3 of SARPP is "RPPs: All items"/);
    expect(() => bea.parse(fixture("bea-rpp.response.states-rents.json"), states, ctx)).toThrow(/line 1 of SARPP is "RPPs: Services: Rents"/);
  });
  it("the reply names line 1 as the all-items parity in both tables, which is what job_config says", () => {
    for (const [name, table] of [["bea-rpp.response.states.json", states], ["bea-rpp.response.metros.json", metros]]) {
      const r = fixture(name).BEAAPI.Results;
      expect(r.Statistic).toBe("RPPs: All items");
      expect(r.Statistic).toBe(table.statistic);
      expect(r.PublicTable).toBe(table.public_table);
    }
  });
  it("stops instead of guessing", () => {
    const good = fixture("bea-rpp.response.states.json");
    const change = (fn) => { const b = clone(good); fn(b.BEAAPI.Results, b); return () => bea.parse(b, states, ctx); };
    // What BEA really sent before the key was activated (run 51983948101), HTTP 200.
    expect(() => bea.parse({ BEAAPI: { Results: { Error: { APIErrorCode: "4", APIErrorDescription: "This UserId is not active. Please activate it and try again." } } } }, states, ctx)).toThrow(/BEA answered with an error \(code 4\): This UserId is not active/);
    expect(change((r) => { r.Statistic = "RPPs: Goods"; })).toThrow(/line 1 of SARPP is "RPPs: Goods"/);
    expect(change((r) => { r.PublicTable = "SAINC1 Personal income"; })).toThrow(/asked for "SARPP Regional price parities by state"/);
    expect(change((r) => { r.UnitOfMeasure = "Percent"; })).toThrow(/expected an index/);
    expect(change((r) => { r.Data = r.Data.filter((x) => x.GeoFips !== "15000"); })).toThrow(/no rows for Hawaii \(15000\)/);
    expect(change((r) => { r.Data.find((x) => x.GeoFips === "06000").GeoName = "Somewhere else"; })).toThrow(/is named "Somewhere else"/);
    expect(change((r) => { r.Data.find((x) => x.GeoFips === "06000").DataValue = "(NA)"; })).toThrow(/unreadable row for California/);
    expect(change((r) => { r.Data.find((x) => x.GeoFips === "06000").UNIT_MULT = "3"; })).toThrow(/unreadable row for California/);
    expect(() => bea.parse({ BEAAPI: {} }, states, ctx)).toThrow(/no Results.Data list/);
  });
});

describe("hud-fmr job, against the recorded replies", () => {
  const src = sources[hud.source];

  it("is the job its source record names, and sends the requests that were recorded", () => {
    expect(src.job).toBe("tools/refresh/jobs/hud-fmr.mjs");
    expect(hud.statesOf(src)).toEqual(["CA", "HI", "NY", "TX", "FL", "WV", "OK", "MS"]);
    const recorded = src.probes.filter((p) => p.name.startsWith("state-data-")).map((p) => p.url).sort();
    expect(hud.statesOf(src).map((s) => hud.requestUrl(src, s)).sort()).toEqual(recorded);
  });
  it("reads the one, two and three-bedroom rent for each area listed, in whole dollars as HUD gives it", () => {
    expect(src.job_config.sizes.map((z) => z.field)).toEqual(["One-Bedroom", "Two-Bedroom", "Three-Bedroom"]);
    const all = {};
    for (const st of hud.statesOf(src)) Object.assign(all, byParam(hud.parse(fixture(`hud-fmr.response.${st.toLowerCase()}.json`), src, st, ctx)));
    expect(Object.keys(all)).toHaveLength(36); // 12 areas, three sizes
    expect(all["econ.us.fmr_1br.los-angeles"]).toEqual({ "2026-10-01": 2402 });
    expect(all["econ.us.fmr_2br.los-angeles"]).toEqual({ "2026-10-01": 2964 });
    expect(all["econ.us.fmr_2br.san-francisco"]).toEqual({ "2026-10-01": 3697 });
    expect(all["econ.us.fmr_2br.charleston-wv"]).toEqual({ "2026-10-01": 1048 });
    expect(all["econ.us.fmr_1br.dallas"]).toEqual({ "2026-10-01": 1536 });
    expect(all["econ.us.fmr_2br.dallas"]).toEqual({ "2026-10-01": 1807 });
    expect(all["econ.us.fmr_3br.dallas"]).toEqual({ "2026-10-01": 2275 });
    // A larger home never rents for less in these replies; a mixed-up column would show here.
    for (const area of src.job_config.areas) {
      const [one, two, three] = ["1br", "2br", "3br"].map((z) => all[`econ.us.fmr_${z}.${area.slug}`]["2026-10-01"]);
      expect(one, area.slug).toBeLessThan(two);
      expect(two, area.slug).toBeLessThan(three);
    }
  });
  it("each figure's evidence names the size it was read from", () => {
    const p = hud.parse(fixture("hud-fmr.response.tx.json"), src, "TX", ctx).find((x) => x.paramId === "econ.us.fmr_3br.dallas");
    expect(JSON.parse(p.evidence.excerpt)).toEqual({ year: "2027", code: "METRO19100M19100", metro_name: "Dallas, TX HUD Metro FMR Area", "Three-Bedroom": 2275, "FMR Percentile": 40, smallarea_status: "1" });
  });
  it("dates fiscal year 2027 from 1 October 2026, the rule written in job_config", () => {
    expect(src.job_config.fiscal_year_starts).toBe("10-01");
    expect(fixture("hud-fmr.response.ca.json").data.year).toBe("2027");
    expect(hud.effectiveDate(src, "2027")).toBe("2026-10-01");
    expect(() => hud.effectiveDate({ job_config: {} }, "2027")).toThrow(/fiscal_year_starts must be MM-DD/);
  });
  it("stops instead of guessing", () => {
    const good = fixture("hud-fmr.response.ca.json");
    const change = (fn) => { const b = clone(good); fn(b.data, b); return () => hud.parse(b, src, "CA", ctx); };
    const la = (d) => d.metroareas.find((m) => m.code === "METRO31080MM4480");
    expect(change((d) => { d.metroareas = d.metroareas.filter((m) => m.code !== "METRO31080MM4480"); })).toThrow(/no area METRO31080MM4480/);
    expect(change((d) => { la(d).metro_name = "Los Angeles, CA HUD Metro FMR Area"; })).toThrow(/is named "Los Angeles, CA HUD Metro FMR Area"/);
    expect(change((d) => { la(d)["Two-Bedroom"] = "2964"; })).toThrow(/unreadable Two-Bedroom rent/);
    expect(change((d) => { la(d)["Two-Bedroom"] = 0; })).toThrow(/unreadable Two-Bedroom rent/);
    expect(change((d) => { delete la(d)["Two-Bedroom"]; })).toThrow(/unreadable Two-Bedroom rent/);
    expect(change((d) => { la(d).statecode = "NV"; })).toThrow(/came back under state NV/);
    expect(change((d) => { delete d.year; })).toThrow(/does not say which fiscal year/);
    expect(() => hud.parse({ error: "Unauthenticated." }, src, "CA", ctx)).toThrow(/no data.metroareas list/);
    expect(change((d) => { la(d)["Three-Bedroom"] = 3791.5; })).toThrow(/unreadable Three-Bedroom rent/);
    expect(() => hud.parse(good, { ...src, job_config: { ...src.job_config, sizes: [] } }, "CA", ctx)).toThrow(/lists no home size/);
  });
});

// End to end through the runner, with made-up keys and the recorded replies standing in for
// the services. The copy of the data folder is taken when the test runs, so this asserts only
// what stays true however the data moves: every job reads, nothing is refused as a wrong shape,
// and no key reaches the report.
describe("the three jobs through the runner", () => {
  const made = [];
  afterAll(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
  it("each reads its figures with its own key, a dry run writes nothing, and no key is in the report", async () => {
    const at = mkdtempSync(join(tmpdir(), "keyed-jobs-"));
    made.push(at);
    cpSync(join(root, "data"), join(at, "data"), { recursive: true });
    const env = { BLS_API_KEY: "bls-made-up-0123456789abcdef", BEA_API_KEY: "BEA0MADE-UP00-0000-0000-000000000000", HUD_API_TOKEN: "hud.made.up.token.0123456789" };
    const sent = [];
    const reply = (name) => ({ ok: true, status: 200, headers: { get: () => "application/json" }, text: async () => text(name) });
    const fetchImpl = async (url, init = {}) => {
      sent.push({ url: String(url), init });
      if (String(url).startsWith("https://api.bls.gov/")) return reply(JSON.parse(init.body).seriesid[0] === "CUUR0000SA0" ? "bls-cpi.response.all-items.json" : "bls-cpi.response.medical-care.json");
      if (String(url).startsWith("https://apps.bea.gov/")) return reply(`bea-rpp.response.${String(url).includes("TableName=SARPP") ? "states" : "metros"}${String(url).includes("LineCode=3") ? "-rents" : ""}.json`);
      const st = String(url).match(/statedata\/([A-Z]{2})$/)?.[1];
      if (st) return reply(`hud-fmr.response.${st.toLowerCase()}.json`);
      throw new Error(`unexpected request to ${url}`);
    };
    const before = readFileSync(join(at, "data", "params", "econ", "us-prices.yaml"), "utf8");
    const counts = {};
    for (const id of [bls.source, bea.source, hud.source]) {
      const r = await refresh({ root: at, today: TODAY, only: id, dryRun: true, fetchImpl, env, loadJob: (path) => import(pathToFileURL(join(root, path)).href) });
      expect(r.jobs).toHaveLength(1);
      expect(r.jobs[0].status, `${id}: ${r.jobs[0].message ?? ""}`).not.toBe("failed");
      expect(r.jobs[0].status).not.toBe("skipped");
      counts[id] = r.jobs[0];
      for (const k of Object.values(env)) expect(r.report, id).not.toContain(k);
      // The report says what this job read, source by source (the first runs gave only a total).
      const n = r.jobs[0].results.length;
      expect(n).toBe({ [bls.source]: 38, [bea.source]: 200, [hud.source]: 36 }[id]);
      expect(r.report).toContain("| Source | Result | Figures read | Confirmed | New | Revised | Rejected |");
      // Find this source's row without building a pattern from its name.
      const row = r.report.split("\n").find((l) => l.startsWith(`| \`${id}\` |`));
      expect(row, id).toBeTruthy();
      const cells = row.split("|").map((c) => c.trim());
      expect(cells.slice(2, 4)).toEqual(["ok", String(n)]);
      expect(cells[7]).toBe("0"); // rejected
      expect(Number(cells[4]) + Number(cells[5]) + Number(cells[6])).toBe(n); // confirmed + new + revised
    }
    expect(sent).toHaveLength(2 + 4 + 8);
    // Each service got only its own key, in the place that service takes it.
    for (const s of sent) {
      const all = JSON.stringify(s);
      const host = new URL(s.url).hostname;
      const mine = { "api.bls.gov": env.BLS_API_KEY, "apps.bea.gov": env.BEA_API_KEY, "www.huduser.gov": env.HUD_API_TOKEN }[host];
      expect(mine, host).toBeTruthy();
      expect(all).toContain(mine);
      for (const other of Object.values(env).filter((k) => k !== mine)) expect(all).not.toContain(other);
    }
    expect(readFileSync(join(at, "data", "params", "econ", "us-prices.yaml"), "utf8")).toBe(before);
  });
  // The first real run that only confirmed values (run 51994897335, 26 December 2026) moved
  // the verification dates, kept the version, and left that version's release snapshot as it
  // was. The snapshot no longer described the data on file, and the run's own tests stopped it.
  it("a real run that only confirms values leaves the release snapshot describing the data on file", async () => {
    const at = mkdtempSync(join(tmpdir(), "keyed-jobs-"));
    made.push(at);
    cpSync(join(root, "data"), join(at, "data"), { recursive: true });
    const versionBefore = currentSnapshot(at).dataVersion;
    const fetchImpl = async (url) => ({ ok: true, status: 200, headers: { get: () => "application/json" }, text: async () => text(`bea-rpp.response.${String(url).includes("TableName=SARPP") ? "states" : "metros"}${String(url).includes("LineCode=3") ? "-rents" : ""}.json`) });
    // A later day, so the dates have somewhere to move to.
    const r = await refresh({ root: at, today: "2027-02-01", only: bea.source, dryRun: false, fetchImpl, env: { BEA_API_KEY: "BEA0MADE-UP00-0000-0000-000000000000" }, loadJob: (path) => import(pathToFileURL(join(root, path)).href) });
    expect(r.jobs[0].status).toBe("ok");
    const now = currentSnapshot(at);
    const onFile = loadReleases(at).find((x) => x.dataVersion === now.dataVersion);
    expect(onFile, "the current version has a snapshot").toBeTruthy();
    expect(onFile).toEqual(now);
    // True whichever way the run went: dates only (same version) or new values (next version).
    if (!r.changed) expect(now.dataVersion).toBe(versionBefore);
  });

  it("without its key a job is skipped, not failed", async () => {
    const at = mkdtempSync(join(tmpdir(), "keyed-jobs-"));
    made.push(at);
    cpSync(join(root, "data"), join(at, "data"), { recursive: true });
    const r = await refresh({ root: at, today: TODAY, only: hud.source, dryRun: true, env: {}, fetchImpl: async () => { throw new Error("must not be called"); }, loadJob: (path) => import(pathToFileURL(join(root, path)).href) });
    expect(r.jobs[0]).toMatchObject({ status: "skipped" });
    expect(r.jobs[0].message).toContain("HUD_API_TOKEN");
  });
});
