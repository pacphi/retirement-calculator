// One describe block per finding of the December 2026 calculation audit, so no finding can
// come back unnoticed. Expected values are either the audit's own check figures (computed
// from the published rule) or follow directly from the rule quoted in each block.
import { describe, expect, it } from "vitest";
import { calculateFederalTaxYear, realFactorFor, standardDeduction, taxableSS } from "./tax.js";
import {
  LOCATIONS, RMD_START_AGE, SENIOR_ADDON_MARRIED_PER_PERSON, SS_OASI_PAYABLE_SHARE, SS_OASI_SHORTFALL_YEAR,
  SS_PAYABLE_SHARE, SS_SHORTFALL_YEAR, SS_TRUSTEES_REPORT_YEAR, STD, TAX_YEAR, US_STATE_TAX,
} from "../retirementData.js";
import { param } from "../data/registry.js";
import { makeDefaultPlan } from "../defaultPlan.js";
import { buildPlanInputs, resolveSocialSecurityScenario } from "./plan.js";
import { benefits, simulate } from "./simulate.js";
import { ownBenefitAtClaimMonthly, piaEstimate, piaFromIncome, spousalBenefitAtClaimMonthly, ssJobCovered } from "./socialSecurity.js";
import { colaYearlyRate, nystrsEarlyRetirementFactor, nystrsPensionAnnual, pensionColaRule, pensionRealFactor } from "./pension.js";
import { residenceTaxForYear, ssExemptShareFor } from "./residenceTax.js";
import { rmdStartAge } from "./rmd.js";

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

