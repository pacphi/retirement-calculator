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
    // December 2026 audit re-baseline, part 2 (data version 2026.3). Causes, applied in order
    // (net / FV / targetNeed):
    //  3. Issue 7: growth in the taxable account is now a capital gain when withdrawn (even
    //     with all of today's balance counted as the owner's own money, later growth is a
    //     gain). 89381 → 89368 / 898374 → 897922. The default 50% basis share adds nothing
    //     more here: the account is small and the gains fall in the 0% band.
    //  4. Claim 10: the Balanced preset is 60% stocks at 6.6% and 40% bonds at 1.6% above
    //     inflation = 4.6%, down from a round 5%. 89368 → 86401 / 897922 → 796028.
    //  5. Issue 5: 0.4% a year of investment costs comes off the return.
    //     86401 → 83561 / 796028 → 701253.
    //  6. Issue 4: health costs rise 2.8% a year faster than prices.
    //     83561 → 82548 / 701253 → 668150; targetNeed 75294 → 78314.
    //  7. Issue 11: required withdrawals per person. Net and FV at age 74 are unchanged (they
    //     are read before either person's withdrawals start); the ending balance is higher.
    //  8. Claim 11: the withdrawal rate follows the plan's length. This plan draws for 30
    //     years, so 3.9% (was a fixed 4%). 82548 → 82037; FV unchanged.
    // Issues 10 and 13 do not touch this plan (one earner; simple savings mode).
    // Base year 2027 (data version 2027.1). Causes, applied in order (net / FV):
    //  9. The base year itself: no change. This household's dates are counted from the base
    //     year (see defaultPlan.js), so its people are the same ages at every event.
    // 10. 2027 federal tax lines (Rev. Proc. 2026-35: wider brackets, standard deduction
    //     $33,200 for a couple). Tax at age 74 falls from $3,017 to $2,924.
    //     82037 → 82201 / 668150 → 669949.
    // 11. Morningstar's 30-year withdrawal rate for people retiring in 2027 is 4.1% (3.9%
    //     for 2026). 82201 → 83226; FV unchanged.
    // The 2027 Social Security formula lines, contribution limits, Part B premium and DRS
    // factors do not touch this plan (statement benefits, simple savings, no pension).
    // targetNeed and startAgeA are unchanged.
    expect(Math.round(steady.net)).toBe(83226);
    expect(Math.round(steady.targetNeed)).toBe(78314);
    expect(Math.round(steady.FV)).toBe(669949);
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
