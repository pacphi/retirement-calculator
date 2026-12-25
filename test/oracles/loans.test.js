// Referee: the CFPB's completed sample Loan Estimate, form H-24(B), transcribed in
// loans/published.json. See the README there.
import { describe, expect, it } from "vitest";
import { monthlyPI, remainingBalance } from "../../src/finance/housing.js";
import doc from "./loans/published.json" with { type: "json" };

const ex = doc.example;

describe("loan payment: the CFPB sample Loan Estimate", () => {
  it("monthly principal and interest equals the form's figure to the cent", () => {
    expect(Math.round(monthlyPI(ex.loanAmount, ex.ratePct, ex.termYears) * 100) / 100).toBe(ex.monthlyPrincipalAndInterest);
  });

  it("principal paid off after five years equals the form's figure to the dollar", () => {
    const loan = { principal: ex.loanAmount, ratePct: ex.ratePct, termYears: ex.termYears, startYear: 2020 };
    const paidOff = ex.loanAmount - remainingBalance(loan, 2025);
    expect(Math.round(paidOff)).toBe(ex.in5Years.principalPaidOff);
  });
});