describe("audit issue 3 / claim 5: a pension without a full COLA loses buying power", () => {
  const INFL = 0.025;
  const at = (type, yearsPaid, extra = {}) =>
    pensionRealFactor(pensionColaRule(type), { yearsPaid, ageAtStart: 65, inflation: INFL, ...extra });

  it("a no-COLA pension buys 61% as much after 20 years of 2.5% inflation, 48% after 30", () => {
    expect(at("txtrs", 20)).toBeCloseTo(1 / 1.025 ** 20, 12);
    expect(at("txtrs", 20)).toBeCloseTo(0.61, 2);
    expect(at("txtrs", 30)).toBeCloseTo(0.48, 2);
    expect(at("ohiostrs", 20)).toBeCloseTo(0.61, 2);
  });

  it("every plan starts at full value in its first year", () => {
    for (const t of ["drs", "fers", "calstrs", "calpers", "txtrs", "nystrs", "ohiostrs", "military", "generic"]) {
      expect(at(t, 0, { userCola: 0, startBenefit: 40000 }), t).toBe(1);
    }
  });

  it("military retired pay keeps pace with prices", () => {
    expect(at("military", 30)).toBe(1);
  });

  it("WA DRS keeps pace up to 3% and loses the excess above it", () => {
    expect(at("drs", 20)).toBeCloseTo(1, 12); // 2.5% is under the 3% cap
    const hot = pensionRealFactor(pensionColaRule("drs"), { yearsPaid: 20, ageAtStart: 65, inflation: 0.04 });
    expect(hot).toBeCloseTo((1.03 / 1.04) ** 20, 12);
  });

  it("CalPERS rises at most 2% a year, starting the second year after retirement", () => {
    expect(at("calpers", 1)).toBeCloseTo(1 / 1.025, 12);            // no adjustment yet
    expect(at("calpers", 2)).toBeCloseTo(1.02 / 1.025 ** 2, 12);    // first 2%
    expect(at("calpers", 20)).toBeCloseTo(1.02 ** 19 / 1.025 ** 20, 12);
  });

  it("FERS pays nothing before 62, then the tiered COLA", () => {
    const rule = pensionColaRule("fers");
    expect(colaYearlyRate(rule, 0.015)).toBeCloseTo(0.015, 12); // 2% or less: full
    expect(colaYearlyRate(rule, 0.025)).toBeCloseTo(0.02, 12);  // over 2% up to 3%: 2%
    expect(colaYearlyRate(rule, 0.04)).toBeCloseTo(0.03, 12);   // over 3%: one point less
    // Retire at 57: five years with no COLA, then 2% against 2.5% prices.
    const f = (yearsPaid) => pensionRealFactor(rule, { yearsPaid, ageAtStart: 57, inflation: INFL });
    expect(f(5)).toBeCloseTo(1 / 1.025 ** 5, 12);
    expect(f(6)).toBeCloseTo(1.02 / 1.025 ** 6, 12);
    expect(f(10)).toBeCloseTo(1.02 ** 5 / 1.025 ** 10, 12);
  });

  it("CalSTRS adds 2% of the starting benefit each year, not compounded, with an 85% floor", () => {
    expect(at("calstrs", 10)).toBeCloseTo((1 + 0.02 * 10) / 1.025 ** 10, 12);
    // At 4% inflation the simple 2% falls behind until the purchasing-power floor holds it.
    const hot = (yearsPaid) => pensionRealFactor(pensionColaRule("calstrs"), { yearsPaid, ageAtStart: 62, inflation: 0.04 });
    expect(hot(5)).toBeCloseTo(1.1 / 1.04 ** 5, 12);
    expect(hot(30)).toBe(0.85);
  });

  it("NYSTRS pays half of inflation on the first $18,000 only, from 62 and five years retired", () => {
    const rule = pensionColaRule("nystrs");
    expect(colaYearlyRate(rule, 0.025)).toBeCloseTo(0.0125, 12);
    expect(colaYearlyRate(rule, 0.01)).toBeCloseTo(0.01, 12);  // floor
    expect(colaYearlyRate(rule, 0.08)).toBeCloseTo(0.03, 12);  // cap
    const f = (yearsPaid, startBenefit) => pensionRealFactor(rule, { yearsPaid, ageAtStart: 63, inflation: INFL, startBenefit, yearsUntilStart: 0 });
    // Years 1-4: retired under five years, no COLA.
    expect(f(4, 18000)).toBeCloseTo(1 / 1.025 ** 4, 12);
    // Year 5 on: 1.25% of the starting benefit a year when the whole benefit is under the limit.
    expect(f(10, 18000)).toBeCloseTo((1 + 0.0125 * 6) / 1.025 ** 10, 12);
    // A $36,000 pension earns the adjustment on half of itself.
    expect(f(10, 36000)).toBeCloseTo((1 + 0.0125 * 6 * 0.5) / 1.025 ** 10, 12);
  });

  it("a generic pension follows the yearly increase the user enters", () => {
    expect(at("generic", 20, { userCola: 0 })).toBeCloseTo(1 / 1.025 ** 20, 12);
    expect(at("generic", 20, { userCola: 2.5 })).toBeCloseTo(1, 12);
    expect(at("generic", 20, { userCola: 2 })).toBeCloseTo((1.02 / 1.025) ** 20, 12);
    expect(at("generic", 20, { userCola: null })).toBe(1); // not answered: keeps pace, as before
  });

  it("with no inflation nothing erodes", () => {
    for (const t of ["drs", "fers", "calpers", "txtrs", "ohiostrs", "military"]) {
      expect(pensionRealFactor(pensionColaRule(t), { yearsPaid: 25, ageAtStart: 60, inflation: 0 }), t).toBe(1);
    }
  });

  it("the simulation pays the shrinking amount", () => {
    const s = {
      ...makeDefaultPlan(), life: { on: false, deathAgeA: 95, deathAgeB: 95, pensionPct: 0 },
      ageA: 60, ageB: 60, stopA: 60, stopB: 60,
      pensionOn: true, pensionType: "generic", genericPensionMonthly: 2000, genericCola: 0, pensionAge: 60, inflation: 0.025,
    };
    const rows = simulate(buildPlanInputs(s), { haircut: 1, cutYear: 9999 }).rows;
    expect(rows.find((r) => r.aB === 60).pens).toBeCloseTo(24000, 6);
    expect(rows.find((r) => r.aB === 80).pens).toBeCloseTo(24000 / 1.025 ** 20, 6);
    expect(rows.find((r) => r.aB === 80).pensionCola).toBeCloseTo(0.61, 2);
    // The same pension with a COLA equal to inflation stays whole.
    const whole = simulate(buildPlanInputs({ ...s, genericCola: 2.5 }), { haircut: 1, cutYear: 9999 }).rows;
    expect(whole.find((r) => r.aB === 80).pens).toBeCloseTo(24000, 6);
  });
});

