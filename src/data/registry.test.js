import { describe, expect, it } from "vitest";
import {
  BASE_YEAR, DATA_VERSION, TRUST_HELP, TRUST_WORDS, assumptionsList, hasParam, isSoft, isStale, listParamIds, param,
  paramEntry, paramIndexation, paramMeta, provenance, realIndexFactor, requiredAttributions, sourceMeta, sourcesFor, staleParamIds, staleSummary,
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
    // The first dated line on file is 2026; the base year has since moved on to a later line.
    expect(paramEntry("us.fed.std_deduction.single", 1900).effective).toBe("2026-01-01");
    expect(paramEntry("us.fed.std_deduction.single", BASE_YEAR).effective).toBe(`${BASE_YEAR}-01-01`);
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

  it("hands back the same frozen provenance object each time (the tax loop calls this often)", () => {
    const a = paramMeta("us.fed.std_deduction.single");
    expect(paramMeta("us.fed.std_deduction.single")).toBe(a);
    expect(Object.isFrozen(a)).toBe(true);
    expect(paramIndexation("us.fed.ss_benefit_tax.thresholds.married")).toBe("none");
    expect(paramIndexation("us.fed.std_deduction.single")).toBe("cpi");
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

describe("provenance helpers", () => {
  it("describes a legal number: trust words, source, dates", () => {
    const p = provenance("us.fed.std_deduction.single");
    expect(p.trust).toBe("Set by law");
    expect(p.soft).toBe(false);
    expect(p.source.publisher).toBe("IRS");
    expect(p.source.url).toMatch(/^https:\/\/www\.irs\.gov\//);
    expect(p.source.status).toBe("verified");
    expect(p.effective).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(p.value).toBe(param("us.fed.std_deduction.single"));
    expect(p.lastVerified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("describes a judgment call: marked soft, with its reason", () => {
    const p = provenance("model.returns.volatility");
    expect(p.trust).toBe("Our assumption");
    expect(p.soft).toBe(true);
    expect(p.rationale).toBeTruthy();
    expect(p.lastVerified).toBeNull();
    expect(isSoft("model.returns.volatility")).toBe(true);
    expect(isSoft("us.fed.std_deduction.single")).toBe(false);
  });

  it("has plain words for every confidence level in the data", () => {
    for (const id of listParamIds()) {
      const { confidence } = paramMeta(id);
      expect(TRUST_WORDS[confidence], confidence).toBeTruthy();
      expect(TRUST_HELP[confidence], confidence).toBeTruthy();
    }
  });

  it("returns a source record without prompts or key handling", () => {
    const s = sourceMeta("irs.inflation-adjustments");
    expect(s.publisher).toBe("IRS");
    expect(s.prompt).toBeUndefined();
    expect(s.auth).toBeUndefined();
    expect(sourceMeta("no.such.source")).toBeNull();
  });

  it("lists each source once, with the parameters it feeds, skipping unknown ids", () => {
    const list = sourcesFor(["us.fed.std_deduction.single", "us.fed.std_deduction.married", "us.ss.pia.bend_points", "no.such.id", "model.returns.volatility"]);
    expect(list.map((s) => s.id)).toEqual(["irs.inflation-adjustments", "ssa.bend-points"]);
    expect(list[0].params).toEqual(["us.fed.std_deduction.single", "us.fed.std_deduction.married"]);
    expect(list[0].url).toMatch(/^https:/);
  });

  it("lists only assumptions, estimates and placeholders, each with a reason", () => {
    const list = assumptionsList(["us.fed.std_deduction.single", "model.returns.volatility", "model.returns.volatility", "no.such.id"]);
    expect(list.map((a) => a.id)).toEqual(["model.returns.volatility"]);
    for (const a of assumptionsList()) {
      expect(["assumption", "estimate", "placeholder"]).toContain(a.confidence);
      expect(a.rationale, a.id).toBeTruthy();
    }
  });

  it("collects wording that publishers require (none is an empty list, never invented text)", () => {
    for (const a of requiredAttributions()) expect(a.text).toBeTruthy();
    expect(requiredAttributions(["us.fed.std_deduction.single"])).toEqual([]);
  });

  it("counts law and official numbers past their review date", () => {
    expect(staleSummary("1999-01-01")).toEqual({ count: 0, ids: [], oldestReviewBy: null });
    const later = staleSummary("9999-01-01");
    expect(later.count).toBeGreaterThan(0);
    expect(later.oldestReviewBy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const id of later.ids) expect(["law", "official"]).toContain(paramMeta(id).confidence);
  });
});
