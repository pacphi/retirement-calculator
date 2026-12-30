// Referee: worked examples and tables printed by each pension plan, transcribed in
// pensions/published.json with the page and quote for each. See the README there.
import { describe, expect, it } from "vitest";
import {
  calpersAgeFactor, calpersPensionAnnual, calstrsAgeFactor, calstrsPensionAnnual, fersEligible, fersMultiplier, fersPensionAnnual, militaryPensionAnnual,
  nystrsEarlyRetirementFactor, nystrsPensionAnnual, nystrsPensionFactor, ohioStrsPensionAnnual, ohioStrsUnreducedEligible,
  pensionColaRule, pensionERF, txTrsPensionAnnual, txTrsReductionFactor,
} from "../../src/finance/pension.js";
import { FERS_MRA } from "../../src/pensionData.js";
import { benefits } from "../../src/finance/simulate.js";
import { param } from "../../src/data/registry.js";
import doc from "./pensions/published.json" with { type: "json" };

describe("Washington DRS (TRS Plan 2)", () => {
  for (const ex of doc.waDrs.examples) {
    it(`${ex.id}: age ${ex.age}, ${ex.years} years, $${ex.monthlyAfc} average pay gives $${ex.monthlyBenefit} a month`, () => {
      const b = benefits({ pensionOn: true, pensionType: "drs", plan: ex.plan, pensionAge: ex.age, pYears: ex.years, afc: ex.monthlyAfc * 12, claimA: 67, claimB: 67 });
      const appFactor = pensionERF(ex.age, ex.years, ex.plan);
      if (ex.factorYear) {
        // DRS changes the under-30-years factors each year and the page's example keeps an
        // earlier year's. Check the registry holds that year's factor, then the app's formula
        // (2% x years x average pay) with the page's factor in place of the base year's.
        expect(param("pension.wa-drs.erf_under_30", ex.factorYear)[ex.age]).toBe(ex.factor);
        expect((b.pension / 12 / appFactor) * ex.factor).toBeCloseTo(ex.monthlyBenefit, 2);
      } else {
        expect(appFactor).toBe(ex.factor);
        expect(b.pension / 12).toBeCloseTo(ex.monthlyBenefit, 2);
      }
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

  // Audit claim 4: the registry once held 73% at 55 and 94% at 61; NYSTRS prints 48% and 87%
  // (factor = 1 - 6.5% x years before 63). Kept as its own block.
  it("the early-retirement age factor equals NYSTRS's table at every age from 55 to 62", () => {
    for (const [age, pct] of Object.entries(doc.nystrs.ageFactorTable.percentByAge)) {
      expect(nystrsEarlyRetirementFactor(Number(age), 25) * 100, `age ${age}`).toBeCloseTo(pct, 6);
    }
  });
  it("30 years of service retiring at 55 pays 26.4% of salary", () => {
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
  it("the handbook's member (62 with 23 years) is paid in full at her own age: the Rule of 80 at 62", () => {
    const ex = doc.txTrs.examples.find((e) => e.id === "txtrs-handbook-p32");
    expect(txTrsReductionFactor(ex.age, ex.years)).toBe(1);
    expect(Math.abs(txTrsPensionAnnual(ex.age, ex.years, ex.averageSalary) - ex.annualAnnuity)).toBeLessThan(1);
  });
});

describe("Texas TRS: early-age reduction (TRS Rule 29.11 table, Tier 5)", () => {
  const t = doc.txTrs.earlyAgeTable;
  it("pays TRS's percentage at every whole age from 55 to 64 without the Rule of 80", () => {
    for (const [age, pct] of Object.entries(t.percentByAge)) {
      // 10 years of service: no Rule of 80 at any age below 70.
      expect(txTrsReductionFactor(Number(age), 10) * 100, `age ${age}`).toBeCloseTo(pct, 9);
    }
  });
  it("follows the three monthly rows that were read (55, 60 and 64)", () => {
    for (const [age, row] of Object.entries(t.monthlyRows)) {
      row.forEach((pct, month) => {
        // The figure prints two decimals.
        expect(Math.abs(txTrsReductionFactor(Number(age) + month / 12, 10) * 100 - pct), `age ${age} + ${month} months`).toBeLessThan(0.006);
      });
    }
  });
  it("cuts 5% for each year under 62 with the Rule of 80 or with 30 years", () => {
    expect(t.rules.quote).toMatch(/five percent for each year/);
    expect(txTrsReductionFactor(61, 19)).toBeCloseTo(0.95, 10); // Rule of 80 at 61: one year under 62
    expect(txTrsReductionFactor(58, 25)).toBeCloseTo(0.8, 10); // Rule of 80 at 58: four years under
    expect(txTrsReductionFactor(48, 30)).toBeCloseTo(0.3, 10); // 30 years, no Rule of 80: fourteen years under
  });
});

describe("CalSTRS", () => {
  for (const ex of doc.calstrs.examples) {
    it(`${ex.id}: ${ex.years} years at age ${ex.age} pays ${ex.shareOfFinalCompensation * 100}% of final pay`, () => {
      expect(calstrsPensionAnnual(ex.age, ex.years, 100000, ex.tier) / 100000).toBeCloseTo(ex.shareOfFinalCompensation, 10);
    });
  }
  it("both age-factor tables equal 'The Age Factor' at every whole age", () => {
    const t = doc.calstrs.ageFactorTables;
    for (const [age, pct] of Object.entries(t.twoAt60)) expect(calstrsAgeFactor(Number(age), "2at60") * 100, `2at60 age ${age}`).toBeCloseTo(pct, 9);
    for (const [age, pct] of Object.entries(t.twoAt62)) expect(calstrsAgeFactor(Number(age), "2at62") * 100, `2at62 age ${age}`).toBeCloseTo(pct, 9);
  });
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

describe("CalPERS: benefit factor charts", () => {
  const charts = doc.calpers.benefitFactorCharts;
  it("Local Miscellaneous 2% at 55 equals CalPERS's chart at every whole age (read live)", () => {
    for (const [age, pct] of Object.entries(charts.classic2at55.percentByAge)) {
      expect(calpersAgeFactor(Number(age), "classic2at55") * 100, `age ${age}`).toBeCloseTo(pct, 9);
    }
    expect(calpersAgeFactor(49, "classic2at55")).toBe(0); // minimum retirement age is 50
    expect(calpersAgeFactor(70, "classic2at55") * 100).toBeCloseTo(2.418, 9); // "63 or older"
  });
  it("State Miscellaneous 2% at 62 equals CalPERS's chart at every whole age", () => {
    for (const [age, pct] of Object.entries(charts.pepra2at62.percentByAge)) {
      expect(calpersAgeFactor(Number(age), "pepra2at62") * 100, `age ${age}`).toBeCloseTo(pct, 9);
    }
    expect(calpersAgeFactor(51, "pepra2at62")).toBe(0); // minimum retirement age is 52
  });
});

describe("STRS Ohio", () => {
  for (const ex of doc.ohioStrs.examples) {
    it(`${ex.id}: ${ex.years} years pays ${ex.shareOfFinalAverageSalary * 100}% of final average salary`, () => {
      expect(ohioStrsPensionAnnual(60, ex.years, 100000) / 100000).toBeCloseTo(ex.shareOfFinalAverageSalary, 10);
    });
  }
  // The schedule was read in search excerpts of STRS Ohio's pages, not on the live pages.
  // This checks the app applies the schedule as recorded; it is not proof the schedule is current.
  it("applies the recorded service schedule by the year the pension starts", () => {
    for (const row of doc.ohioStrs.eligibilitySchedule.rows) {
      // A year that lies wholly inside the row's range (the app looks the rule up by calendar year).
      const year = Number(row.from.slice(0, 4)) + 1;
      expect(ohioStrsUnreducedEligible(55, row.unreducedAnyAgeYears, year), `${year}: ${row.unreducedAnyAgeYears} years`).toBe(true);
      expect(ohioStrsUnreducedEligible(55, row.unreducedAnyAgeYears - 1, year), `${year}: one year short`).toBe(false);
    }
  });
});

describe("Military retired pay", () => {
  for (const ex of doc.military.examples) {
    it(`${ex.id}: ${ex.years} years pays ${ex.shareOfPay * 100}% of average pay`, () => {
      expect(militaryPensionAnnual(ex.years, 100000, ex.plan) / 100000).toBeCloseTo(ex.shareOfPay, 10);
    });
  }
});

describe("Military: cost-of-living rule", () => {
  it("retired pay keeps pace with prices, as the Defense Department states for High-36 and BRS", () => {
    expect(doc.military.cola.quote).toMatch(/equal to the percentage increase in the CPI/);
    expect(pensionColaRule("military").type).toBe("full");
  });
});

describe("FERS: worked examples printed by OPM", () => {
  it("each printed annual amount is reproduced", () => {
    expect(doc.fers.examples.length).toBe(3);
    for (const ex of doc.fers.examples) {
      expect(fersPensionAnnual(ex.age, ex.years, ex.high3), ex.id).toBeCloseTo(ex.annual, 6);
    }
  });
});

describe("FERS: the rule as OPM states it (rule check)", () => {
  it("1% a year, or 1.1% at 62 or older with 20 or more years", () => {
    const [standard, enhanced] = doc.fers.rule;
    expect(fersMultiplier(61, 30)).toBe(standard.multiplier);
    expect(fersMultiplier(62, 19)).toBe(standard.multiplier);
    expect(fersMultiplier(62, 20)).toBe(enhanced.multiplier);
  });
  it("uses OPM's minimum retirement age for people born in 1970 or later, and OPM's age and service pairs", () => {
    expect(FERS_MRA).toBe(doc.fers.mraTable.bornIn1970OrLater);
    expect(fersEligible(62, 5)).toBe(true);
    expect(fersEligible(60, 20)).toBe(true);
    expect(fersEligible(57, 30)).toBe(true);
    expect(fersEligible(56, 30)).toBe(false);
    // The 10-year path (cut 5% for each year under 62) is not modeled: shown as not eligible.
    expect(fersEligible(57, 10)).toBe(false);
  });
});
