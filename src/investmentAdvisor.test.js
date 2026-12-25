import { describe, it, expect } from "vitest";
import { derivePhase, recommendFunds, accountNote, allocateAccounts, hasAccreditedOnlyFunds } from "./investmentAdvisor.js";
import { INVESTMENT_FUNDS } from "./investmentData.js";

describe("derivePhase", () => {
  it("returns accumulation when both spouses are still working", () => {
    expect(derivePhase({ ageA: 50, stopA: 65, ageB: 48, stopB: 62 })).toBe("accumulation");
  });

  it("returns decumulation when both spouses are retired", () => {
    expect(derivePhase({ ageA: 70, stopA: 65, ageB: 68, stopB: 62 })).toBe("decumulation");
  });

  it("returns both when one spouse is retired and the other is not", () => {
    expect(derivePhase({ ageA: 66, stopA: 65, ageB: 55, stopB: 62 })).toBe("both");
  });

  it("treats a spouse at exactly their stop age as retired", () => {
    expect(derivePhase({ ageA: 65, stopA: 65, ageB: 62, stopB: 62 })).toBe("decumulation");
  });
});

describe("recommendFunds", () => {
  it("returns target percentages that sum to 100 for every risk tier × phase combination", () => {
    for (const riskTolerance of ["conservative", "moderate", "aggressive"]) {
      for (const phase of ["accumulation", "decumulation"]) {
        const rec = recommendFunds({ riskTolerance, phase, accreditedInvestor: false });
        const total = rec.reduce((a, r) => a + r.targetPct, 0);
        expect(total).toBeCloseTo(100, 5);
      }
    }
  });

  // The curated list has no accredited-only fund today (the audit removed the one it had),
  // so the gate is tested with a made-up fund passed in.
  const privateFund = {
    id: "test-private", ticker: "TEST", assetClass: "equity", riskTiers: ["aggressive"], phases: ["accumulation"], accreditedOnly: true,
  };
  const withPrivate = [...INVESTMENT_FUNDS, privateFund];

  it("excludes accredited-only funds when accreditedInvestor is false", () => {
    const rec = recommendFunds({ riskTolerance: "aggressive", phase: "accumulation", accreditedInvestor: false, funds: withPrivate });
    expect(rec.some((r) => r.fund.id === "test-private")).toBe(false);
  });

  it("includes accredited-only funds when accreditedInvestor is true", () => {
    const rec = recommendFunds({ riskTolerance: "aggressive", phase: "accumulation", accreditedInvestor: true, funds: withPrivate });
    expect(rec.some((r) => r.fund.id === "test-private")).toBe(true);
  });

  it("knows whether a risk tier has any accredited-only fund", () => {
    expect(hasAccreditedOnlyFunds("aggressive", withPrivate)).toBe(true);
    expect(hasAccreditedOnlyFunds("moderate", withPrivate)).toBe(false);
    expect(hasAccreditedOnlyFunds("aggressive")).toBe(false);
  });

  it("shows funds that track the same index as one row with alternatives, never as separate holdings", () => {
    const rec = recommendFunds({ riskTolerance: "moderate", phase: "accumulation", accreditedInvestor: false });
    const sp500 = rec.filter((r) => r.fund.indexGroup === "sp500");
    expect(sp500).toHaveLength(1);
    expect(sp500[0].fund.id).toBe("voo");
    expect(sp500[0].alternatives.map((f) => f.id)).toEqual(["fxaix", "swppx"]);
    const shown = rec.map((r) => r.fund.id);
    expect(shown).not.toContain("fxaix");
    expect(shown).not.toContain("swppx");
  });

  it("splits an asset class by coreWeight: the S&P 500 keeps 3 parts to the growth fund's 1", () => {
    // Moderate, still working: 75% stocks. S&P 500 gets 3/4 of that, the growth fund 1/4.
    const rec = recommendFunds({ riskTolerance: "moderate", phase: "accumulation", accreditedInvestor: false });
    expect(rec.find((r) => r.fund.id === "voo").targetPct).toBeCloseTo(56.25, 5);
    expect(rec.find((r) => r.fund.id === "vug").targetPct).toBeCloseTo(18.75, 5);
    expect(rec.find((r) => r.fund.id === "bnd").targetPct).toBeCloseTo(25, 5);
  });

  it("puts the whole bond share in a bond fund (no single company's stock in the bond group)", () => {
    for (const phase of ["accumulation", "decumulation"]) {
      const rec = recommendFunds({ riskTolerance: "aggressive", phase, accreditedInvestor: true });
      const bonds = rec.filter((r) => r.fund.assetClass === "bond");
      expect(bonds.map((r) => r.fund.id)).toEqual(["bnd"]);
      expect(rec.some((r) => r.fund.id === "arcc" || r.fund.id === "bxpe")).toBe(false);
    }
  });

  it("never recommends a growth/tech-only fund for the conservative tier", () => {
    const rec = recommendFunds({ riskTolerance: "conservative", phase: "accumulation", accreditedInvestor: true });
    expect(rec.some((r) => r.fund.id === "qqq")).toBe(false);
  });

  it("does not throw for any valid riskTolerance×phase combination in the current dataset", () => {
    const riskTiers = ["conservative", "moderate", "aggressive"];
    const phases = ["accumulation", "decumulation"];
    for (const riskTolerance of riskTiers) {
      for (const phase of phases) {
        // Should not throw for both accredited and non-accredited scenarios
        expect(() => recommendFunds({ riskTolerance, phase, accreditedInvestor: false })).not.toThrow();
        expect(() => recommendFunds({ riskTolerance, phase, accreditedInvestor: true })).not.toThrow();
      }
    }
  });
});

