// Referee: PolicyEngine US (open-source tax model). The answers in
// federal-tax/vectors.json were produced by tools/oracles/policyengine_federal.py and are
// never edited by hand. This file compares the app's federal tax code with them.
import { describe, expect, it } from "vitest";
import { calculateFederalTaxYear } from "../../src/finance/tax.js";
import { FED, PROV, SENIOR_ADDON_MARRIED_PER_PERSON, SENIOR_ADDON_SINGLE, SENIOR_BONUS, SENIOR_BONUS_PHASEOUT, SENIOR_BONUS_PHASEOUT_RATE, STD, TAX_YEAR } from "../../src/retirementData.js";
import doc from "./federal-tax/vectors.json" with { type: "json" };

const TOLERANCE = 1; // dollars. Neither side rounds; this only absorbs floating-point noise.

const appAnswer = (c) =>
  calculateFederalTaxYear({
    status: c.status,
    ageA: c.ages[0],
    ageB: c.ages[1] ?? c.ages[0],
    wages: c.wages,
    pension: c.pension,
    grossWithdrawal: c.iraWithdrawal, // an IRA withdrawal is fully taxable ...
    tradFrac: 1, //                      ... so all of the withdrawal is ordinary income
    socialSecurity: c.socialSecurity,
    year: doc.taxYear,
  });

// Audit issue 1: for a couple who are BOTH 65 or older, the app phases the temporary
// $6,000 senior deduction out once on the combined $12,000, where the law reduces each
// spouse's $6,000 separately. The two only differ between $150,000 and $350,000 of income.
const hitsAuditIssue1 = (c) =>
  c.status === "married" && c.ages.every((a) => a >= 65) && c.expected.agi > 150000 && c.expected.agi < 350000;

const clean = doc.cases.filter((c) => !hitsAuditIssue1(c));
const issue1 = doc.cases.filter(hitsAuditIssue1);

describe(`federal income tax vs ${doc.referee} ${doc.packageVersion} (tax year ${doc.taxYear})`, () => {
  it("has a full, described set of vectors", () => {
    expect(doc.cases.length).toBeGreaterThanOrEqual(200);
    expect(doc.generator).toBe("tools/oracles/policyengine_federal.py");
    expect(clean.length + issue1.length).toBe(doc.cases.length);
    expect(issue1.length).toBeGreaterThan(0);
  });

  const checks = [
    ["adjusted gross income", (r) => r.agi, (e) => e.agi],
    ["taxable Social Security", (r) => r.taxableSocialSecurity, (e) => e.taxableSocialSecurity],
    ["standard deduction plus senior deduction", (r) => r.deduction, (e) => e.standardDeduction + e.seniorDeduction],
    ["taxable income", (r) => r.taxableIncome, (e) => e.taxableIncome],
    ["income tax before credits", (r) => r.federalTax, (e) => e.incomeTaxBeforeCredits],
  ];

  for (const [name, app, referee] of checks) {
    it(`${name} matches for all ${clean.length} households outside audit issue 1`, () => {
      for (const c of clean) {
        const got = app(appAnswer(c));
        const want = referee(c.expected);
        expect(Math.abs(got - want), `${c.id} ${c.status} ages ${c.ages}: app ${got}, referee ${want}`).toBeLessThanOrEqual(TOLERANCE);
      }
    });
  }

  it("income-only figures also match inside audit issue 1 (the bug is in the deduction, not the income)", () => {
    for (const c of issue1) {
      const r = appAnswer(c);
      expect(Math.abs(r.agi - c.expected.agi), c.id).toBeLessThanOrEqual(TOLERANCE);
      expect(Math.abs(r.taxableSocialSecurity - c.expected.taxableSocialSecurity), c.id).toBeLessThanOrEqual(TOLERANCE);
    }
  });

  // Audit issue 1: each eligible spouse's $6,000 is reduced separately. These households
  // failed before that fix and are kept as their own block.
  it(`senior deduction for couples who are both 65 or older, $150,000 to $350,000 of income (${issue1.length} households; passes once audit issue 1 is merged)`, () => {
    for (const c of issue1) {
      const r = appAnswer(c);
      const want = c.expected.standardDeduction + c.expected.seniorDeduction;
      expect(Math.abs(r.deduction - want), `${c.id}: app ${r.deduction}, referee ${want}`).toBeLessThanOrEqual(TOLERANCE);
      expect(Math.abs(r.federalTax - c.expected.incomeTaxBeforeCredits), c.id).toBeLessThanOrEqual(TOLERANCE);
    }
  });
});

