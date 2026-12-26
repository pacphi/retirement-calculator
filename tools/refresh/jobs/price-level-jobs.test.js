// @vitest-environment node
// Parser tests for the two country price-level jobs. The inputs are REAL: each fixture is a
// response recorded from the live service on 2026-12-25 (see ../fixtures/README.md).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildRegistry, loadSources } from "../../registry/lib.mjs";
import { evaluateProposal } from "../lib.mjs";
import * as worldbank from "./worldbank-price-levels.mjs";
import * as pensioner from "./eurostat-pensioner-coefficients.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..");
const fixture = (name) => JSON.parse(readFileSync(join(root, "tools", "refresh", "fixtures", name), "utf8"));
const dataDir = join(root, "data");
const { sources } = loadSources(dataDir);
const registry = buildRegistry(dataDir);
// "On file" in these tests means the FROZEN data snapshot (test/fixtures/params.frozen.json),
// not the live data folder. The refresh workflow writes new values into data/ and then runs
// these tests in the same job; a test that compared a recording with the live folder failed
// the first real run (26 Dec 2026) simply because the data had moved, as it is meant to.
// A recording and the frozen snapshot are both fixed, so their relation cannot drift.
const frozen = JSON.parse(readFileSync(join(root, "test", "fixtures", "params.frozen.json"), "utf8"));
const onFile = (id) => Object.fromEntries(frozen.params[id].values);
const ctx = { url: "https://example.org/recorded", retrieved: "2026-12-25" };

describe("worldbank-price-levels job, against the recorded response", () => {
  const src = sources[worldbank.source];
  const body = fixture("worldbank-price-levels.response.json");
  const proposals = worldbank.parse(body, src, ctx);

  it("is the job its source record names", () => {
    expect(src.job).toBe("tools/refresh/jobs/worldbank-price-levels.mjs");
    expect(src.job_status).toBe("fixture-tested");
  });
  it("builds the request from the source record, not from code", () => {
    const url = worldbank.requestUrl(src, "2026-12-25");
    expect(url.startsWith(`${src.endpoint}/country/BGR;ROU;GRC;PRT;`)).toBe(true);
    expect(url).toContain("/indicator/PA.NUS.PRVT.PLI?format=json&date=2021:2026&per_page=144");
  });
  it("reads 24 countries for five years", () => {
    expect(proposals).toHaveLength(120);
    expect(new Set(proposals.map((p) => p.paramId)).size).toBe(24);
  });
  it("reads each value and year exactly as the response gives them", () => {
    const get = (id, year) => proposals.find((p) => p.paramId === id && p.effective === `${year}-01-01`).value;
    // Read twice on 2026-12-25 (browser and fetch tool); the two readings agreed.
    expect(get("econ.wb.price_level.pt", 2025)).toBe(64.9415998761176);
    expect(get("econ.wb.price_level.jp", 2021)).toBe(99.7176395165347);
    expect(get("econ.wb.price_level.vn", 2024)).toBe(29.6327198424824);
    expect(get("econ.wb.price_level.us", 2023)).toBe(100);
    expect(proposals[0].evidence.excerpt).toContain("series last updated 2026-12-16");
  });
  it("matches the frozen data snapshot: every recorded value was on file when the data was frozen", () => {
    for (const p of proposals) expect(onFile(p.paramId)[p.effective], `${p.paramId} ${p.effective}`).toBe(p.value);
  });
  it("every recorded value passes the registry's own checks as a confirmation", () => {
    for (const p of proposals) {
      const rec = { ...registry.params[p.paramId], source: registry.params[p.paramId].source, values: onFile(p.paramId) };
      const verdict = evaluateProposal(rec, p, { today: "2026-12-25", sourceId: worldbank.source });
      expect(verdict.action, `${p.paramId} ${p.effective}: ${verdict.reasons.join("; ")}`).toBe("confirm");
    }
  });
  it("skips a year with no figure and ignores a country nobody asked for", () => {
    const b = structuredClone(body);
    b[1][0].value = null; // Australia 2025
    b[1].push({ ...b[1][1], countryiso3code: "DEU", country: { id: "DE", value: "Germany" } });
    const out = worldbank.parse(b, src, ctx);
    expect(out).toHaveLength(119);
    expect(out.some((p) => p.paramId === "econ.wb.price_level.au" && p.effective === "2025-01-01")).toBe(false);
  });
  it("stops instead of guessing on a wrong indicator, a missing country, more than one page, or an error body", () => {
    const other = structuredClone(body);
    other[1][0].indicator.id = "PA.NUS.PPPC.RF";
    expect(() => worldbank.parse(other, src, ctx)).toThrow(/expected indicator PA\.NUS\.PRVT\.PLI/);
    const noPt = structuredClone(body);
    noPt[1] = noPt[1].filter((r) => r.countryiso3code !== "PRT");
    expect(() => worldbank.parse(noPt, src, ctx)).toThrow(/no values returned for: PRT/);
    const paged = structuredClone(body);
    paged[0].pages = 2;
    expect(() => worldbank.parse(paged, src, ctx)).toThrow(/reads one page only/);
    const bad = structuredClone(body);
    bad[1][3].value = "93.5";
    expect(() => worldbank.parse(bad, src, ctx)).toThrow(/unreadable row for AUS/);
    expect(() => worldbank.parse([{ message: [{ id: "120", key: "Invalid value" }] }], src, ctx)).toThrow(/not the \[paging, rows\] pair/);
  });
});

