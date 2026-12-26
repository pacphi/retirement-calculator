// Referee: the IRS's illustrated worksheet for a reduced Roth IRA contribution limit
// (Publication 590-A for 2025, Worksheet 2-2), transcribed in contributions/published.json.
// See the README there. The year's phase-out range is read from the same publication and
// passed in, so this test does not depend on which year the registry is set to.
import { describe, expect, it } from "vitest";
import { rothIraAllowed } from "../../src/finance/contributions.js";
import doc from "./contributions/published.json" with { type: "json" };

const w = doc.worksheet;
const band = [doc.phaseOutSingle.from, doc.phaseOutSingle.to];

describe("Roth IRA income phase-out: IRS Publication 590-A, Worksheet 2-2 illustrated", () => {
  it("the worksheet's own lines agree with each other (a check of the transcription)", () => {
    expect(w.line1_modifiedAgi - w.line2_threshold).toBe(w.line3_excess);
    expect(band[1] - band[0]).toBe(w.line4_range);
    expect(Math.round((w.line3_excess / w.line4_range) * 1000) / 1000).toBe(w.line5_ratio);
    expect(Math.round(w.line6_limitBeforeReduction * w.line5_ratio)).toBe(w.line7_reduction);
    expect(w.line6_limitBeforeReduction - w.line7_reduction).toBe(w.line8_beforeRounding);
    expect(Math.ceil(w.line8_beforeRounding / 10) * 10).toBe(w.line8_roundedUpToNext10);
  });

  it("the app's allowed amount is within the worksheet's $10 rounding step of the IRS answer", () => {
    const { allowed, phaseFrac } = rothIraAllowed(w.line1_modifiedAgi, "single", band);
    expect(allowed).toBe(true);
    const appAmount = w.line6_limitBeforeReduction * phaseFrac;
    // The app does not round; the worksheet rounds the ratio to three places and the result
    // up to the next $10. So the app may be up to $10 under the IRS figure, never over it here.
    expect(appAmount).toBeLessThanOrEqual(w.line11_reducedLimit);
    expect(w.line11_reducedLimit - appAmount).toBeLessThan(10);
    expect(Math.abs(appAmount - w.line8_beforeRounding)).toBeLessThan(3);
  });

  it("at or under the start of the range the whole limit is allowed; at the end, none", () => {
    expect(rothIraAllowed(doc.phaseOutSingle.from, "single", band)).toEqual({ allowed: true, phaseFrac: 1 });
    expect(rothIraAllowed(doc.phaseOutSingle.to, "single", band)).toEqual({ allowed: false, phaseFrac: 0 });
  });
});