describe("audit issue 9: a job outside Social Security earns no income-based estimate", () => {
  const base = { incomeA: 80000, incomeB: 90000, pensionOn: true, pensionType: "calstrs" };

  it("starts from 'no' for CalSTRS, Texas TRS and STRS Ohio, and 'yes' otherwise", () => {
    for (const t of ["calstrs", "txtrs", "ohiostrs"]) expect(ssJobCovered({ ...base, pensionType: t }, "B"), t).toBe(false);
    for (const t of ["drs", "fers", "calpers", "nystrs", "military", "generic"]) expect(ssJobCovered({ ...base, pensionType: t }, "B"), t).toBe(true);
    // The flag belongs to the pension-holder (spouse B), and only when a pension is included.
    expect(ssJobCovered(base, "A")).toBe(true);
    expect(ssJobCovered({ ...base, pensionOn: false }, "B")).toBe(true);
  });

  it("lets the user's own answer win either way", () => {
    expect(ssJobCovered({ ...base, ssCoveredB: true }, "B")).toBe(true);
    expect(ssJobCovered({ ...base, pensionType: "fers", ssCoveredB: false }, "B")).toBe(false);
    expect(ssJobCovered({ ...base, ssCoveredA: false }, "A")).toBe(false);
  });

  it("zeroes the income estimate but never a statement figure", () => {
    expect(piaEstimate(base, "B")).toBe(0);
    expect(piaEstimate(base, "A")).toBe(piaFromIncome(80000));
    const est = benefits({ ...base, ssModeA: "estimate", ssModeB: "estimate", claimA: 67, claimB: 67, ageA: 60, ageB: 60 });
    expect(est.piaB).toBe(0);
    expect(est.piaA).toBeGreaterThan(0);
    const stmt = benefits({ ...base, ssModeA: "estimate", ssModeB: "statement", ssFraB: 12000, claimA: 67, claimB: 67, ageA: 60, ageB: 60 });
    expect(stmt.piaB).toBe(1000);
  });
});

describe("audit issue 12: rental income is taxed by the state or country of residence", () => {
  const profile = { wageRate: 0.05, taxesSS: false, pensionExclusion: "full", taxesTradWithdrawal: true, retireRate: 0.05, propertyTaxRate: 0 };

  it("adds rent to the residence tax base", () => {
    expect(residenceTaxForYear(profile, { isRetirement: true, otherOrdinary: 20000 })).toBeCloseTo(1000, 6);
  });

  it("the simulation passes rental income through", () => {
    const s = {
      ...makeDefaultPlan(), life: { on: false, deathAgeA: 95, deathAgeB: 95, pensionPct: 0 },
      ageA: 68, ageB: 68, stopA: 60, stopB: 60, claimA: 67, claimB: 67,
      retireLoc: "US -- California", stateCode: "CA", relocationYear: TAX_YEAR, workLoc: "CA",
      properties: [{ id: "p", label: "Rental", place: "US -- California", value: 600000, year: TAX_YEAR, strategy: "rent", on: true }],
    };
    const inp = buildPlanInputs(s);
    const withRent = simulate(inp, { haircut: 1, cutYear: 9999 }).rows[0];
    expect(withRent.rent).toBeGreaterThan(0);
    // Same household, same rent, in a state with no income tax: the only difference is state tax.
    const noTax = simulate(buildPlanInputs({ ...s, stateCode: "WA" }), { haircut: 1, cutYear: 9999 }).rows[0];
    expect(withRent.tax).toBeGreaterThan(noTax.tax);
  });
});