describe("eurostat-pensioner-coefficients job, against the recorded response", () => {
  const src = sources[pensioner.source];
  const body = fixture("eurostat-pensioner-coefficients.response.json");
  const proposals = pensioner.parse(body, src, ctx);

  it("is the job its source record names", () => {
    expect(src.job).toBe("tools/refresh/jobs/eurostat-pensioner-coefficients.mjs");
    expect(src.job_status).toBe("fixture-tested");
  });
  it("builds the request from the source record", () => {
    expect(pensioner.requestUrl(src)).toBe(`${src.endpoint}?format=JSON&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2024`);
  });
  it("reads both series for nine countries and skips the cells Eurostat left empty", () => {
    expect(proposals).toHaveLength(76); // 90 cells, 14 of them empty (2026-S1 for seven countries, two series)
    expect(new Set(proposals.map((p) => p.paramId)).size).toBe(18);
  });
  it("finds the right cell in the flat value map and dates half-years as 1 January and 1 July", () => {
    const get = (id, date) => proposals.find((p) => p.paramId === id && p.effective === date)?.value;
    // Cross-checked by eye against the Eurostat response when it was recorded.
    expect(get("econ.eu.pensioner_coefficient.pt.total", "2026-07-01")).toBe(84.7);
    expect(get("econ.eu.pensioner_coefficient.pt.excl_rent", "2026-07-01")).toBe(86.1);
    expect(get("econ.eu.pensioner_coefficient.at.total", "2024-01-01")).toBe(114.9);
    expect(get("econ.eu.pensioner_coefficient.ro.total", "2026-01-01")).toBe(67.2);
    expect(get("econ.eu.pensioner_coefficient.bg.excl_rent", "2026-01-01")).toBe(69);
    expect(get("econ.eu.pensioner_coefficient.el.total", "2026-01-01")).toBeUndefined();
  });
  it("matches the frozen data snapshot: every recorded value was on file when the data was frozen", () => {
    for (const p of proposals) expect(onFile(p.paramId)[p.effective], `${p.paramId} ${p.effective}`).toBe(p.value);
  });
  it("stops on a different index, a missing series, a missing country, an odd period, or a non-dataset", () => {
    const other = structuredClone(body);
    other.label = "Correction coefficients in the European Union (Duty stations) - index (Brussels = 100)";
    expect(() => pensioner.parse(other, src, ctx)).toThrow(/expected a "Belgium = 100" dataset/);
    const noSeries = structuredClone(body);
    delete noSeries.dimension.coicop.category.index.TOT_X_CP041_042;
    expect(() => pensioner.parse(noSeries, src, ctx)).toThrow(/no "TOT_X_CP041_042" series/);
    const noPt = structuredClone(body);
    delete noPt.dimension.geo.category.index.PT;
    expect(() => pensioner.parse(noPt, src, ctx)).toThrow(/no values returned for: PT/);
    const odd = structuredClone(body);
    odd.dimension.time.category.index = { "2024": 0, "2024-S2": 1, "2025-S2": 2, "2026-S1": 3, "2026-S2": 4 };
    expect(() => pensioner.parse(odd, src, ctx)).toThrow(/unreadable period "2024"/);
    expect(() => pensioner.parse({ class: "error" }, src, ctx)).toThrow(/not a JSON-stat dataset/);
  });
});
