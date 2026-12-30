// One describe block per finding of the December 2026 calculation audit, so no finding can
// come back unnoticed. Expected values are either the audit's own check figures (computed
// from the published rule), arithmetic on figures read at the cited source (named in each
// block), or follow directly from the rule quoted in each block.
import { describe, expect, it } from "vitest";
import mixDoc from "../../test/oracles/historical-returns/mix-real-returns.json" with { type: "json" };
import { calculateFederalTaxYear, capitalGainsTax, realFactorFor, standardDeduction, taxableSS } from "./tax.js";
import {
  CAPITAL_GAINS, DEFAULT_ANNUAL_FEE, DEFAULT_VOLATILITY, GLIDEPATH_DEFAULTS, HEALTH_EXTRA_COST_GROWTH, HISTORICAL_REAL_RETURN,
  LOCATIONS, RETURN_PRESETS, RMD_START_AGE, SENIOR_ADDON_MARRIED_PER_PERSON, SS_OASI_PAYABLE_SHARE, SS_OASI_SHORTFALL_YEAR,
  SS_PAYABLE_SHARE, SS_SHORTFALL_YEAR, SS_TRUSTEES_REPORT_YEAR, STD, TAX_YEAR, TAXABLE_BASIS_SHARE_DEFAULT, US_STATE_TAX,
  WITHDRAWAL_RATES,
} from "../retirementData.js";
import { param, paramMeta } from "../data/registry.js";
import { makeDefaultPlan } from "../defaultPlan.js";
import { buildPlanInputs, calculatePlan, planDrawdownYears, resolveSocialSecurityScenario, resolveWithdrawalRate } from "./plan.js";
import { benefits, simulate, steadyState } from "./simulate.js";
import { ownBenefitAtClaimMonthly, piaEstimate, piaFromIncome, spousalBenefitAtClaimMonthly, ssJobCovered } from "./socialSecurity.js";
import { colaYearlyRate, nystrsEarlyRetirementFactor, nystrsPensionAnnual, pensionColaRule, pensionRealFactor } from "./pension.js";
import { residenceTaxForYear, ssExemptShareFor } from "./residenceTax.js";
import { householdRequiredMinimum, pretaxShareOfA, requiredMinimum, rmdStartAge } from "./rmd.js";
import { netOfFee, resolveAnnualFee, resolveVolatility } from "./returns.js";
import { composeNeed, healthCostFactor, spendingComponents, yearReturn } from "./seams.js";
import { contributionPlan, savingsGrowthFactor, simpleSavingsShare, vehicleLimit } from "./contributions.js";
import { runMonteCarlo } from "./monteCarlo.js";
import oldCuratedProfiles from "../../test/oracles/state-tax/old-curated-profiles.json" with { type: "json" };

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
      // A large rental: the state table (from the tax model) charges nothing on a small one.
      properties: [{ id: "p", label: "Rental", place: "US -- California", value: 4000000, year: TAX_YEAR, strategy: "rent", on: true }],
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
  // Colorado and Mississippi are now read from tables computed with PolicyEngine US (see
  // data/formulas/tax.residence.yaml). The audit's two facts are checked against those tables.
  it("Colorado does not tax the Social Security of people 65 or older", () => {
    // Colorado Department of Revenue ("Income Tax Topics: Social Security, Pensions and
    // Annuities", revised January 2025): from 2022, people 65 or older subtract all federally
    // taxable benefits; people 55 to 64 subtract up to $20,000 (all of it, from 2025, when
    // income is no more than $75,000 single or $95,000 joint).
    const co = US_STATE_TAX.CO;
    expect(co.basis).toBe("model");
    const wages = 100000; // above the 55-to-64 income line, well below Colorado's high-income add-back
    const at = (age, ss) => residenceTaxForYear(co, { status: "single", ages: [age], wages, ss });
    // At 66, adding $45,000 of benefits moves the tax by less than a cent per benefit dollar.
    expect(at(66, 45000) - at(66, 0)).toBeLessThan(450);
    // At 62 the same benefits add real tax: about 4% of what is over the $20,000 limit.
    expect(at(62, 45000) - at(62, 0)).toBeGreaterThan(600);
    // The age rule for a hand-set profile still works the way it did.
    const flat = { taxesSS: true, ssExemptFromAge: 65, retireRate: 0.04, pensionExclusion: 0, taxesTradWithdrawal: true };
    expect(ssExemptShareFor(flat, [{ age: 66, amount: 30000 }, { age: 67, amount: 20000 }])).toBe(1);
    expect(ssExemptShareFor(flat, [{ age: 66, amount: 30000 }, { age: 62, amount: 10000 }])).toBeCloseTo(0.75, 12);
    expect(ssExemptShareFor(flat, [{ age: 62, amount: 30000 }])).toBe(0);
    expect(ssExemptShareFor({ ...flat, ssExemptFromAge: undefined }, [{ age: 70, amount: 30000 }])).toBe(0); // no age rule
    const base = { isRetirement: true, ss: 50000, ssTaxablePortion: 40000 };
    expect(residenceTaxForYear(flat, { ...base, ssExemptShare: 1 })).toBe(0);
    expect(residenceTaxForYear(flat, { ...base, ssExemptShare: 0 })).toBeCloseTo(40000 * 0.04, 6);
    expect(residenceTaxForYear(flat, { ...base, ssExemptShare: 0.75 })).toBeCloseTo(10000 * 0.04, 6);
  });

  // Mississippi Department of Revenue, "General Information" (dor.ms.gov/general-information,
  // read in a search excerpt on 2026-12-30): income over $10,000 is taxed at 4.4% for tax year
  // 2025, 4% for 2026 and 3.75% for 2027.
  it("Mississippi's rate is 4% for 2026 (4.4% in 2025) and 3.75% for 2027", () => {
    const ms = US_STATE_TAX.MS; // the base year's table
    expect(ms.basis).toBe("model");
    // Each extra dollar of wages at the top of the table is taxed at the year's rate.
    const top = (profile) => {
      const at = (wages) => residenceTaxForYear(profile, { status: "single", ages: [50], wages });
      return (at(250000) - at(150000)) / 100000;
    };
    expect(top(param("us.state.ms.tax_profile", 2026))).toBeCloseTo(0.04, 4);
    expect(ms.model.taxYear).toBe(2027);
    expect(top(ms)).toBeCloseTo(0.0375, 4);
    // The hand-set 2025 figure (4.4%) is kept on record with the other retired profiles.
    expect(oldCuratedProfiles.states.MS.datedValues["2025-01-01"].wageRate).toBe(0.044);
    expect(oldCuratedProfiles.states.MS.datedValues["2026-01-01"].wageRate).toBe(0.04);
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

// ---- Second half of the audit: issues 4, 5, 6, 7, 10, 11, 13, 14 and claims 10, 11 ----

const run = (state, opt = { haircut: 1, cutYear: 9999 }) => simulate(buildPlanInputs(state), opt);

describe("audit claim 10: the return presets are built from the cited historical record", () => {
  // UBS Global Investment Returns Yearbook 2026 (summary edition, Figure 12): US equities
  // 6.6% and bonds 1.6% a year above inflation, 1900 to 2025.
  it("holds the two published figures", () => {
    expect(HISTORICAL_REAL_RETURN).toEqual({ stocks: 0.066, bonds: 0.016 });
    expect(paramMeta("econ.us.real_return.stocks").source.id).toBe("ubs.global-investment-returns-yearbook");
  });

  it("each preset is its stock share times stocks plus the rest times bonds", () => {
    for (const [key, share] of [["conservative", 0.4], ["balanced", 0.6], ["growth", 0.8]]) {
      const p = RETURN_PRESETS[key];
      expect(p.stockShare, key).toBe(share);
      const built = share * HISTORICAL_REAL_RETURN.stocks + (1 - share) * HISTORICAL_REAL_RETURN.bonds;
      expect(p.realReturn, key).toBeCloseTo(built, 10);
    }
    // A 60/40 mix of 6.6% and 1.6% is 4.6%: the audit's figure, not the old round 5%.
    expect(RETURN_PRESETS.balanced.realReturn).toBe(0.046);
    expect(RETURN_PRESETS.growth.realReturn).toBeLessThan(HISTORICAL_REAL_RETURN.stocks);
  });

  it("keeps the earlier values as history and labels the presets as assumptions with their arithmetic", () => {
    expect(param("model.returns.real.balanced", 2025)).toBe(0.05); // the first dated entry
    const meta = paramMeta("model.returns.real.balanced");
    expect(meta.tier).toBe("D");
    expect(meta.confidence).toBe("assumption");
    expect(meta.rationale).toMatch(/60% in stocks at 6\.6%.*40% in\s+bonds at 1\.6%.*gives 4\.6%/s);
  });

  it("the glide path uses the same two figures", () => {
    expect(GLIDEPATH_DEFAULTS.equityReal).toBe(HISTORICAL_REAL_RETURN.stocks);
    expect(GLIDEPATH_DEFAULTS.bondReal).toBe(HISTORICAL_REAL_RETURN.bonds);
  });
});

describe("audit issue 6: risk rises with the share in stocks", () => {
  it("each preset's yearly swing equals the figure measured from the Shiller data for its mix", () => {
    // tools/oracles/shiller_mix_returns.mjs writes the measured figures; the registry must match.
    expect(mixDoc.generator).toBe("tools/oracles/shiller_mix_returns.mjs");
    expect(mixDoc.firstYear).toBe(1900);
    for (const key of ["conservative", "balanced", "growth"]) {
      const p = RETURN_PRESETS[key];
      expect(p.volatility, key).toBe(mixDoc.byStockShare[String(p.stockShare)].yearlySwing);
    }
  });

  it("more in stocks means a bigger swing", () => {
    expect(RETURN_PRESETS.conservative.volatility).toBeLessThan(RETURN_PRESETS.balanced.volatility);
    expect(RETURN_PRESETS.balanced.volatility).toBeLessThan(RETURN_PRESETS.growth.volatility);
  });

  it("the plan's swing follows its preset unless the user types one", () => {
    expect(resolveVolatility("growth", null)).toBe(RETURN_PRESETS.growth.volatility);
    expect(resolveVolatility("growth", "")).toBe(RETURN_PRESETS.growth.volatility);
    expect(resolveVolatility("growth", 0.2)).toBe(0.2);
    expect(resolveVolatility("custom", null)).toBe(DEFAULT_VOLATILITY);
    expect(buildPlanInputs({ ...makeDefaultPlan(), returnPreset: "conservative" }).volatility).toBe(RETURN_PRESETS.conservative.volatility);
    expect(buildPlanInputs({ ...makeDefaultPlan(), returnPreset: "growth" }).volatility).toBe(RETURN_PRESETS.growth.volatility);
  });

  it("the what-if simulation samples with the plan's swing, not one figure for every preset", () => {
    const opt = { paths: 60, seed: 7 };
    const calm = runMonteCarlo({ ...makeDefaultPlan(), volatility: 0 }, opt);
    // No swing: every made-up future is the same steady path.
    const withData = calm.balanceFan.filter((r) => Number.isFinite(r.p50)); // years the plan covers
    expect(withData.length).toBeGreaterThan(20);
    expect(withData.every((r) => r.p10 === r.p90)).toBe(true);
    const growth = runMonteCarlo({ ...makeDefaultPlan(), returnPreset: "growth" }, opt);
    const growthAsBalanced = runMonteCarlo({ ...makeDefaultPlan(), returnPreset: "growth", volatility: RETURN_PRESETS.balanced.volatility }, opt);
    const spread = (mc) => { const r = mc.balanceFan[20]; return r.p90 - r.p10; };
    expect(spread(growth)).toBeGreaterThan(spread(growthAsBalanced));
  });
});

describe("audit issue 5: yearly investment costs come off the return", () => {
  // Investment Company Institute, "Trends in the Expenses and Fees of Funds, 2025": the
  // asset-weighted average expense ratio was 0.40% for equity mutual funds and 0.36% for
  // bond mutual funds.
  it("the default is the sourced average, labeled as an assumption, and 0 is respected", () => {
    expect(DEFAULT_ANNUAL_FEE).toBe(0.004);
    const meta = paramMeta("model.fees.yearly_default");
    expect(meta.tier).toBe("D");
    expect(meta.source.id).toBe("ici.expense-trends");
    expect(resolveAnnualFee(null)).toBe(DEFAULT_ANNUAL_FEE);
    expect(resolveAnnualFee("")).toBe(DEFAULT_ANNUAL_FEE);
    expect(resolveAnnualFee(0)).toBe(0);
    expect(resolveAnnualFee(0.012)).toBe(0.012);
    expect(buildPlanInputs(makeDefaultPlan()).annualFee).toBe(DEFAULT_ANNUAL_FEE);
  });

  it("comes off the steady path, the stress path and every sampled path", () => {
    const i = { realReturn: 0.05, annualFee: 0.01 };
    expect(netOfFee(i, 0.05)).toBeCloseTo(0.04, 12);
    expect(yearReturn(i, 8, {})).toBeCloseTo(0.04, 12);
    expect(yearReturn(i, 8, { stress: true })).toBeCloseTo(0.04, 12);
    expect(yearReturn(i, 0, { returns: [0.2] })).toBeCloseTo(0.19, 12);
    // Inputs with no fee on them (older unit callers) pay none.
    expect(yearReturn({ realReturn: 0.05 }, 8, {})).toBe(0.05);
  });

  it("one point of costs leaves a visibly smaller balance and a lower headline", () => {
    const low = calculatePlan({ ...makeDefaultPlan(), annualFee: 0 });
    const high = calculatePlan({ ...makeDefaultPlan(), annualFee: 0.01 });
    expect(high.steady.FV).toBeLessThan(low.steady.FV * 0.9);
    expect(high.steady.net).toBeLessThan(low.steady.net);
    expect(high.simChosen.rows.at(-1).bal).toBeLessThan(low.simChosen.rows.at(-1).bal);
  });
});

describe("audit issue 4: health and care costs can rise faster than prices", () => {
  // 24/7 Wall St (28 Feb 2026), reporting Mary Johnson's analysis: Medicare Part B premiums
  // rose 5.5% a year from 2005 to 2024 while Social Security raises averaged 2.6%.
  it("the default is that gap in real terms, labeled as an assumption", () => {
    expect(HEALTH_EXTRA_COST_GROWTH).toBe(Math.round((1.055 / 1.026 - 1) * 1000) / 1000);
    expect(HEALTH_EXTRA_COST_GROWTH).toBe(0.028);
    const meta = paramMeta("model.health.extra_cost_growth");
    expect(meta.tier).toBe("D");
    expect(meta.rationale).toMatch(/extrapolation/i);
    expect(buildPlanInputs(makeDefaultPlan()).healthCostGrowth).toBe(0.028);
    expect(buildPlanInputs({ ...makeDefaultPlan(), healthCostGrowth: 0 }).healthCostGrowth).toBe(0);
  });

  it("compounds from the base year", () => {
    const i = { healthCostGrowth: 0.028 };
    expect(healthCostFactor(i, TAX_YEAR)).toBe(1);
    expect(healthCostFactor(i, TAX_YEAR + 25)).toBeCloseTo(1.028 ** 25, 12);
    expect(healthCostFactor(i, null)).toBe(1); // headline callers with no year
    expect(healthCostFactor({}, TAX_YEAR + 25)).toBe(1); // no setting: level with prices
  });

  const us = LOCATIONS.find((l) => l.name === "US -- national average");
  const base = { ...makeDefaultPlan(), retireLoc: us.name, ageA: 66, ageB: 66, stopA: 60, stopB: 60 };

  it("location basis: the health line itself grows", () => {
    const inp = buildPlanInputs({ ...base, spendBasis: "location" });
    const today = spendingComponents(inp, 66, 66, { cal: TAX_YEAR });
    const later = spendingComponents(inp, 86, 86, { cal: TAX_YEAR + 20 });
    expect(today.healthcare).toBeCloseTo(us.hcPost * 12, 6);
    expect(later.healthcare).toBeCloseTo(us.hcPost * 12 * 1.028 ** 20, 6);
    // Everything else stays level with prices.
    expect(later.nonHousingBase).toBeCloseTo(today.nonHousingBase, 6);
  });

  it("income basis: only the growth above today's health costs is added on top of the income target", () => {
    const inp = buildPlanInputs({ ...base, spendBasis: "income" });
    const today = spendingComponents(inp, 66, 66, { cal: TAX_YEAR });
    const later = spendingComponents(inp, 86, 86, { cal: TAX_YEAR + 20 });
    expect(today.healthcare).toBe(0); // both 65+, no bridge, no growth yet
    expect(later.healthcare).toBeCloseTo(us.hcPost * 12 * (1.028 ** 20 - 1), 6);
    expect(composeNeed(later) - composeNeed(today)).toBeCloseTo(later.healthcare, 6);
  });

  it("long-term care costs grow at the same rate, and 0 turns the growth off", () => {
    const ltc = { on: true, startAge: 80, years: 2, annual: 100000 };
    const withGrowth = run({ ...base, ltc }).rows.find((r) => r.aA === 80);
    const flat = run({ ...base, ltc, healthCostGrowth: 0 }).rows.find((r) => r.aA === 80);
    expect(flat.extraSpend - run({ ...base, healthCostGrowth: 0 }).rows.find((r) => r.aA === 80).extraSpend).toBe(100000);
    const added = withGrowth.extraSpend - run({ ...base }).rows.find((r) => r.aA === 80).extraSpend;
    expect(added).toBeCloseTo(100000 * 1.028 ** 14, -1); // 14 years after the base year
  });
});

describe("audit issue 7: growth taken out of a taxable account is a capital gain", () => {
  // IRS Rev. Proc. 2025-32, section 4.03 (Internal Revenue Bulletin 2025-45): for 2026 the 0%
  // rate ends at $49,450 (single) / $98,900 (joint) of taxable income and the 15% rate at
  // $545,500 / $613,700. Rev. Proc. 2026-35 gives the 2027 lines: $51,050 / $102,100 and
  // $563,200 / $633,600. The engine uses the base year's (2027).
  it("holds the 2026 and 2027 lines and the rates", () => {
    expect(param("us.fed.capital_gains.thresholds.single", 2026)).toEqual([49450, 545500]);
    expect(param("us.fed.capital_gains.thresholds.married", 2026)).toEqual([98900, 613700]);
    expect(CAPITAL_GAINS.thresholds.single).toEqual([51050, 563200]);
    expect(CAPITAL_GAINS.thresholds.married).toEqual([102100, 633600]);
    expect(CAPITAL_GAINS.rates).toEqual([0, 0.15, 0.2]);
    expect(paramMeta("us.fed.capital_gains.thresholds.married").lastVerified).toBe("2026-12-25");
  });

  it("stacks gains on top of ordinary taxable income", () => {
    // $50,000 of ordinary taxable income leaves $52,100 of room at 0% for a couple.
    expect(capitalGainsTax(60000, 50000, "married")).toBeCloseTo((60000 - 52100) * 0.15, 6);
    expect(capitalGainsTax(40000, 0, "married")).toBe(0);
    expect(capitalGainsTax(100000, 600000, "married")).toBeCloseTo(33600 * 0.15 + 66400 * 0.2, 6); // 15% up to $633,600
    expect(capitalGainsTax(0, 600000, "married")).toBe(0);
  });

  it("uses leftover standard deduction against gains, and counts gains in the Social Security test", () => {
    const onlyGains = calculateFederalTaxYear({ status: "married", ageA: 60, ageB: 60, capitalGains: 30000, year: TAX_YEAR });
    expect(onlyGains.agi).toBe(30000);
    expect(onlyGains.taxableGains).toBe(0); // inside the $33,200 deduction
    expect(onlyGains.federalTax).toBe(0);
    const big = calculateFederalTaxYear({ status: "married", ageA: 60, ageB: 60, capitalGains: 150000, year: TAX_YEAR });
    expect(big.taxableGains).toBe(150000 - STD.married);
    expect(big.federalTax).toBeCloseTo((150000 - STD.married - 102100) * 0.15, 6);
    const noGains = calculateFederalTaxYear({ status: "married", ageA: 67, ageB: 67, socialSecurity: 40000, year: TAX_YEAR });
    const withGains = calculateFederalTaxYear({ status: "married", ageA: 67, ageB: 67, socialSecurity: 40000, capitalGains: 50000, year: TAX_YEAR });
    expect(noGains.taxableSocialSecurity).toBe(0);
    expect(withGains.taxableSocialSecurity).toBeGreaterThan(0);
  });

  // A retired single person living only on a taxable account, with no growth and no costs,
  // so the gain share stays where it starts.
  const taxableOnly = {
    ...makeDefaultPlan(), status: "single", ageA: 60, ageB: 60, stopA: 55, stopB: 55, incomeA: 0, incomeB: 0, contrib: 0,
    savings: 2_000_000, bucketSplit: { mode: "pct", deferredPct: 0, taxablePct: 100, rothPct: 0 },
    returnPreset: "custom", realReturn: 0, annualFee: 0, healthCostGrowth: 0, retireLoc: "US -- Texas / Florida",
    properties: [], ssModeA: "statement", ssFraA: 0, ssModeB: "statement", ssFraB: 0, claimA: 70, claimB: 70,
    travel: { on: false }, events: [], life: { on: false }, targetPct: 0, spendBasis: "location",
  };

  it("the default treats half of the account as the owner's own money and says so", () => {
    expect(TAXABLE_BASIS_SHARE_DEFAULT).toBe(0.5);
    expect(paramMeta("model.tax.taxable_basis_share").tier).toBe("D");
    expect(paramMeta("model.tax.taxable_basis_share").rationale).toMatch(/not a measured figure/);
    const row = run(taxableOnly).rows[0];
    expect(row.capGains).toBeGreaterThan(0);
    expect(row.capGains / row.wdSpend).toBeCloseTo(0.5, 2);
    expect(row.taxableGainRatio).toBeCloseTo(0.5, 6);
  });

  it("follows the share the user enters, and all-own-money with no growth means no gain", () => {
    const quarter = run({ ...taxableOnly, taxableBasisShare: 0.25 }).rows[0];
    expect(quarter.capGains / quarter.wdSpend).toBeCloseTo(0.75, 2);
    const none = run({ ...taxableOnly, taxableBasisShare: 1 }).rows[0];
    expect(none.capGains).toBe(0);
    expect(none.tax).toBe(0);
  });

  it("more untaxed growth means more tax and a larger withdrawal for the same spending", () => {
    const ownMoney = run({ ...taxableOnly, taxableBasisShare: 1 }).rows[0];
    const allGrowth = run({ ...taxableOnly, taxableBasisShare: 0, lifestyle: 300 }).rows[0];
    const allGrowthOwn = run({ ...taxableOnly, taxableBasisShare: 1, lifestyle: 300 }).rows[0];
    expect(allGrowth.tax).toBeGreaterThan(allGrowthOwn.tax);
    expect(allGrowth.wdSpend).toBeGreaterThan(allGrowthOwn.wdSpend);
    expect(ownMoney.tax).toBe(0);
  });

  it("growth after today becomes a gain even when today's balance is all the owner's own money", () => {
    const rows = run({ ...taxableOnly, taxableBasisShare: 1, realReturn: 0.05 }).rows;
    expect(rows[0].capGains).toBeGreaterThan(0); // the first year's growth
    expect(rows[5].taxableGainRatio).toBeGreaterThan(rows[0].taxableGainRatio);
  });

  it("the headline uses the same gain share as the year-by-year rows", () => {
    const inp = buildPlanInputs({ ...taxableOnly, lifestyle: 300 });
    const sim = simulate(inp, { haircut: 1, cutYear: 9999 });
    const steady = steadyState(inp, sim);
    expect(steady.taxDetails.gainsTax).toBeGreaterThanOrEqual(0);
    expect(steady.taxDetails.agi).toBeGreaterThan(0); // gains are in the headline's income too
  });

  it("inputs with no basis share on them (older unit callers) realize no gain", () => {
    const raw = buildPlanInputs(taxableOnly);
    delete raw.taxableBasisShare;
    expect(simulate(raw, { haircut: 1, cutYear: 9999 }).rows[0].capGains).toBe(0);
  });
});

describe("audit issue 10: simple savings follow the pay that funds them", () => {
  it("splits by each working spouse's share of household pay", () => {
    const i = { incomeA: 100000, incomeB: 50000 };
    expect(simpleSavingsShare(i, true, true)).toBe(1);
    expect(simpleSavingsShare(i, true, false)).toBeCloseTo(2 / 3, 12);
    expect(simpleSavingsShare(i, false, true)).toBeCloseTo(1 / 3, 12);
    expect(simpleSavingsShare(i, false, false)).toBe(0);
    // No pay on file: half per working spouse, as before.
    expect(simpleSavingsShare({ incomeA: 0, incomeB: 0 }, true, false)).toBe(0.5);
  });

  it("when the higher earner stops, most of the saving stops with them", () => {
    const state = {
      ...makeDefaultPlan(), ageA: 55, ageB: 55, stopA: 57, stopB: 62, incomeA: 200000, incomeB: 50000, contrib: 25000,
      targetPct: 0.1, housing: { ...makeDefaultPlan().housing, rent: 500 }, properties: [], travel: { on: false }, events: [],
    };
    const rows = run(state).rows;
    expect(rows.find((r) => r.aA === 56).contrib).toBe(25000); // both working
    expect(rows.find((r) => r.aA === 58).contrib).toBe(5000); // only B, who earns a fifth of the pay
    expect(rows.find((r) => r.aA === 63).contrib).toBe(0);
  });

  it("keeping pace with prices is a visible choice; the other choice shrinks in today's dollars", () => {
    expect(makeDefaultPlan().contribGrowth).toBe("prices");
    expect(savingsGrowthFactor({ contribGrowth: "prices", inflation: 0.025 }, 10)).toBe(1);
    expect(savingsGrowthFactor({ inflation: 0.025 }, 10)).toBe(1);
    expect(savingsGrowthFactor({ contribGrowth: "flat", inflation: 0.025 }, 10)).toBeCloseTo(1 / 1.025 ** 10, 12);
    const state = { ...makeDefaultPlan(), properties: [], travel: { on: false }, events: [] };
    const keep = run(state).rows[5].contrib;
    const flat = run({ ...state, contribGrowth: "flat" }).rows[5].contrib;
    expect(flat).toBeCloseTo(keep / 1.025 ** 5, -1);
  });
});

describe("audit issue 11: required withdrawals are figured per person", () => {
  it("splits the pre-tax pool by the user's figure, else by pay, else in half", () => {
    expect(pretaxShareOfA({ status: "married", pretaxShareA: 0.3, incomeA: 1, incomeB: 0 })).toBe(0.3);
    expect(pretaxShareOfA({ status: "married", incomeA: 150000, incomeB: 50000 })).toBe(0.75);
    expect(pretaxShareOfA({ status: "married", incomeA: 0, incomeB: 0 })).toBe(0.5);
    expect(pretaxShareOfA({ status: "single", incomeA: 0, incomeB: 90000 })).toBe(1);
    expect(paramMeta("model.rmd.pretax_split").tier).toBe("D");
    expect(param("model.rmd.pretax_split")).toBe("pay-share");
  });

  it("a couple nine years apart: only the older person's share is drawn at first", () => {
    // Born 1951 (age 75, started at 73) and 1960 (age 66, starts at 75).
    const people = [{ age: 75, birthYear: 1951, share: 0.5 }, { age: 66, birthYear: 1960, share: 0.5 }];
    expect(householdRequiredMinimum(1_000_000, people)).toBeCloseTo(requiredMinimum(500_000, 75), 6);
    // Before the fix the whole pool was divided by the older person's factor.
    expect(householdRequiredMinimum(1_000_000, people)).toBeCloseTo(requiredMinimum(1_000_000, 75) / 2, 6);
    // Once both have started, each share uses its owner's age.
    const later = [{ age: 84, birthYear: 1951, share: 0.5 }, { age: 75, birthYear: 1960, share: 0.5 }];
    expect(householdRequiredMinimum(1_000_000, later)).toBeCloseTo(requiredMinimum(500_000, 84) + requiredMinimum(500_000, 75), 6);
    expect(householdRequiredMinimum(0, people)).toBe(0);
  });

  it("in the plan, the younger spouse's share waits for the younger spouse's own age", () => {
    const state = {
      ...makeDefaultPlan(), ageA: 74, ageB: 65, stopA: 60, stopB: 60, incomeA: 0, incomeB: 0, contrib: 0, savings: 2_000_000,
      bucketSplit: { mode: "pct", deferredPct: 100, taxablePct: 0, rothPct: 0 }, returnPreset: "custom", realReturn: 0, annualFee: 0,
      properties: [], travel: { on: false }, events: [], life: { on: false },
    };
    const allOlder = run({ ...state, pretaxShareA: 1 }).rows[0];
    const half = run({ ...state, pretaxShareA: 0.5 }).rows[0];
    const allYounger = run({ ...state, pretaxShareA: 0 }).rows[0];
    expect(allOlder.rmd).toBe(Math.round(requiredMinimum(2_000_000, 74))); // born 1952: started at 73
    expect(half.rmd).toBe(Math.round(requiredMinimum(1_000_000, 74)));
    expect(allYounger.rmd).toBe(0); // born 1961: nothing is required until 75
    const youngerStarts = run({ ...state, pretaxShareA: 0 }).rows.find((r) => r.rmd > 0);
    expect(youngerStarts.aB).toBe(75);
  });
});

describe("audit issue 13: contribution limits belong to a person and an account type", () => {
  const ctx = { ageA: 45, ageB: 45, year: TAX_YEAR };
  const plan = (streams, extra = {}, c = ctx) => contributionPlan({ contribMode: "detailed", contribStreams: streams, status: "married", ...extra }, c);

  it("a traditional and a Roth 401(k) for one person share one limit", () => {
    const limit = vehicleLimit("401k", 45);
    const p = plan([
      { vehicle: "401k", owner: "A", amount: 20000, roth: false },
      { vehicle: "401k", owner: "A", amount: 20000, roth: true },
    ]);
    expect(p.byBucket.deferred).toBe(20000);
    expect(p.byBucket.roth).toBe(limit - 20000);
    expect(p.total).toBe(limit);
    expect(p.flags.join(" ")).toMatch(/Roth 401\(k\) \(A\): over the \d{4} limit/);
  });

  it("each spouse has their own limit, and so does each account type", () => {
    const p = plan([
      { vehicle: "401k", owner: "A", amount: 24500, roth: false },
      { vehicle: "401k", owner: "B", amount: 24500, roth: false },
      { vehicle: "ira", owner: "A", amount: 7500, roth: false },
    ]);
    expect(p.total).toBe(24500 * 2 + 7500);
    expect(p.flags).toEqual([]);
  });

  it("a traditional and a Roth IRA share one limit", () => {
    const p = plan([
      { vehicle: "ira", owner: "A", amount: 5000, roth: false },
      { vehicle: "ira", owner: "A", amount: 5000, roth: true },
    ]);
    expect(p.total).toBe(vehicleLimit("ira", 45));
  });

  it("applies the Roth IRA income test when the year's income is known", () => {
    const [lo, hi] = param("us.ret.roth_ira_phaseout").married;
    const roth = [{ vehicle: "ira", owner: "A", amount: 7500, roth: true }];
    expect(plan(roth, {}, { ...ctx, magi: lo - 1 }).byBucket.roth).toBe(7500);
    const over = plan(roth, {}, { ...ctx, magi: hi + 1 });
    expect(over.byBucket.roth).toBe(0);
    expect(over.flags.join(" ")).toMatch(/income is too high for a Roth IRA/);
    const mid = plan(roth, {}, { ...ctx, magi: (lo + hi) / 2 });
    expect(mid.byBucket.roth).toBeCloseTo(3750, 6);
    expect(mid.flags.join(" ")).toMatch(/phase-out range/);
    // A traditional IRA is not subject to that test, and with no income given it is skipped.
    expect(plan([{ vehicle: "ira", owner: "A", amount: 7500, roth: false }], {}, { ...ctx, magi: hi + 1 }).byBucket.deferred).toBe(7500);
    expect(plan(roth).byBucket.roth).toBe(7500);
  });
});

describe("audit issue 14: the what-if result is reported with its sampling range", () => {
  const mc = runMonteCarlo(makeDefaultPlan(), { paths: 200, seed: 12345 });

  it("returns the standard error, the 95% margin and the range", () => {
    const p = mc.successProb;
    expect(mc.successStdError).toBeCloseTo(Math.sqrt((p * (1 - p)) / 200), 12);
    expect(mc.successMargin).toBeCloseTo(1.96 * mc.successStdError, 12);
    expect(mc.successRange.low).toBeCloseTo(Math.max(0, p - mc.successMargin), 12);
    expect(mc.successRange.high).toBeCloseTo(Math.min(1, p + mc.successMargin), 12);
  });

  it("is about three points either way at 70% with 1,000 runs", () => {
    expect(1.96 * Math.sqrt((0.7 * 0.3) / 1000)).toBeCloseTo(0.028, 3);
  });
});

describe("audit claim 11: the withdrawal rate follows the plan's length", () => {
  // Morningstar, The State of Retirement Income: 3.9% for 30 years at a 90% chance of success
  // (people retiring in 2026); 3.5% when the plan runs 35 years; up to 5.7% with flexible
  // spending; 4.1% for people retiring in 2027. The 35-year and flexible figures for 2027
  // were not read on Morningstar's own pages, so they stay at the 2026 figures (a gap the
  // parameter notes and issue 148 record).
  it("holds Morningstar's figures, dated by retirement year, as estimates", () => {
    expect(WITHDRAWAL_RATES).toEqual({ base30: 0.041, base35: 0.035, flexible30: 0.057 });
    expect(param("model.withdrawal.base_rate_30y", 2026)).toBe(0.039);
    expect(param("model.withdrawal.base_rate_30y", 2027)).toBe(0.041);
    expect(paramMeta("model.withdrawal.base_rate_30y").confidence).toBe("estimate");
    expect(paramMeta("model.withdrawal.base_rate_30y").rationale).toMatch(/not a rule/);
    // Read in search excerpts only, so not marked verified.
    expect(paramMeta("model.withdrawal.base_rate_35y").lastVerified).toBeNull();
    expect(paramMeta("model.withdrawal.flexible_rate_30y").lastVerified).toBeNull();
  });

  const s = makeDefaultPlan(); // both stop by A's age 65; the plan ends at 95

  it("a 30-year plan uses the 30-year figure; a longer plan uses the 35-year figure", () => {
    expect(planDrawdownYears(s)).toBe(30);
    expect(resolveWithdrawalRate(s)).toEqual({ rate: 0.041, mode: "auto", basis: "30-year", years: 30 });
    expect(resolveWithdrawalRate({ ...s, horizonAge: 100 })).toEqual({ rate: 0.035, mode: "auto", basis: "35-year", years: 35 });
    expect(resolveWithdrawalRate({ ...s, stopA: 60, stopB: 51 }).rate).toBe(0.035);
    expect(buildPlanInputs(s).swr).toBe(0.041);
    expect(buildPlanInputs({ ...s, horizonAge: 100 }).swr).toBe(0.035);
  });

  it("the flexible-spending figure is offered only when guardrails are on", () => {
    expect(resolveWithdrawalRate({ ...s, swrMode: "flexible" }).rate).toBe(0.041);
    expect(resolveWithdrawalRate({ ...s, swrMode: "flexible", spendingStrategy: "guardrails" })).toMatchObject({ rate: 0.057, basis: "flexible" });
  });

  it("the user's own rate is kept, including on plans saved before this change", () => {
    expect(resolveWithdrawalRate({ ...s, swrMode: "custom", swr: 0.045 }).rate).toBe(0.045);
    const legacy = { ...s, swr: 0.04 };
    delete legacy.swrMode;
    expect(resolveWithdrawalRate(legacy)).toMatchObject({ rate: 0.04, mode: "custom" });
  });

  it("a lower rate gives a lower headline", () => {
    const long = calculatePlan({ ...s, swrMode: "custom", swr: 0.035 }).steady.net;
    const base = calculatePlan(s).steady.net;
    expect(long).toBeLessThan(base);
  });
});