describe("accountNote", () => {
  const bondHeavyRec = [
    { fund: { assetClass: "bond" }, targetPct: 40 },
    { fund: { assetClass: "equity" }, targetPct: 60 },
  ];
  const equityOnlyRec = [{ fund: { assetClass: "equity" }, targetPct: 100 }];

  it("flags taxable accounts holding bond funds", () => {
    const note = accountNote({ type: "taxable" }, bondHeavyRec);
    expect(note).toMatch(/tax-advantaged/i);
  });

  it("returns null for tax-advantaged accounts", () => {
    expect(accountNote({ type: "401k" }, bondHeavyRec)).toBeNull();
  });

  it("returns null for taxable accounts with no bond funds in the recommendation", () => {
    expect(accountNote({ type: "taxable" }, equityOnlyRec)).toBeNull();
  });
});

describe("allocateAccounts", () => {
  const rec = [
    { fund: { id: "voo" }, targetPct: 60 },
    { fund: { id: "bnd" }, targetPct: 40 },
  ];

  it("splits each account's balance across the recommendation, summing back to the balance", () => {
    const [result] = allocateAccounts([{ id: "a1", name: "401k", type: "401k", balance: 10000 }], rec);
    const total = result.lines.reduce((a, l) => a + l.amount, 0);
    expect(total).toBeCloseTo(10000, 5);
    expect(result.lines.find((l) => l.fund.id === "voo").amount).toBeCloseTo(6000, 5);
    expect(result.lines.find((l) => l.fund.id === "bnd").amount).toBeCloseTo(4000, 5);
  });

  it("excludes accounts with a zero or negative balance", () => {
    const result = allocateAccounts(
      [{ id: "a1", name: "Empty", type: "taxable", balance: 0 }, { id: "a2", name: "Negative", type: "taxable", balance: -500 }],
      rec
    );
    expect(result).toHaveLength(0);
  });

  it("returns an empty array when there are no accounts", () => {
    expect(allocateAccounts([], rec)).toHaveLength(0);
    expect(allocateAccounts(undefined, rec)).toHaveLength(0);
  });
});
