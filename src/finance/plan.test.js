import { describe, expect, it } from "vitest";
import { buildPlanInputs, calculatePlan } from "./plan.js";
import { DEFAULT_VOLATILITY, RETURN_PRESETS, SMILE_DEFAULTS } from "../retirementData.js";

const bareState = {
  ageA: 57, ageB: 48, stopA: 65, stopB: 56, claimA: 65, claimB: 65, pensionAge: 65,
  incomeA: 0, incomeB: 170000, savings: 670000, contrib: 18000, targetPct: 0.4, status: "married",
  ssModeA: "statement", ssModeB: "statement", ssFraA: 50424, ssFraB: 31592,
  pensionOn: true, plan: 3, pYears: 22, afc: 170000,
  realReturn: 0.05, swr: 0.04, tradFrac: 0.7, inflation: 0.025,
  ssMode: "trustees", ssHaircut: 81, ssCutYear: 2034,
  retireLoc: "Austria", spendBasis: "income", lifestyle: 100,
  tx: { on: false, value: 0, year: 2038, strategy: "rent" },
  at: { on: false, value: 0, year: 2040, strategy: "live" },
  horizonAge: 95, stateRate: null,
};

describe("buildPlanInputs Wave 1 defaults", () => {
  it("defaults spendingShape to flat and lifestyleSteps to empty for a bare state", () => {
    const inp = buildPlanInputs(bareState);
    expect(inp.spendingShape).toEqual({ mode: "flat" });
    expect(inp.lifestyleSteps).toEqual([]);
    // A custom return with no swing typed in uses the registry default (the Balanced figure).
    expect(inp.volatility).toBe(DEFAULT_VOLATILITY);
    expect(DEFAULT_VOLATILITY).toBe(RETURN_PRESETS.balanced.volatility);
    expect(inp.returnPreset).toBe("custom");
  });

  it("constants exist and are source-bracketed", () => {
    // 60% stocks at 6.6% and 40% bonds at 1.6% above inflation (see audit claim 10 tests).
    expect(RETURN_PRESETS.balanced.realReturn).toBe(0.046);
    expect(SMILE_DEFAULTS.upturnAge).toBe(85);
  });
});

describe("simShock scenario (C3)", () => {
  it("emergent events hit the shock scenario but not the baseline (C3)", () => {
    const withEmergent = {
      ...bareState,
      events: [{ id: "boom", on: true, year: 2030, amount: 80000, type: "purchase", emergent: true }],
    };
    const plan = calculatePlan(withEmergent);
    const baseRow = plan.simChosen.rows.find((r) => r.cal === 2030);
    const shockRow = plan.simShock.rows.find((r) => r.cal === 2030);
    expect(shockRow.need).toBeGreaterThan(baseRow.need);
  });
});

describe("returnPreset wiring", () => {
  it("returnPreset overrides realReturn deterministically", () => {
    const grow = calculatePlan({ ...bareState, returnPreset: "growth", realReturn: 0.01 });
    const cons = calculatePlan({ ...bareState, returnPreset: "conservative", realReturn: 0.09 });
    // growth (6.5%) ends with a larger terminal balance than conservative (3.5%),
    // ignoring the bogus custom realReturn entirely.
    const last = (sim) => sim.rows[sim.rows.length - 1].bal;
    expect(last(grow.simFull)).toBeGreaterThan(last(cons.simFull));
  });
});
