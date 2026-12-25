// Regression tests for the December 2026 pension verification pass: each block pins a rule that
// was read at the plan's own material (see data/params/pensions/*.yaml for the page and date).
import { describe, expect, it } from "vitest";
import {
  ohioStrsEligibilityNote, ohioStrsPensionAnnual, ohioStrsUnreducedEligible,
  pensionColaRule, pensionHasUnguaranteedFloor, pensionRealFactor,
  txTrsEligibilityNote, txTrsEligible, txTrsPensionAnnual, txTrsReductionFactor,
} from "./pension.js";
import { benefits, simulate } from "./simulate.js";
import { buildPlanInputs } from "./plan.js";
import { makeDefaultPlan } from "../defaultPlan.js";
import { TAX_YEAR } from "../retirementData.js";
import { paramEntry, paramMeta } from "../data/registry.js";

describe("Texas TRS (Tier 5): early retirement follows TRS's own rules, not a flat 5% a year below 65", () => {
  it("without the Rule of 80, 55 to 64 uses TRS's table: 47% at 55, 67% at 60, 93% at 64", () => {
    expect(txTrsReductionFactor(55, 10)).toBeCloseTo(0.47, 10);
    expect(txTrsReductionFactor(60, 10)).toBeCloseTo(0.67, 10);
    expect(txTrsReductionFactor(64, 10)).toBeCloseTo(0.93, 10);
    // The old flat rule paid 50%, 75% and 95% at these ages.
    expect(txTrsPensionAnnual(60, 10, 60000)).toBeCloseTo(0.023 * 10 * 60000 * 0.67, 6);
  });

  it("is paid in full at 65 with five years, or at 62 or older with the Rule of 80", () => {
    expect(txTrsReductionFactor(65, 5)).toBe(1);
    expect(txTrsReductionFactor(62, 18)).toBe(1); // 62 + 18 = 80
    expect(txTrsReductionFactor(63, 17)).toBe(1);
    expect(txTrsReductionFactor(62, 17)).toBeCloseTo(0.8, 10); // 79: no Rule of 80, so the table
  });

  it("with the Rule of 80 under 62, loses 5% for each year under 62", () => {
    expect(txTrsReductionFactor(61, 19)).toBeCloseTo(0.95, 10);
    expect(txTrsReductionFactor(60, 20)).toBeCloseTo(0.9, 10);
    expect(txTrsReductionFactor(55, 25)).toBeCloseTo(0.65, 10);
    // A member under 55 who meets the Rule of 80 may retire early too.
    expect(txTrsEligible(52, 28)).toBe(true);
    expect(txTrsReductionFactor(52, 28)).toBeCloseTo(0.5, 10);
  });

  it("with 30 years but no Rule of 80, loses 5% for each year under 62 (not 2% a year below 50)", () => {
    expect(txTrsReductionFactor(49, 30)).toBeCloseTo(1 - 13 * 0.05, 10);
    expect(txTrsReductionFactor(45, 30)).toBeCloseTo(0.15, 10);
    expect(txTrsReductionFactor(40, 30)).toBe(0); // 22 years under: nothing left
  });

  it("needs five years of service on every path, and 55 on the table path", () => {
    expect(txTrsEligible(66, 4)).toBe(false);
    expect(txTrsEligible(54, 10)).toBe(false);
    expect(txTrsPensionAnnual(54, 10, 60000)).toBe(0);
    expect(txTrsEligibilityNote(54, 10)).toMatch(/needs 5 or more years/);
  });

  it("says in plain words why an early pension is smaller", () => {
    expect(txTrsEligibilityNote(65, 10)).toBe("");
    expect(txTrsEligibilityNote(60, 10)).toMatch(/TRS's own table pays 67%/);
    expect(txTrsEligibilityNote(60, 20)).toMatch(/5% for each year under 62.*paid at 90%/);
  });

  it("the table is a sourced, verified registry record", () => {
    const meta = paramMeta("pension.tx-trs.early_age_table");
    expect(meta.source.id).toBe("tx-trs.early-age-factors");
    expect(meta.lastVerified).toBe("2026-12-25");
  });
});

describe("STRS Ohio: service needed for an unreduced pension follows a dated schedule", () => {
  it("32 years for a pension that starts by 2034, 33 in 2035 and 2036, 34 from 2037", () => {
    expect(ohioStrsUnreducedEligible(55, 32, 2030)).toBe(true);
    expect(ohioStrsUnreducedEligible(55, 32, 2034)).toBe(true);
    expect(ohioStrsUnreducedEligible(55, 32, 2035)).toBe(false);
    expect(ohioStrsUnreducedEligible(55, 33, 2036)).toBe(true);
    expect(ohioStrsUnreducedEligible(55, 33, 2037)).toBe(false);
    expect(ohioStrsUnreducedEligible(55, 34, 2040)).toBe(true);
  });

  it("65 with five years is unreduced in any year", () => {
    expect(ohioStrsUnreducedEligible(65, 5, 2040)).toBe(true);
    expect(ohioStrsUnreducedEligible(64, 31, 2030)).toBe(false);
  });

  it("with no year given, uses the base year's rule", () => {
    expect(ohioStrsUnreducedEligible(55, 32)).toBe(true);
    expect(ohioStrsPensionAnnual(55, 32, 100000)).toBeCloseTo(70400, 6);
  });

  it("the simulation uses the year the pension starts", () => {
    // Member is 45 today with 32 years by the time the pension starts at 57: twelve years out.
    const base = { pensionOn: true, pensionType: "ohiostrs", pYears: 32, afc: 100000, claimA: 67, claimB: 67, ageA: 50 };
    const startsIn = (years) => benefits({ ...base, ageB: 57 - years, pensionAge: 57 });
    expect(TAX_YEAR + 5).toBeLessThan(2035);
    expect(startsIn(5).pension).toBeCloseTo(70400, 6); // starts before 2035: 32 years is enough
    expect(startsIn(2037 - TAX_YEAR).pension).toBe(0); // starts in 2037: needs 34
    expect(startsIn(2037 - TAX_YEAR).pensionNote).toMatch(/34 or more years at any age for a pension starting in 2037/);
  });

  it("the note sends a reduced-only member to the plan's own estimator", () => {
    expect(ohioStrsEligibilityNote(60, 28, 2030)).toMatch(/plan's own estimator/);
    expect(ohioStrsEligibilityNote(65, 5, 2030)).toBe("");
  });

  it("the schedule is recorded as NOT verified, because the live page could not be read", () => {
    const meta = paramMeta("pension.ohio-strs.unreduced_long_service_years");
    expect(meta.lastVerified).toBeNull();
    expect(meta.notes).toMatch(/NOT verified at the live page/);
    expect(paramEntry("pension.ohio-strs.unreduced_long_service_years", 2036).value).toBe(33);
  });
});

describe("CalSTRS: the 85% purchasing-power payments are on by default and can be switched off", () => {
  const ctx = { yearsPaid: 30, ageAtStart: 62, inflation: 0.025 };

  it("only CalSTRS carries a protection its plan does not guarantee", () => {
    expect(pensionHasUnguaranteedFloor("calstrs")).toBe(true);
    for (const type of ["drs", "fers", "calpers", "txtrs", "nystrs", "ohiostrs", "military", "generic"]) {
      expect(pensionHasUnguaranteedFloor(type), type).toBe(false);
    }
  });

  it("on: the pension never buys less than 85% of its first year", () => {
    expect(pensionRealFactor(pensionColaRule("calstrs"), ctx)).toBeCloseTo(0.85, 10);
  });

  it("off: only the 2% simple increase counts, and buying power keeps falling", () => {
    const rule = pensionColaRule("calstrs", { unguaranteedFloor: false });
    expect(rule.purchasingPowerFloor).toBeNull();
    // (1 + 2% x 30) / 1.025^30
    expect(pensionRealFactor(rule, ctx)).toBeCloseTo(1.6 / Math.pow(1.025, 30), 10);
    expect(pensionRealFactor(rule, ctx)).toBeLessThan(0.85);
  });

  it("the switch does not change any other plan's rule", () => {
    expect(pensionColaRule("drs", { unguaranteedFloor: false })).toEqual(pensionColaRule("drs"));
  });

  it("the plan field reaches the simulation: off pays less late in life than on", () => {
    const plan = (calstrsFloorOn) => buildPlanInputs({
      ...makeDefaultPlan(), pensionOn: true, pensionType: "calstrs", calstrsTier: "2at60", pYears: 25, afc: 90000, pensionAge: 60,
      inflation: 0.03, calstrsFloorOn,
    });
    const lastPension = (i) => {
      const rows = simulate(i, { haircut: 1, cutYear: 9999 }).rows.filter((r) => r.pens > 0);
      return rows[rows.length - 1].pens;
    };
    const on = lastPension(plan(true));
    expect(lastPension(plan(undefined))).toBe(on); // absent = on, so saved plans keep their result
    expect(lastPension(plan(false))).toBeLessThan(on);
  });

  it("the default plan carries the field, switched on", () => {
    expect(makeDefaultPlan().calstrsFloorOn).toBe(true);
  });
});
