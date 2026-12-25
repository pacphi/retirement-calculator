// Checks against the LIVE registry (no frozen alias). Run with `pnpm test:data`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildRegistry, serialize } from "../../tools/registry/lib.mjs";
import { BASE_YEAR, listParamIds, param, paramMeta } from "../../src/data/registry.js";
import { makeDefaultPlan } from "../../src/defaultPlan.js";
import { calculatePlan } from "../../src/finance/plan.js";

const root = new URL("../../", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), "utf8");

describe("live parameter registry", () => {
  it("the committed build matches the YAML sources", () => {
    const built = serialize(buildRegistry(new URL("data", root).pathname));
    expect(read("src/data/params.generated.json")).toBe(built);
  });

  it("the frozen test fixture is a registry of the same shape", () => {
    const frozen = JSON.parse(read("test/fixtures/params.frozen.json"));
    expect(Object.keys(frozen).sort()).toEqual(["baseYear", "contentHash", "dataVersion", "params", "released", "sources"]);
    // Every id the app can ask for today must also exist in the frozen copy, or a logic
    // test would throw on an unknown parameter.
    for (const id of listParamIds()) expect(frozen.params[id], `${id} missing from frozen fixture; run pnpm data:freeze`).toBeTruthy();
  });

  it("every parameter has a value in effect for the base year", () => {
    for (const id of listParamIds()) expect(param(id), id).not.toBeUndefined();
  });

  it("no parameter claims a verification date later than the data release", () => {
    const released = JSON.parse(read("src/data/params.generated.json")).released;
    for (const id of listParamIds()) {
      const { lastVerified } = paramMeta(id);
      if (lastVerified) expect(lastVerified <= released, `${id} verified ${lastVerified} after release ${released}`).toBe(true);
    }
  });
});

describe("the engine runs on live data", () => {
  // Invariants, not golden numbers: a data refresh may move results, but it must never
  // produce NaN, a negative tax, or a projection that starts in the wrong year.
  const plan = calculatePlan(makeDefaultPlan());
  const rows = plan.simChosen?.rows ?? plan.sim?.rows ?? [];

  it("projects year by year from the base year", () => {
    expect(rows.length).toBeGreaterThan(10);
    expect(rows[0].cal).toBe(BASE_YEAR);
  });

  it("produces finite, non-negative money figures", () => {
    for (const r of rows) {
      for (const [k, v] of Object.entries(r)) {
        if (typeof v === "number") expect(Number.isFinite(v), `row ${r.cal} ${k}`).toBe(true);
      }
      if (typeof r.tax === "number") expect(r.tax, `row ${r.cal} tax`).toBeGreaterThanOrEqual(0);
    }
  });
});
