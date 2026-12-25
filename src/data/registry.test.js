import { describe, expect, it } from "vitest";
import {
  BASE_YEAR, DATA_VERSION, hasParam, isStale, listParamIds, param, paramEntry, paramMeta, realIndexFactor, staleParamIds,
} from "./registry.js";

describe("parameter registry", () => {
  it("exposes the data version and base year", () => {
    expect(DATA_VERSION).toMatch(/^\d{4}\.\d+$/);
    expect(Number.isInteger(BASE_YEAR)).toBe(true);
  });

  it("returns the value in effect for the base year by default", () => {
    expect(param("us.fed.std_deduction.single")).toBe(param("us.fed.std_deduction.single", BASE_YEAR));
    expect(param("us.ss.pia.factors")).toEqual([0.9, 0.32, 0.15]);
  });

  it("uses the last entry dated on or before the year asked for", () => {
    // The Social Security tax lines have had one value since 1994.
    const entry = paramEntry("us.fed.ss_benefit_tax.thresholds.married", 2040);
    expect(entry.effective).toBe("1994-01-01");
    expect(entry.value).toEqual([32000, 44000]);
  });

  it("falls back to the first entry for a year before any value", () => {
    expect(paramEntry("us.fed.std_deduction.single", 1900).effective).toBe(paramEntry("us.fed.std_deduction.single", BASE_YEAR).effective);
  });

  it("throws on an unknown id instead of returning a made-up value", () => {
    expect(() => param("no.such.parameter")).toThrow(/Unknown parameter/);
    expect(hasParam("no.such.parameter")).toBe(false);
  });

  it("gives provenance without the values", () => {
    const meta = paramMeta("us.fed.std_deduction.single");
    expect(meta.id).toBe("us.fed.std_deduction.single");
    expect(meta.tier).toBe("B");
    expect(meta.confidence).toBe("law");
    expect(meta.source.publisher).toBe("IRS");
    expect(meta.source.url).toMatch(/^https:\/\/www\.irs\.gov\//);
    expect(meta.values).toBeUndefined();
  });

  it("every law, official or plan-rule value names a source; every softer value says why", () => {
    for (const id of listParamIds()) {
      const m = paramMeta(id);
      if (["law", "official", "plan-rule"].includes(m.confidence)) expect(m.source, id).toBeTruthy();
      else expect(m.rationale, id).toBeTruthy();
    }
  });
});

describe("realIndexFactor: how a value moves in today's dollars", () => {
  const rates = { inflation: 0.025, realWageGrowth: 0.01 };
  it("keeps inflation-indexed values flat", () => {
    expect(realIndexFactor("cpi", 20, rates)).toBe(1);
    expect(realIndexFactor("n/a", 20, rates)).toBe(1);
    expect(realIndexFactor("statute", 20, rates)).toBe(1);
  });
  it("shrinks fixed-dollar values by inflation", () => {
    expect(realIndexFactor("none", 20, rates)).toBeCloseTo(1 / 1.025 ** 20, 12);
    expect(realIndexFactor("none", 0, rates)).toBe(1);
  });
  it("grows wage-indexed values by real wage growth", () => {
    expect(realIndexFactor("wage", 10, rates)).toBeCloseTo(1.01 ** 10, 12);
  });
  it("treats missing rates and negative years as no change", () => {
    expect(realIndexFactor("none", 10)).toBe(1);
    expect(realIndexFactor("none", -5, rates)).toBe(1);
  });
});

describe("staleness", () => {
  it("flags a parameter only after its review-by date", () => {
    const { reviewBy } = paramMeta("us.fed.std_deduction.single");
    expect(isStale("us.fed.std_deduction.single", reviewBy)).toBe(false);
    expect(isStale("us.fed.std_deduction.single", "9999-01-01")).toBe(true);
    expect(isStale("us.fed.std_deduction.single", "1999-01-01")).toBe(false);
  });
  it("can list stale ids by confidence", () => {
    expect(staleParamIds("1999-01-01")).toEqual([]);
    const law = staleParamIds("9999-01-01", { confidence: ["law"] });
    expect(law.length).toBeGreaterThan(0);
    for (const id of law) expect(paramMeta(id).confidence).toBe("law");
  });
});
