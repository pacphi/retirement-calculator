// Referee: PolicyEngine US (open-source tax model). The answers in
// federal-tax/vectors.json were produced by tools/oracles/policyengine_federal.py and are
// never edited by hand. This file compares the app's federal tax code with them.
import { describe, expect, it } from "vitest";
import { calculateFederalTaxYear } from "../../src/finance/tax.js";
import { FED, PROV, SENIOR_ADDON_MARRIED_PER_PERSON, SENIOR_ADDON_SINGLE, SENIOR_BONUS, SENIOR_BONUS_PHASEOUT, SENIOR_BONUS_PHASEOUT_RATE, STD } from "../../src/retirementData.js";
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

  // KNOWN FAILURE on this branch. Passes once audit issue 1 is merged (each eligible
  // spouse's $6,000 reduced separately): then change `it.fails` to `it`.
  it.fails(`senior deduction for couples who are both 65 or older, $150,000 to $350,000 of income (${issue1.length} households; passes once audit issue 1 is merged)`, () => {
    for (const c of issue1) {
      const r = appAnswer(c);
      const want = c.expected.standardDeduction + c.expected.seniorDeduction;
      expect(Math.abs(r.deduction - want), `${c.id}: app ${r.deduction}, referee ${want}`).toBeLessThanOrEqual(TOLERANCE);
      expect(Math.abs(r.federalTax - c.expected.incomeTaxBeforeCredits), c.id).toBeLessThanOrEqual(TOLERANCE);
    }
  });
});

// A second-source check on the DATA: the referee's own 2026 parameters, read from its
// parameter files by the generator, against the values in this project's registry.
describe("registry values agree with the referee's 2026 parameters", () => {
  const p = doc.policyengineParameters2026;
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
