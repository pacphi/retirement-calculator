// Referee: worked examples and tables printed by each pension plan, transcribed in
// pensions/published.json with the page and quote for each. See the README there.
import { describe, expect, it } from "vitest";
import {
  calpersPensionAnnual, calstrsAgeFactor, calstrsPensionAnnual, fersMultiplier, militaryPensionAnnual,
  nystrsEarlyRetirementFactor, nystrsPensionAnnual, nystrsPensionFactor, ohioStrsPensionAnnual, pensionERF, txTrsPensionAnnual,
} from "../../src/finance/pension.js";
import { benefits } from "../../src/finance/simulate.js";
import doc from "./pensions/published.json" with { type: "json" };

describe("Washington DRS (TRS Plan 2)", () => {
  for (const ex of doc.waDrs.examples) {
    it(`${ex.id}: age ${ex.age}, ${ex.years} years, $${ex.monthlyAfc} average pay gives $${ex.monthlyBenefit} a month`, () => {
      expect(pensionERF(ex.age, ex.years, ex.plan)).toBe(ex.factor);
      const b = benefits({ pensionOn: true, pensionType: "drs", plan: ex.plan, pensionAge: ex.age, pYears: ex.years, afc: ex.monthlyAfc * 12, claimA: 67, claimB: 67 });
      expect(b.pension / 12).toBeCloseTo(ex.monthlyBenefit, 2);
    });
  }
  it("the 30-or-more-years early-retirement table equals the plan's table at every age", () => {
    for (const [age, factor] of Object.entries(doc.waDrs.erf30PlusTable.factorByAge)) {
      expect(pensionERF(Number(age), 30, 2), `age ${age}`).toBe(factor);
    }
  });
  it("the under-30-years table is within one point of the plan page's whole-percent table", () => {
    for (const [age, pct] of Object.entries(doc.waDrs.erfUnder30RoundedTable.percentByAge)) {
      expect(Math.abs(pensionERF(Number(age), 25, 2) * 100 - pct), `age ${age}`).toBeLessThan(1);
    }
  });
});

describe("NYSTRS Tier 6", () => {
  it("pension factor for 30 years is 55%", () => {
    const ex = doc.nystrs.pensionFactorExample;
    expect(nystrsPensionFactor(ex.years)).toBeCloseTo(ex.pensionFactor, 10);
  });
  it("age 63 with 31 years and a $100,000 salary pays $57,000", () => {
    const ex = doc.nystrs.workedExample;
    expect(nystrsPensionAnnual(ex.age, ex.years, ex.finalAverageSalary)).toBeCloseTo(ex.annualPension, 6);
  });
  it("the unreduced age pays 100%", () => {
    expect(nystrsEarlyRetirementFactor(63, 25)).toBe(doc.nystrs.ageFactorTable.percentByAge["63"] / 100);
  });

  // KNOWN FAILURE on this branch (audit claim 4). The registry holds 73% at 55 and 94% at 61;
  // NYSTRS prints 48% and 87%. Passes once the audit correction is merged (factor
  // = 1 - 6.5% x years before 63): then change `it.fails` to `it`.
  it.fails("the early-retirement age factor equals NYSTRS's table at every age from 55 to 62 (passes once audit claim 4 is merged)", () => {
    for (const [age, pct] of Object.entries(doc.nystrs.ageFactorTable.percentByAge)) {
      expect(nystrsEarlyRetirementFactor(Number(age), 25) * 100, `age ${age}`).toBeCloseTo(pct, 6);
    }
  });
  it.fails("30 years of service retiring at 55 pays 26.4% of salary (passes once audit claim 4 is merged)", () => {
    const ex = doc.nystrs.ageFactorExample;
    expect(nystrsPensionAnnual(ex.age, ex.years, 100000) / 100000).toBeCloseTo(ex.adjustedFactor, 6);
  });
});

describe("Texas TRS: the standard annuity formula", () => {
  for (const ex of doc.txTrs.examples) {
    it(`${ex.id}: ${ex.years} years on a $${ex.averageSalary} average salary pays $${ex.annualAnnuity} a year unreduced`, () => {
      // Age 65 with 5 or more years is unreduced in the tier the app models.
      expect(Math.abs(txTrsPensionAnnual(65, ex.years, ex.averageSalary) - ex.annualAnnuity)).toBeLessThan(1);
    });
  }
});

describe("CalSTRS", () => {
  for (const ex of doc.calstrs.examples) {
    it(`${ex.id}: ${ex.years} years at age ${ex.age} pays ${ex.shareOfFinalCompensation * 100}% of final pay`, () => {
      expect(calstrsPensionAnnual(ex.age, ex.years, 100000, ex.tier) / 100000).toBeCloseTo(ex.shareOfFinalCompensation, 10);
    });
  }
  it("age factors at 55, 56 and 57 equal the plan's slide", () => {
    for (const r of doc.calstrs.ageFactorRows.rows) {
      expect(calstrsAgeFactor(r.age, "2at60"), `2at60 age ${r.age}`).toBe(r.twoAt60);
      expect(calstrsAgeFactor(r.age, "2at62"), `2at62 age ${r.age}`).toBe(r.twoAt62);
    }
  });
});

describe("CalPERS (2% at 55)", () => {
  for (const ex of doc.calpers.examples) {
    it(`${ex.id}: ${ex.years} years at age ${ex.age} pays ${ex.shareOfFinalCompensation * 100}% of final pay`, () => {
      expect(calpersPensionAnnual(ex.age, ex.years, 100000, "classic2at55") / 100000).toBeCloseTo(ex.shareOfFinalCompensation, 10);
    });
  }
});

describe("STRS Ohio", () => {
  for (const ex of doc.ohioStrs.examples) {
    it(`${ex.id}: ${ex.years} years pays ${ex.shareOfFinalAverageSalary * 100}% of final average salary`, () => {
      expect(ohioStrsPensionAnnual(60, ex.years, 100000) / 100000).toBeCloseTo(ex.shareOfFinalAverageSalary, 10);
    });
  }
});

describe("Military retired pay", () => {
  for (const ex of doc.military.examples) {
    it(`${ex.id}: ${ex.years} years pays ${ex.shareOfPay * 100}% of average pay`, () => {
      expect(militaryPensionAnnual(ex.years, 100000, ex.plan) / 100000).toBeCloseTo(ex.shareOfPay, 10);
    });
  }
});

// Not a referee case: OPM prints the FERS rule in words with no worked dollar example.
describe("FERS: the rule as OPM states it (rule check, not a worked example)", () => {
  it("1% a year, or 1.1% at 62 or older with 20 or more years", () => {
    const [standard, enhanced] = doc.fers.rule;
    expect(fersMultiplier(61, 30)).toBe(standard.multiplier);
    expect(fersMultiplier(62, 19)).toBe(standard.multiplier);
    expect(fersMultiplier(62, 20)).toBe(enhanced.multiplier);
  });
});
