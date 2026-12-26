// @vitest-environment node
// A rehearsal of the first scheduled run, not a live test. The real runner and the real five
// jobs run against the real registry in dry-run mode (nothing is written), and each service is
// played by its recorded reply (../fixtures/README.md). It answers one question: if the
// services answer on the day as they did when recorded, what will the run propose and who has
// to approve it? Whether the services really answer that way is only known after a live run.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { refresh } from "../run.mjs";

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
const rehearse = (autoMergeSwitch) => refresh({
  root, today: "2026-12-25", dryRun: true, fetchImpl, env: {}, autoMergeSwitch,
  loadJob: (path) => import(pathToFileURL(join(root, path)).href),
});
const count = (job) => job.results.reduce((c, r) => ({ ...c, [r.decision.action]: (c[r.decision.action] ?? 0) + 1 }), {});

describe("rehearsal of the first run, with recorded replies standing in for the services", () => {
  it("all five jobs read their recording, and four of them only confirm what is on file", async () => {
    const r = await rehearse("on");
    const byId = Object.fromEntries(r.jobs.map((j) => [j.sourceId, j]));
    expect(Object.keys(byId).sort()).toEqual([
      "eurostat.pensioner-correction-coefficients", "eurostat.price-level-indices", "treasury.fiscal-data-fx", "treasury.real-yield-curve", "worldbank.price-level-index",
    ]);
    for (const j of r.jobs) expect(j, j.sourceId).toMatchObject({ status: "ok", message: "" });
    expect(count(byId["treasury.fiscal-data-fx"])).toEqual({ confirm: 6 });
    expect(count(byId["treasury.real-yield-curve"])).toEqual({ confirm: 1 });
    expect(count(byId["worldbank.price-level-index"])).toEqual({ confirm: 120 });
    expect(count(byId["eurostat.pensioner-correction-coefficients"])).toEqual({ confirm: 76 });
    // The Eurostat price levels are the exception: the job moved to the current dataset, which
    // restates 2023 and 2024 and adds 2025 (see jobs.test.js for the table).
    expect(count(byId["eurostat.price-level-indices"])).toEqual({ revise: 18, add: 9 });
    expect(r.jobs.flatMap((j) => j.results).filter((x) => x.decision.action === "reject")).toEqual([]);
    expect(r.changed).toBe(true); // it would change data; in a dry run nothing is written
    expect(r.version).toBeNull();
  });
  it("that run waits for a person whether or not automatic merging is switched on, because values on file would be revised", async () => {
    for (const sw of ["on", ""]) {
      const { plan } = await rehearse(sw);
      expect(plan.mode, `switch "${sw}"`).toBe("review");
      expect(plan.label).toBe("data:review");
      expect(plan.reasons).toEqual(["18 values already on file would be revised"]);
    }
  });
  it("every address asked for is one of the five services", () => {
    expect(asked.length).toBeGreaterThanOrEqual(5);
    for (const url of asked) expect(PLAYED_BY.some(([part]) => url.includes(part)), url).toBe(true);
  });
});
