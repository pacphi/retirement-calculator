// @vitest-environment node
// A rehearsal of a refresh run, not a live test. The real runner and the real five jobs run in
// dry-run mode (nothing is written), and each service is played by its recorded reply
// (../fixtures/README.md).
//
// Two kinds of test, on purpose:
//  1. Against the LIVE data folder, only things that stay true whatever the folder holds. The
//     refresh workflow writes new values into data/ and then runs the tests in the same job, so
//     a test here must never depend on which values are on file. (The first real run, 26 Dec
//     2026, failed on exactly that.)
//  2. Against a PINNED copy of the data folder, set to a known state, the exact outcome: what
//     the first run proposes, and what a run proposes once those figures are accepted.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import YAML from "yaml";
import { loadSources } from "../../registry/lib.mjs";
import { refresh } from "../run.mjs";
import * as eurostat from "./eurostat-price-levels.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..");
const recording = (name) => readFileSync(join(root, "tools", "refresh", "fixtures", name), "utf8");
// Which recording stands in for which address.
const PLAYED_BY = [
  ["api.fiscaldata.treasury.gov", "treasury-fx.response.json"],
  ["home.treasury.gov", "treasury-real-yield.response.xml"],
  ["api.worldbank.org", "worldbank-price-levels.response.json"],
  ["/prc_ppp_ind_1?", "eurostat-price-levels.response.json"],
  ["/prc_colc_nat?", "eurostat-pensioner-coefficients.response.json"],
];
const asked = [];
const fetchImpl = async (url) => {
  asked.push(url);
  const hit = PLAYED_BY.find(([part]) => url.includes(part));
  if (!hit) throw new Error(`the rehearsal has no recording for ${url}`);
  return { ok: true, status: 200, text: async () => recording(hit[1]) };
};
const rehearse = (autoMergeSwitch, { at = root, only = null } = {}) => refresh({
  root: at, today: "2026-12-25", dryRun: true, fetchImpl, env: {}, autoMergeSwitch, only,
  loadJob: (path) => import(pathToFileURL(join(root, path)).href),
});
const count = (job) => job.results.reduce((c, r) => ({ ...c, [r.decision.action]: (c[r.decision.action] ?? 0) + 1 }), {});
const total = (job) => job.results.length;

describe("rehearsal against the live data folder: true whatever values are on file", () => {
  it("all five jobs read their recording, propose the expected number of figures, and none is rejected", async () => {
    const r = await rehearse("on");
    // The rehearsal has no keys, so the three jobs that need one are skipped, not failed.
    // They have their own tests against their own recordings (keyed-jobs.test.js).
    const skipped = r.jobs.filter((j) => j.status === "skipped");
    expect(skipped.map((j) => j.sourceId).sort()).toEqual(["bea.regional-price-parities", "bls.public-data-api", "hud.fair-market-rents"]);
    for (const j of skipped) expect(j.message, j.sourceId).toMatch(/^no key configured/);
    const ran = r.jobs.filter((j) => j.status !== "skipped");
    const byId = Object.fromEntries(ran.map((j) => [j.sourceId, j]));
    expect(Object.keys(byId).sort()).toEqual([
      "eurostat.pensioner-correction-coefficients", "eurostat.price-level-indices", "treasury.fiscal-data-fx", "treasury.real-yield-curve", "worldbank.price-level-index",
    ]);
    for (const j of ran) expect(j, j.sourceId).toMatchObject({ status: "ok", message: "" });
    expect(total(byId["treasury.fiscal-data-fx"])).toBe(6);
    expect(total(byId["treasury.real-yield-curve"])).toBe(1);
    expect(total(byId["worldbank.price-level-index"])).toBe(120);
    expect(total(byId["eurostat.pensioner-correction-coefficients"])).toBe(76);
    expect(total(byId["eurostat.price-level-indices"])).toBe(27);
    const actions = new Set(ran.flatMap((j) => j.results).map((x) => x.decision.action));
    for (const a of actions) expect(["confirm", "add", "revise"]).toContain(a);
    expect(r.version).toBeNull(); // a dry run writes nothing
  });
  it("never merges by itself with the switch off, and never when a value on file would be revised", async () => {
    const off = await rehearse("");
    expect(["review", "none"]).toContain(off.plan.mode);
    const on = await rehearse("on");
    const revised = on.jobs.flatMap((j) => j.results).some((x) => x.decision.action === "revise");
    if (revised) expect(on.plan.mode).toBe("review");
  });
  it("every address asked for is one of the five services", () => {
    expect(asked.length).toBeGreaterThanOrEqual(5);
    for (const url of asked) expect(PLAYED_BY.some(([part]) => url.includes(part)), url).toBe(true);
  });
});

