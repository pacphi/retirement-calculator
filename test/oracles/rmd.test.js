// Referee: the Uniform Lifetime Table as printed in the federal regulation
// (26 CFR 1.401(a)(9)-9), transcribed in rmd/published.json. See the README there.
import { describe, expect, it } from "vitest";
import { requiredMinimum, uniformLifetimeFactor } from "../../src/finance/rmd.js";
import { UNIFORM_LIFETIME } from "../../src/retirementData.js";
import doc from "./rmd/published.json" with { type: "json" };

const published = doc.divisorByAge;

describe("required withdrawals: the Uniform Lifetime Table", () => {
  it("every row in the registry equals the regulation's row", () => {
    const ages = Object.keys(UNIFORM_LIFETIME);
    expect(ages.length).toBeGreaterThanOrEqual(29);
    for (const a of ages) expect(UNIFORM_LIFETIME[a], `age ${a}`).toBe(published[a]);
  });

  it("the registry covers every published age from 72 to 100", () => {
    for (let a = 72; a <= 100; a++) expect(uniformLifetimeFactor(a), `age ${a}`).toBe(published[a]);
  });

  it("the published worked example", () => {
    const ex = doc.example;
    expect(requiredMinimum(ex.balance, ex.age)).toBeCloseTo(ex.requiredWithdrawal, 2);
  });

  // The regulation's table runs to age 120. The registry stops at 100 and the app reuses the
  // age-100 divisor above that, which understates the required withdrawal for ages 101 and up.
  // Recorded as a known simplification in data/formulas/us.rmd.yaml.
  it("documents the simplification above age 100", () => {
    expect(UNIFORM_LIFETIME[101]).toBeUndefined();
    expect(uniformLifetimeFactor(105)).toBe(published[100]);
    expect(published[105]).toBeLessThan(published[100]);
  });
});
