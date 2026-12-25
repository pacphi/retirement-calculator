import { describe, it, expect } from "vitest";
import { makeDefaultPlan } from "./defaultPlan.js";
import { calculatePlan } from "./calculatorCore.js";

describe("default plan — golden headline", () => {
  it("pins the default steady-state headline (Wave 3 D1 baseline)", () => {
    const { steady } = calculatePlan(makeDefaultPlan());
    // Wave 4 default re-baseline: targetPct 0.28→0.3318 (60% total replacement), tradFrac
    // 0.7→0.9, rent 1650→3800/mo, relocationYear 2046→2035, travel slow/end years pushed out.
    // Higher spending + earlier residence tax + more deferred lower net & FV; need rises.
    // net 148312 → 123799, targetNeed 66488 → 75294, FV 1401304 → 924585. startAgeA unchanged.
    // pension-location-data phase 2 re-baseline: pensionOn true→false (most US households have
    // no employer DB pension; see docs/research/pension-systems-data.md §1 and defaultPlan.js's
    // comment). Losing the DRS pension income lowers net and FV; targetNeed is unaffected (it's
    // driven by targetPct/income, not by guaranteed income sources). net 123799 → 89021,
    // FV 924585 → 888968. targetNeed and startAgeA unchanged.
    // December 2026 audit re-baseline (data version 2026.2), two causes:
    //  1. Issue 2: the Social Security tax lines are fixed dollars, so they now shrink with
    //     inflation each year. More of the benefit is taxed later in the plan.
    //     net 89021 → 87643, FV 888968 → 885027 (still at 81% payable from 2034).
    //  2. Claim 3: the 2026 Trustees report puts the combined funds at 83% payable from 2034,
    //     up from 81%. net 87643 → 89381, FV 885027 → 898374.
    // The senior-deduction fix (issue 1) does not touch this plan: nobody is 65 before the
    // deduction ends in 2028. targetNeed and startAgeA are unchanged.
    expect(Math.round(steady.net)).toBe(89381);
    expect(Math.round(steady.targetNeed)).toBe(75294);
    expect(Math.round(steady.FV)).toBe(898374);
    expect(steady.startAgeA).toBe(74);
  });
});

describe("default plan — investment recommendation fields", () => {
  it("defaults to moderate risk, no accreditation, and no accounts", () => {
    const plan = makeDefaultPlan();
    expect(plan.riskTolerance).toBe("moderate");
    expect(plan.accreditedInvestor).toBe(false);
    expect(plan.investmentAccounts).toEqual([]);
  });

  it("defaults the both-phases preview toggle to off", () => {
    expect(makeDefaultPlan().previewBothPhases).toBe(false);
  });

  it("gives each makeDefaultPlan() call its own investmentAccounts array", () => {
    const a = makeDefaultPlan();
    const b = makeDefaultPlan();
    a.investmentAccounts.push({ id: "x", name: "Test", type: "taxable", balance: 100 });
    expect(b.investmentAccounts).toEqual([]);
  });
});
