// One describe block per finding of the December 2026 calculation audit, so no finding can
// come back unnoticed. Expected values are either the audit's own check figures (computed
// from the published rule) or follow directly from the rule quoted in each block.
import { describe, expect, it } from "vitest";
import { calculateFederalTaxYear, realFactorFor, standardDeduction, taxableSS } from "./tax.js";
import { TAX_YEAR, STD, SENIOR_ADDON_MARRIED_PER_PERSON } from "../retirementData.js";
import { makeDefaultPlan } from "../defaultPlan.js";
import { buildPlanInputs } from "./plan.js";
import { benefits, simulate } from "./simulate.js";
import { ownBenefitAtClaimMonthly, spousalBenefitAtClaimMonthly } from "./socialSecurity.js";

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

describe("audit issue 8: a spousal benefit starts only after the higher earner files", () => {
  // SSA pays a spousal benefit only once the worker it is based on has filed.
  const base = {
    ...makeDefaultPlan(),
    life: { on: false, deathAgeA: 95, deathAgeB: 95, pensionPct: 0 },
    ageA: 62, ageB: 62, stopA: 62, stopB: 62,
    ssModeA: "statement", ssModeB: "statement",
    ssFraA: 6000,   // lower earner: $500 a month at full retirement age
    ssFraB: 36000,  // higher earner: $3,000 a month
    claimA: 62, claimB: 70,
    ssMode: "full",
  };
  const rowsFor = (over = {}) => simulate(buildPlanInputs({ ...base, ...over }), { haircut: 1, cutYear: 9999 }).rows;

  it("pays only the lower earner's own benefit until the higher earner claims", () => {
    const rows = rowsFor();
    const own = ownBenefitAtClaimMonthly(500, 62) * 12;
    for (const r of rows.filter((x) => x.aA >= 62 && x.aA < 70)) expect(r.ssA, `age ${r.aA}`).toBeCloseTo(own, 6);
  });

  it("steps up to the spousal amount in the year the higher earner claims", () => {
    const rows = rowsFor();
    // The spousal benefit begins when A is 70, past full retirement age: the full 50%.
    const spousal = spousalBenefitAtClaimMonthly(3000, 70) * 12;
    expect(spousal).toBeCloseTo(18000, 6);
    for (const r of rows.filter((x) => x.aA >= 70)) expect(r.ssA, `age ${r.aA}`).toBeCloseTo(spousal, 6);
  });

  it("reduces the spousal amount by the spouse's age when it starts, not their own claim age", () => {
    // Both file at 62: the spousal benefit starts at 62 and takes the full early reduction.
    const rows = rowsFor({ claimB: 62 });
    const at62 = spousalBenefitAtClaimMonthly(3000, 62) * 12;
    expect(rows.find((x) => x.aA === 62).ssA).toBeCloseTo(at62, 6);
    expect(benefits(buildPlanInputs({ ...base, claimB: 62 })).spousalStartAgeA).toBe(62);
  });

  it("works when the spouses differ in age", () => {
    // A is 5 years older than B. B (higher earner) claims at 67, when A is 72.
    const rows = rowsFor({ ageA: 67, ageB: 62, stopA: 67, stopB: 62, claimA: 67, claimB: 67 });
    const own = ownBenefitAtClaimMonthly(500, 67) * 12;
    expect(rows.find((x) => x.aA === 71).ssA).toBeCloseTo(own, 6);
    expect(rows.find((x) => x.aA === 72).ssA).toBeCloseTo(18000, 6);
  });
});
