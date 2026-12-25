// One describe block per finding of the December 2026 calculation audit, so no finding can
// come back unnoticed. Expected values are either the audit's own check figures (computed
// from the published rule) or follow directly from the rule quoted in each block.
import { describe, expect, it } from "vitest";
import { calculateFederalTaxYear, realFactorFor, standardDeduction, taxableSS } from "./tax.js";
import { TAX_YEAR, STD, SENIOR_ADDON_MARRIED_PER_PERSON } from "../retirementData.js";

describe("audit issue 1: senior deduction phases out per person", () => {
  // IRS, tax inflation adjustments for 2026: $6,000 per eligible person, reduced by 6% of
  // income over $75,000 (single) or $150,000 (joint). For a couple both 65+ it ends at $250,000.
  const bonus = (status, ageA, ageB, agi) =>
    standardDeduction({ status, ageA, ageB, agi, year: TAX_YEAR })
    - standardDeduction({ status, ageA, ageB, agi, year: TAX_YEAR + 10 }); // after the sunset: no bonus

  it("couple, both 65 or older: $12,000 at $150,000, $6,000 at $200,000, $0 at $250,000", () => {
    expect(bonus("married", 66, 66, 150000)).toBeCloseTo(12000, 6);
    expect(bonus("married", 66, 66, 200000)).toBeCloseTo(6000, 6);
    expect(bonus("married", 66, 66, 250000)).toBeCloseTo(0, 6);
    expect(bonus("married", 66, 66, 300000)).toBeCloseTo(0, 6);
  });

  it("couple, one spouse 65 or older: one $6,000 deduction, gone at $250,000", () => {
    expect(bonus("married", 66, 60, 150000)).toBeCloseTo(6000, 6);
    expect(bonus("married", 66, 60, 200000)).toBeCloseTo(3000, 6);
    expect(bonus("married", 66, 60, 250000)).toBeCloseTo(0, 6);
  });

  it("single filer: $6,000 at $75,000, $3,000 at $125,000, $0 at $175,000", () => {
    expect(bonus("single", 66, 0, 75000)).toBeCloseTo(6000, 6);
    expect(bonus("single", 66, 0, 125000)).toBeCloseTo(3000, 6);
    expect(bonus("single", 66, 0, 175000)).toBeCloseTo(0, 6);
  });

  it("leaves the ordinary standard deduction and age add-on alone", () => {
    expect(standardDeduction({ status: "married", ageA: 66, ageB: 66, agi: 400000, year: TAX_YEAR }))
      .toBe(STD.married + 2 * SENIOR_ADDON_MARRIED_PER_PERSON);
  });
});

describe("audit issue 2: Social Security tax lines shrink in today's dollars", () => {
  // The $32,000 / $44,000 lines (couple) are fixed dollars, never indexed (SSA). In a model
  // that works in today's dollars they fall by inflation every year.
  const at = (yearsAhead) => ({ year: TAX_YEAR + yearsAhead, inflation: 0.025 });

  it("reproduces the audit's check: $45,000 of benefits plus $30,000 of other income", () => {
    expect(taxableSS(30000, 45000, "married")).toBeCloseTo(13225, 0);
    expect(taxableSS(30000, 45000, "married", at(0))).toBeCloseTo(13225, 0);
    expect(taxableSS(30000, 45000, "married", at(20))).toBeCloseTo(25462, 0);
  });

  it("reads which figures erode from the registry, not from a list in code", () => {
    const real = at(20);
    const shrink = 1 / 1.025 ** 20;
    // indexation: none
    expect(realFactorFor("us.fed.ss_benefit_tax.thresholds.married", real)).toBeCloseTo(shrink, 12);
    expect(realFactorFor("us.fed.senior_bonus.amount", real)).toBeCloseTo(shrink, 12);
    expect(realFactorFor("us.fed.senior_bonus.phaseout_start.married", real)).toBeCloseTo(shrink, 12);
    // indexation: cpi — brackets and the standard deduction keep pace with prices
    expect(realFactorFor("us.fed.income_tax.brackets.married", real)).toBe(1);
    expect(realFactorFor("us.fed.std_deduction.married", real)).toBe(1);
  });

  it("uses today's lines when no year or no inflation is given", () => {
    expect(realFactorFor("us.fed.ss_benefit_tax.thresholds.married", null)).toBe(1);
    expect(realFactorFor("us.fed.ss_benefit_tax.thresholds.married", { year: TAX_YEAR + 20 })).toBe(1);
    expect(realFactorFor("us.fed.ss_benefit_tax.thresholds.married", { inflation: 0.025 })).toBe(1);
  });

  it("raises the tax bill of the same real income later in the plan", () => {
    const base = { status: "married", ageA: 70, ageB: 70, pension: 30000, socialSecurity: 45000 };
    const now = calculateFederalTaxYear({ ...base, year: TAX_YEAR + 5, inflation: 0.025 });
    const later = calculateFederalTaxYear({ ...base, year: TAX_YEAR + 25, inflation: 0.025 });
    const flat = calculateFederalTaxYear({ ...base, year: TAX_YEAR + 25 });
    expect(later.taxableSocialSecurity).toBeGreaterThan(now.taxableSocialSecurity);
    expect(later.tax).toBeGreaterThan(flat.tax);
  });
});