// A second-source check on the DATA: the referee's own parameters for the tax year, read from its
// parameter files by the generator, against the values in this project's registry.
describe(`registry values agree with the referee's ${doc.taxYear} parameters`, () => {
  const p = doc.policyengineParameters;
  // The app taxes with the base year's lines, so the referee must have been asked for the
  // same year. When the base year rolls, re-run the two generators in tools/oracles/.
  it("the referee was asked for the base year", () => {
    expect(doc.taxYear).toBe(TAX_YEAR);
    expect(gainsDoc.taxYear).toBe(TAX_YEAR);
  });
  it("tax brackets", () => {
    expect(FED.single.map((b) => b[1])).toEqual(p.bracketRates);
    expect(FED.married.map((b) => b[1])).toEqual(p.bracketRates);
    expect(FED.single.slice(1).map((b) => b[0])).toEqual(p.bracketThresholdsSingle);
    expect(FED.married.slice(1).map((b) => b[0])).toEqual(p.bracketThresholdsJoint);
  });
  it("standard deduction and the age 65 add-on", () => {
    expect(STD.single).toBe(p.standardDeductionSingle);
    expect(STD.married).toBe(p.standardDeductionJoint);
    expect(SENIOR_ADDON_SINGLE).toBe(p.agedAddOnSingle);
    expect(SENIOR_ADDON_MARRIED_PER_PERSON).toBe(p.agedAddOnJoint);
  });
  it("temporary senior deduction", () => {
    expect(SENIOR_BONUS).toBe(p.seniorDeductionAmount);
    expect([SENIOR_BONUS_PHASEOUT.married, SENIOR_BONUS_PHASEOUT_RATE]).toEqual(p.seniorDeductionPhaseOutJoint[1]);
    expect([SENIOR_BONUS_PHASEOUT.single, SENIOR_BONUS_PHASEOUT_RATE]).toEqual(p.seniorDeductionPhaseOutOther[1]);
  });
  it("Social Security taxation lines", () => {
    expect(PROV.single).toEqual([p.socialSecurityBaseThresholdSingle, p.socialSecurityAdjustedBaseThresholdSingle]);
    expect(PROV.married).toEqual([p.socialSecurityBaseThresholdJoint, p.socialSecurityAdjustedBaseThresholdJoint]);
  });
});

// ---- Long-term capital gains (audit issue 7) -------------------------------------------------
// Answers from tools/oracles/policyengine_capital_gains.py. Every household is below the level
// where the 3.8% net investment income tax starts, because the app does not model that tax.
import gainsDoc from "./federal-tax/capital-gains-vectors.json" with { type: "json" };
import { CAPITAL_GAINS } from "../../src/retirementData.js";

const gainsAnswer = (c) =>
  calculateFederalTaxYear({
    status: c.status,
    ageA: c.ages[0],
    ageB: c.ages[1] ?? c.ages[0],
    pension: c.pension,
    grossWithdrawal: c.iraWithdrawal,
    tradFrac: 1,
    socialSecurity: c.socialSecurity,
    capitalGains: c.longTermCapitalGains,
    year: gainsDoc.taxYear,
  });

describe(`long-term capital gains vs ${gainsDoc.referee} ${gainsDoc.packageVersion} (tax year ${gainsDoc.taxYear})`, () => {
  it("has a described set of vectors, none with a tax the app does not model", () => {
    expect(gainsDoc.cases.length).toBeGreaterThanOrEqual(60);
    expect(gainsDoc.generator).toBe("tools/oracles/policyengine_capital_gains.py");
    for (const c of gainsDoc.cases) {
      expect(c.expected.netInvestmentIncomeTax, c.id).toBe(0);
      expect(c.expected.alternativeMinimumTax, c.id).toBe(0);
    }
  });

  it("the registry's capital gains lines and rates equal PolicyEngine's own parameters for the tax year", () => {
    const p = gainsDoc.policyengineParameters;
    expect(CAPITAL_GAINS.thresholds.single).toEqual([p.zeroRateMaxSingle, p.fifteenRateMaxSingle]);
    expect(CAPITAL_GAINS.thresholds.married).toEqual([p.zeroRateMaxJoint, p.fifteenRateMaxJoint]);
    expect(CAPITAL_GAINS.rates).toEqual(p.rates);
  });

  const gainsChecks = [
    ["adjusted gross income (gains included)", (r) => r.agi, (e) => e.agi],
    ["taxable Social Security (gains count toward the test)", (r) => r.taxableSocialSecurity, (e) => e.taxableSocialSecurity],
    ["taxable income, ordinary plus gains", (r) => r.taxableIncome + r.taxableGains, (e) => e.taxableIncome],
    ["tax on the gains", (r) => r.gainsTax, (e) => e.capitalGainsTax],
    ["income tax before credits", (r) => r.federalTax, (e) => e.incomeTaxBeforeCredits],
  ];
  for (const [name, app, referee] of gainsChecks) {
    it(`${name} matches for all ${gainsDoc.cases.length} households`, () => {
      for (const c of gainsDoc.cases) {
        const got = app(gainsAnswer(c));
        const want = referee(c.expected);
        expect(Math.abs(got - want), `${c.id} ${c.status} ages ${c.ages} gains ${c.longTermCapitalGains}: app ${got}, referee ${want}`).toBeLessThanOrEqual(TOLERANCE);
      }
    });
  }
});