// A copy of data/ in a temporary folder, with the nine Eurostat price levels set to a known
// state. Only the Eurostat price-level job is run against it, so nothing else on file matters.
describe("rehearsal against a pinned copy of the data: the Eurostat price levels", () => {
  const PRICE_LEVEL_FILE = join("data", "params", "econ", "reference-series.yaml");
  const src = loadSources(join(root, "data")).sources[eurostat.source];
  const ctx = { url: "https://example.org/recorded", retrieved: "2026-12-25" };
  const newer = eurostat.parse(JSON.parse(recording("eurostat-price-levels.response.json")), src, ctx);
  const earlier = eurostat.parse(JSON.parse(recording("eurostat-price-levels.prc_ppp_ind.response.json")), {
    ...src,
    endpoint: src.endpoint.replace(/prc_ppp_ind_1$/, "prc_ppp_ind"),
    job_config: { ...src.job_config, filters: { na_item: "PLI_EU27_2020", ppp_cat: "A01" } },
  }, ctx);
  const made = [];
  /** Copy data/ and replace every Eurostat price level's dated values with the given figures. */
  const pinned = (figures) => {
    const dir = mkdtempSync(join(tmpdir(), "rehearsal-"));
    made.push(dir);
    cpSync(join(root, "data"), join(dir, "data"), { recursive: true });
    const file = join(dir, PRICE_LEVEL_FILE);
    const doc = YAML.parseDocument(readFileSync(file, "utf8"));
    const ids = [...new Set(newer.map((p) => p.paramId))];
    expect(ids).toHaveLength(9);
    for (const id of ids) {
      const values = Object.fromEntries(figures.filter((p) => p.paramId === id).map((p) => [p.effective, p.value]));
      expect(Object.keys(values).length, id).toBeGreaterThan(0);
      doc.setIn([id, "values"], doc.createNode(values));
    }
    writeFileSync(file, doc.toString({ lineWidth: 0 }));
    return dir;
  };
  afterAll(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });
  const ONLY = "eurostat.price-level-indices";

  it("first run (the earlier dataset's figures on file): 18 revisions and 9 new values, held for a person", async () => {
    const at = pinned(earlier);
    for (const sw of ["on", ""]) {
      const r = await rehearse(sw, { at, only: ONLY });
      expect(r.jobs).toHaveLength(1);
      expect(count(r.jobs[0])).toEqual({ revise: 18, add: 9 });
      expect(r.changed).toBe(true);
      expect(r.plan.mode, `switch "${sw}"`).toBe("review");
      expect(r.plan.label).toBe("data:review");
      expect(r.plan.reasons).toEqual(["18 values already on file would be revised"]);
    }
  });
  it("after a person accepts them (the new dataset's figures on file): the same recording only confirms", async () => {
    const at = pinned(newer);
    const on = await rehearse("on", { at, only: ONLY });
    expect(count(on.jobs[0])).toEqual({ confirm: 27 });
    expect(on.plan).toMatchObject({ mode: "auto", label: "data:auto" });
    const off = await rehearse("", { at, only: ONLY });
    expect(off.plan).toMatchObject({ mode: "review", eligible: true });
  });
});
