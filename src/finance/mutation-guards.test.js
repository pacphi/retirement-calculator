// Tests added because a deliberate mistake survived the suite (tools/mutation, issue #101).
// Each test names the mistake it now catches. Expected values are worked by hand from the
// published rule, step by step in the comment; none comes from the app or an outside tool,
// so these are guards, not referee cases.
import { describe, expect, it } from "vitest";
import { capitalGainsTax, seniorEligibleCount, standardDeduction, taxableSS } from "./tax.js";
import { piaEstimate, piaFromIncome } from "./socialSecurity.js";
import { CAPITAL_GAINS, PROV, SENIOR_ADDON_SINGLE, SENIOR_BONUS, STD } from "../retirementData.js";

describe("capital gains: a gain large enough to reach the 20% rate, with no ordinary income", () => {
  // Mistake caught: measuring the 15% band from ordinary income instead of from the 0% line.
  // Rule: gains fill the 0% band first, then the 15% band up to the second line, and only the
  // rest is taxed at 20%. With no ordinary income the 15% band is exactly (second line minus
  // first line) wide.
  it.each(["single", "married"])("%s: 15% applies only between the two lines", (status) => {
    const [zeroMax, fifteenMax] = CAPITAL_GAINS.thresholds[status];
    const gains = fifteenMax + 100000;
    const byHand = (fifteenMax - zeroMax) * 0.15 + 100000 * 0.2;
    expect(capitalGainsTax(gains, 0, status)).toBeCloseTo(byHand, 6);
  });
});

describe("taxable Social Security: a small benefit with income just over the second line", () => {
  // Mistake caught: not limiting the first-tier amount to half the benefit.
  // IRS worksheet steps (Publication 915), single filer, $8,000 of benefits, $32,000 of other
  // income:
  //   half the benefit                               4,000
  //   plus other income = the income test figure    36,000
  //   over the first line (25,000)                  11,000
  //   over the second line (34,000)                  2,000
  //   lesser of 11,000 and the gap (9,000)           9,000; half of it 4,500
  //   lesser of that 4,500 and half the benefit      4,000   <- the step the mistake skips
  //   85% of the 2,000                               1,700
  //   total                                          5,700
  //   85% of the benefit                             6,800
  //   taxable = the lesser of 5,700 and 6,800        5,700
  it("single, $8,000 of benefits, $32,000 of other income: $5,700 is taxable", () => {
    expect(PROV.single).toEqual([25000, 34000]);
    expect(taxableSS(32000, 8000, "single")).toBeCloseTo(5700, 6);
  });
  // Married: lines 32,000 and 44,000 (gap 12,000). $10,000 of benefits, $41,000 other income:
  //   half 5,000; income test 46,000; over first 14,000; over second 2,000;
  //   lesser of 14,000 and 12,000 = 12,000, half 6,000; lesser of 6,000 and 5,000 = 5,000;
  //   85% of 2,000 = 1,700; total 6,700; 85% of benefits 8,500; taxable 6,700.
  it("married, $10,000 of benefits, $41,000 of other income: $6,700 is taxable", () => {
    expect(PROV.married).toEqual([32000, 44000]);
    expect(taxableSS(41000, 10000, "married")).toBeCloseTo(6700, 6);
  });
});

describe("age-65 deductions for a single filer start at 65, not 66", () => {
  // Mistake caught: treating a single filer as 65 only from age 66.
  it("counts a single filer who is exactly 65", () => {
    expect(seniorEligibleCount("single", 64)).toBe(0);
    expect(seniorEligibleCount("single", 65)).toBe(1);
  });
  it("gives the age add-on and the senior deduction at exactly 65, and neither at 64", () => {
    const at = (ageA) => standardDeduction({ status: "single", ageA, ageB: null, agi: 30000, year: null });
    expect(at(64)).toBe(STD.single);
    expect(at(65)).toBe(STD.single + SENIOR_ADDON_SINGLE + SENIOR_BONUS);
  });
});

describe("the income-based Social Security estimate uses each spouse's own pay", () => {
  // Mistake caught: using the first spouse's pay for both estimates.
  it("spouse B's estimate follows spouse B's income", () => {
    const plan = { incomeA: 40000, incomeB: 110000, ssCoveredA: true, ssCoveredB: true };
    expect(piaEstimate(plan, "A")).toBe(piaFromIncome(40000));
    expect(piaEstimate(plan, "B")).toBe(piaFromIncome(110000));
    expect(piaEstimate(plan, "B")).toBeGreaterThan(piaEstimate(plan, "A"));
  });
});