describe("audit claim 3: Social Security shortfall follows the newest Trustees report", () => {
  it("combined funds: 83% payable from 2034 (2026 report)", () => {
    expect(SS_TRUSTEES_REPORT_YEAR).toBe(2026);
    expect(SS_PAYABLE_SHARE).toBe(0.83);
    expect(SS_SHORTFALL_YEAR).toBe(2034);
    expect(resolveSocialSecurityScenario({ ssMode: "trustees" })).toEqual({ effHaircut: 0.83, effCutYear: 2034 });
    expect(makeDefaultPlan().ssHaircut).toBe(83);
    expect(makeDefaultPlan().ssCutYear).toBe(2034);
  });

  it("retirement fund alone: 78% payable from 2033", () => {
    expect(SS_OASI_PAYABLE_SHARE).toBe(0.78);
    expect(SS_OASI_SHORTFALL_YEAR).toBe(2033);
    expect(resolveSocialSecurityScenario({ ssMode: "oasi", ssCutYear: 2040 })).toEqual({ effHaircut: 0.78, effCutYear: 2033 });
  });

  it("keeps the other scenarios", () => {
    expect(resolveSocialSecurityScenario({ ssMode: "full" })).toEqual({ effHaircut: 1, effCutYear: 9999 });
    expect(resolveSocialSecurityScenario({ ssMode: "custom", ssHaircut: 70, ssCutYear: 2031 })).toEqual({ effHaircut: 0.7, effCutYear: 2031 });
    expect(resolveSocialSecurityScenario({ ssMode: "trustees", ssCutYear: 2036 }).effCutYear).toBe(2036);
  });

  it("keeps the 2025 report's figures as history", () => {
    expect(param("us.ss.trust_fund.payable_share", 2025)).toBe(0.81);
  });
});

describe("audit claim 4: NYSTRS Tier 6 early retirement is 6.5% a year before 63", () => {
  it("25 years and $100,000 final average salary: $21,600 at 55 and $39,150 at 61", () => {
    expect(nystrsPensionAnnual(55, 25, 100000)).toBeCloseTo(21600, 6);
    expect(nystrsPensionAnnual(61, 25, 100000)).toBeCloseTo(39150, 6);
    expect(nystrsPensionAnnual(63, 25, 100000)).toBeCloseTo(45000, 6);
  });

  it("prorates by month and honors the 58-with-30-years rule", () => {
    expect(nystrsEarlyRetirementFactor(62.5, 25)).toBeCloseTo(1 - 0.065 * 0.5, 12);
    expect(nystrsEarlyRetirementFactor(58, 30)).toBe(1);
    expect(nystrsEarlyRetirementFactor(58, 29)).toBeCloseTo(1 - 0.065 * 5, 12);
  });
});

describe("audit claim 16: Colorado, Mississippi and Portugal figures", () => {
  it("Colorado does not tax the Social Security of people 65 or older", () => {
    const co = US_STATE_TAX.CO;
    expect(co.ssExemptFromAge).toBe(65);
    expect(ssExemptShareFor(co, [{ age: 66, amount: 30000 }, { age: 67, amount: 20000 }])).toBe(1);
    expect(ssExemptShareFor(co, [{ age: 66, amount: 30000 }, { age: 62, amount: 10000 }])).toBeCloseTo(0.75, 12);
    expect(ssExemptShareFor(co, [{ age: 62, amount: 30000 }])).toBe(0);
    expect(ssExemptShareFor(US_STATE_TAX.MN, [{ age: 70, amount: 30000 }])).toBe(0); // no age rule there
    const base = { isRetirement: true, ss: 50000, ssTaxablePortion: 40000 };
    expect(residenceTaxForYear(co, { ...base, ssExemptShare: 1 })).toBe(0);
    expect(residenceTaxForYear(co, { ...base, ssExemptShare: 0 })).toBeCloseTo(40000 * co.retireRate, 6);
    expect(residenceTaxForYear(co, { ...base, ssExemptShare: 0.75 })).toBeCloseTo(10000 * co.retireRate, 6);
  });

  it("Mississippi's rate is 4% for 2026 (4.4% in 2025)", () => {
    expect(US_STATE_TAX.MS.wageRate).toBe(0.04);
    expect(US_STATE_TAX.MS.retireRate).toBe(0.04);
    expect(param("us.state.ms.tax_profile", 2025).wageRate).toBe(0.044);
  });

  it("Portugal's D7 visa note uses the 2026 minimum wage", () => {
    const pt = LOCATIONS.find((l) => l.name === "Portugal");
    expect(pt.note).toMatch(/EUR11,040/);
    expect(pt.note).not.toMatch(/10,440/);
  });
});

describe("audit claim 18: the app prints the withdrawal age the engine uses", () => {
  it("73 for people born before 1960, 75 for 1960 or later", () => {
    expect(rmdStartAge(1959)).toBe(73);
    expect(rmdStartAge(1960)).toBe(75);
    expect(RMD_START_AGE).toEqual({ bornBefore1960: 73, born1960OrLater: 75 });
  });
});
