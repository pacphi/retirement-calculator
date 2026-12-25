// Referee: numbers the Social Security Administration prints on ssa.gov, transcribed in
// social-security/published.json with the page and quote for each. See the README there.
import { describe, expect, it } from "vitest";
import { ownBenefitAtClaimMonthly, piaFromIncome, spousalBenefitAtClaimMonthly } from "../../src/finance/socialSecurity.js";
import { BEND } from "../../src/retirementData.js";
import doc from "./social-security/published.json" with { type: "json" };

const rows = doc.earlyRetirementTable.rows;
const age = (r) => r.ageYears + r.ageMonths / 12;
// SSA prints one decimal place, so the app's exact figure may differ by up to 0.05.
const ROUNDING = 0.0501;

describe("claiming early: SSA's table for people born in 1960 or later", () => {
  it("covers every month from 62 to 67", () => {
    expect(rows).toHaveLength(61);
    expect(rows[0]).toMatchObject({ ageYears: 62, ageMonths: 0, workerPercent: 70, spousePercent: 32.5 });
    expect(rows.at(-1)).toMatchObject({ ageYears: 67, ageMonths: 0, workerPercent: 100, spousePercent: 50 });
  });

  it("the worker's own benefit matches at all 61 ages", () => {
    for (const r of rows) {
      const got = ownBenefitAtClaimMonthly(1000, age(r)) / 10; // percent of a $1,000 full benefit
      expect(Math.abs(got - r.workerPercent), `age ${r.ageYears}+${r.ageMonths}: app ${got.toFixed(3)}, SSA ${r.workerPercent}`).toBeLessThanOrEqual(ROUNDING);
    }
  });

  it("the spouse's benefit matches at all 61 ages", () => {
    for (const r of rows) {
      const got = spousalBenefitAtClaimMonthly(1000, age(r)) / 10; // percent of the worker's $1,000 full benefit
      expect(Math.abs(got - r.spousePercent), `age ${r.ageYears}+${r.ageMonths}: app ${got.toFixed(3)}, SSA ${r.spousePercent}`).toBeLessThanOrEqual(ROUNDING);
    }
  });
});

describe("the benefit formula: SSA's published worked examples", () => {
  for (const ex of doc.primaryInsuranceAmountExamples) {
    it(`${ex.id}: average indexed monthly earnings of $${ex.aime} gives a full benefit of $${ex.pia}`, () => {
      // The example only applies while the registry holds the same year's bend points.
      expect(BEND).toEqual(ex.bendPoints);
      // The app takes yearly income and divides by 12; SSA starts from the monthly average.
      const got = piaFromIncome(ex.aime * 12);
      expect(got).toBeCloseTo(ex.formulaResult, 2);
      // SSA then drops to the next lower dime. The app does not, so it may run up to 10 cents high.
      expect(got - ex.pia).toBeGreaterThanOrEqual(0);
      expect(got - ex.pia).toBeLessThan(0.1);
    });
  }

  for (const ex of doc.maximumEarnerExamples) {
    it(`${ex.id}: a top earner claiming at ${ex.claimAgeYears} and ${ex.claimAgeMonths} month gets $${ex.monthlyBenefit} a month`, () => {
      const pia = piaFromIncome(ex.aime * 12);
      const got = ownBenefitAtClaimMonthly(pia, ex.claimAgeYears + ex.claimAgeMonths / 12);
      // SSA rounds the full benefit down to a dime and the payment down to a dollar.
      expect(Math.floor(got)).toBe(ex.monthlyBenefit);
    });
  }
});

// DERIVED BY HAND from the published rule, not a published table. SSA prints the credit for
// waiting past full retirement age as a rate (see delayedRetirementCredit in published.json:
// "1943 or later | 8.0% | 2/3 of 1%", stopping at 70). For a full retirement age of 67 that
// rate gives 108% at 68, 116% at 69 and 124% at 70 and after. Arithmetic, not a referee.
describe("claiming late (derived by hand from SSA's published rate)", () => {
  const rule = doc.delayedRetirementCredit;
  it("adds 8% a year from 67 and stops at 70", () => {
    expect(rule.yearlyRate).toBe(0.08);
    expect(ownBenefitAtClaimMonthly(1000, 68)).toBeCloseTo(1080, 6);
    expect(ownBenefitAtClaimMonthly(1000, 69)).toBeCloseTo(1160, 6);
    expect(ownBenefitAtClaimMonthly(1000, rule.stopsAtAge)).toBeCloseTo(1240, 6);
    expect(ownBenefitAtClaimMonthly(1000, 72)).toBeCloseTo(1240, 6);
  });
  it("gives a spouse no credit for waiting past 67", () => {
    expect(spousalBenefitAtClaimMonthly(1000, 70)).toBe(500);
  });
});
