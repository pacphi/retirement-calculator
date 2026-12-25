// The Example household on the LIVE registry (no frozen alias). Its golden headline is pinned
// against frozen data in src/profiles/builtin.test.js; here we only check that a data refresh
// can never leave the app opening on something broken. Run with `pnpm test:data`.
import { describe, expect, it } from "vitest";
import { BASE_YEAR, param, paramMeta } from "../../src/data/registry.js";
import { makeExamplePlan } from "../../src/profiles/builtin.js";
import { sanitizePlan } from "../../src/profiles/profileFile.js";
import { calculatePlan } from "../../src/finance/plan.js";
import { LOCATIONS, US_STATE_TAX } from "../../src/retirementData.js";

describe("the Example household on live data", () => {
  const plan = makeExamplePlan();

  it("is built from registry values that exist and are sourced", () => {
    expect(param("example.us.median_household_income")).toBeGreaterThan(0);
    expect(param("example.us.median_retirement_account_balance")).toBeGreaterThan(0);
    expect(paramMeta("example.us.median_household_income").source).toBeTruthy();
    expect(paramMeta("example.us.median_retirement_account_balance").source).toBeTruthy();
    const c = param("example.household.plain_choices");
    expect(LOCATIONS.some((l) => l.name === c.place), `place "${c.place}" is not in the registry`).toBe(true);
    expect(Object.hasOwn(US_STATE_TAX, c.workState), `state "${c.workState}" has no tax profile`).toBe(true);
    expect(c.stopWorkAge).toBeGreaterThan(c.age);
    expect(plan.targetPct).toBeGreaterThan(0);
  });

  it("passes the same check every loaded profile goes through", () => {
    expect(sanitizePlan(plan).warnings).toEqual([]);
  });

  it("produces a finite, sensible projection from the base year", () => {
    const { steady, simChosen } = calculatePlan(plan);
    expect(simChosen.rows[0].cal).toBe(BASE_YEAR);
    for (const v of [steady.net, steady.targetNeed, steady.FV, steady.ssHouse]) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThan(0);
    }
    for (const r of simChosen.rows) {
      for (const [k, v] of Object.entries(r)) if (typeof v === "number") expect(Number.isFinite(v), `row ${r.cal} ${k}`).toBe(true);
    }
  });
});
