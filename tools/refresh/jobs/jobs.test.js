// @vitest-environment node
// Parser tests for the fetch jobs. Unlike the framework tests, the inputs here are REAL:
// each fixture is a response recorded from the live service (see ../fixtures/README.md).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { buildRegistry, loadSources } from "../../registry/lib.mjs";
import * as treasury from "./treasury-fx.mjs";
import * as eurostat from "./eurostat-price-levels.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..");
const fixture = (name) => JSON.parse(readFileSync(join(root, "tools", "refresh", "fixtures", name), "utf8"));
const dataDir = join(root, "data");
const { sources } = loadSources(dataDir);
const registry = buildRegistry(dataDir);
const onFile = (id) => Object.fromEntries(registry.params[id].values);
const ctx = { url: "https://example.org/recorded", retrieved: "2026-12-25" };

describe("treasury-fx job, against the recorded response", () => {
  const src = sources[treasury.source];
  const proposals = treasury.parse(fixture("treasury-fx.response.json"), src, ctx);

  it("is the job its source record names", () => {
    expect(src.job).toBe("tools/refresh/jobs/treasury-fx.mjs");
    expect(src.job_status).toBe("fixture-tested");
  });
  it("builds the request from the source record, not from code", () => {
    const url = treasury.requestUrl(src, "2026-12-25");
    expect(url.startsWith(`${src.endpoint}?fields=record_date,`)).toBe(true);
    expect(url).toContain("country_currency_desc:in:(Euro%20Zone-Euro,Mexico-Peso)");
    expect(url).toContain("record_date:gte:2025-11-20");
  });
  it("reads only the currencies listed in job_config and ignores the rest", () => {
    expect(new Set(proposals.map((p) => p.paramId))).toEqual(new Set(["econ.fx.eur_per_usd", "econ.fx.mxn_per_usd"]));
    expect(proposals).toHaveLength(6); // three quarter-ends for each; the Canada rows are dropped
  });
  it("reads each value and date exactly as the response gives them", () => {
    const eur = proposals.filter((p) => p.paramId === "econ.fx.eur_per_usd").map((p) => [p.effective, p.value]);
    expect(eur).toEqual([["2026-09-30", 0.881], ["2026-06-30", 0.877], ["2026-03-31", 0.87]]);
    expect(proposals[0].evidence.excerpt).toContain('"exchange_rate":"0.881"');
  });
  it("matches what the registry holds: every recorded value is on file", () => {
    for (const p of proposals) expect(onFile(p.paramId)[p.effective], `${p.paramId} ${p.effective}`).toBe(p.value);
  });
  it("stops instead of guessing when a currency is missing or a row is unreadable", () => {
    const body = fixture("treasury-fx.response.json");
    expect(() => treasury.parse({ ...body, data: body.data.filter((r) => r.country !== "Mexico") }, src, ctx)).toThrow(/no rows returned for: Mexico-Peso/);
    expect(() => treasury.parse({ ...body, data: [{ ...body.data[1], exchange_rate: "n/a" }] }, src, ctx)).toThrow(/unreadable row/);
    expect(() => treasury.parse({ error: "x" }, src, ctx)).toThrow(/no data array/);
  });
});

describe("eurostat-price-levels job, against the recorded response", () => {
  const src = sources[eurostat.source];
  const body = fixture("eurostat-price-levels.response.json");
  const proposals = eurostat.parse(body, src, ctx);

  it("builds the request from the source record", () => {
    expect(eurostat.requestUrl(src)).toBe(`${src.endpoint}?format=JSON&na_item=PLI_EU27_2020&ppp_cat=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023`);
  });
  it("reads nine countries for two years", () => {
    expect(proposals).toHaveLength(18);
    expect(new Set(proposals.map((p) => p.paramId)).size).toBe(9);
  });
  it("finds the right cell in the flat value map (the response lists countries in its own order)", () => {
    const get = (id, year) => proposals.find((p) => p.paramId === id && p.effective === `${year}-01-01`).value;
    // Cross-checked by eye against the Eurostat response when it was recorded.
    expect(get("econ.eu.price_level.bg", 2023)).toBe(55.8);
    expect(get("econ.eu.price_level.ro", 2024)).toBe(57.4);
    expect(get("econ.eu.price_level.at", 2024)).toBe(119.7);
    expect(get("econ.eu.price_level.pt", 2023)).toBe(84.6);
    expect(get("econ.eu.price_level.nl", 2023)).toBe(121.1);
  });
  it("matches what the registry holds: every recorded value is on file", () => {
    for (const p of proposals) expect(onFile(p.paramId)[p.effective], `${p.paramId} ${p.effective}`).toBe(p.value);
  });
  it("stops when the response is for a different indicator, a missing country, or not a dataset", () => {
    const other = structuredClone(body);
    other.dimension.na_item.category.index = { PPP_EU27_2020: 0 };
    expect(() => eurostat.parse(other, src, ctx)).toThrow(/expected na_item=PLI_EU27_2020/);
    const noPt = structuredClone(body);
    delete noPt.dimension.geo.category.index.PT;
    expect(() => eurostat.parse(noPt, src, ctx)).toThrow(/no values returned for: PT/);
    expect(() => eurostat.parse({ class: "error" }, src, ctx)).toThrow(/not a JSON-stat dataset/);
  });
});

describe("every job named in a source record", () => {
  it("exists, names its source, and says how far it has been proven", async () => {
    for (const [id, s] of Object.entries(sources)) {
      if (!s.job) continue;
      const mod = await import(pathToFileURL(join(root, s.job)).href);
      expect(mod.source, s.job).toBe(id);
      expect(typeof mod.fetchLatest).toBe("function");
      expect(["live-tested", "fixture-tested", "untested"]).toContain(s.job_status);
    }
  });
  it("a fixture-tested job has a recording listed in the fixtures README", () => {
    const readme = readFileSync(join(root, "tools", "refresh", "fixtures", "README.md"), "utf8");
    for (const s of Object.values(sources)) {
      if (s.job_status !== "fixture-tested") continue;
      const name = s.job.split("/").pop().replace(".mjs", ".response.json");
      expect(readme, `${name} missing from fixtures/README.md`).toContain(name);
    }
  });
  it("source records parse as YAML maps with a prompt that keeps the anti-guessing rules", () => {
    for (const s of Object.values(sources)) {
      const rec = YAML.parse(readFileSync(join(dataDir, s.file), "utf8"));
      expect(rec.prompt, s.id).toMatch(/NOT FOUND/);
      expect(rec.prompt, s.id).toMatch(/Copy each value exactly/);
    }
  });
});
