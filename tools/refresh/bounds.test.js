// @vitest-environment node
// Where the bounds of official series come from (tools/refresh/bounds.mjs). The figures here
// are SYNTHETIC. Nothing in this file depends on which values are in the live data folder: a
// refresh adds values, which can move what the rule asks, and that must never fail a test.
import { describe, expect, it } from "vitest";
import { boundsMarkdown, boundsTable, derivedBounds, familyStats, judgeSeries } from "./bounds.mjs";

const RULE = { stepMargin: 1.5, roundStepTo: 5, levelMargin: 2, minPoints: 4 };
const series = (values, bounds, over = {}) => ({ tier: "A", cadence: "yearly", source: { id: "syn.source" }, bounds, values, ...over });
const B = { min: 20, max: 300, max_change_pct: 20, basis: "derived", why: "Worked out by the rule; see the bounds page." };
const params = {
  "syn.a": series([["2024-01-01", 100], ["2025-01-01", 110], ["2026-01-01", 99]], B),
  "syn.b": series([["2026-01-01", 60], ["2025-01-01", 50]], B), // out of date order on purpose
  "syn.text": series([["2026-01-01", "n/a"]], B),
  "syn.other": series([["2026-01-01", 1.1], ["2026-04-01", 1.2]], { min: 0.5, max: 2, basis: "judgment", why: "Our judgment: too few values on file to derive from." }, { source: { id: "syn.thin" } }),
  "syn.tierB": { tier: "B", source: { id: "syn.source" }, bounds: { min: 0, max: 1 }, values: [["2026-01-01", 0.5]] },
  "syn.nobounds": { tier: "A", source: { id: "syn.source" }, values: [["2026-01-01", 5]] },
};

describe("familyStats: every series of one source pooled", () => {
  const stats = familyStats(params);
  it("pools tier A series with bounds by source, counts only numbers, and takes values in date order", () => {
    expect(stats.map((f) => f.sourceId)).toEqual(["syn.source", "syn.thin"]);
    const f = stats[0];
    expect(f.series.map((s) => s.id)).toEqual(["syn.a", "syn.b", "syn.text"]);
    expect(f.points).toBe(5);
    expect([f.lowest, f.highest]).toEqual([50, 110]);
    // 50 -> 60 is +20%, the largest; 110 -> 99 is -10%; 100 -> 110 is +10%.
    expect(f.largestStepPct).toBeCloseTo(20, 10);
    expect(f.largestStepAt).toBe("syn.b, 2025-01-01 to 2026-01-01");
  });
});

describe("derivedBounds: the rule's arithmetic", () => {
  const f = familyStats(params)[0];
  it("largest move times the margin, rounded up to a multiple; levels by the level margin", () => {
    expect(derivedBounds(f, RULE)).toEqual({ maxChangePct: 30, minAtMost: 25, maxAtLeast: 220 });
  });
  it("rounds up, never down, and leaves an exact multiple alone", () => {
    expect(derivedBounds({ ...f, largestStepPct: 20.93 }, RULE).maxChangePct).toBe(35); // 31.4 -> 35
    expect(derivedBounds({ ...f, largestStepPct: 10 / 1.5 }, RULE).maxChangePct).toBe(10); // exactly 10 stays 10
    expect(derivedBounds({ ...f, largestStepPct: 0.1 }, RULE).maxChangePct).toBe(5);
  });
  it("does not derive from too few values, or when no series has two values", () => {
    expect(derivedBounds(familyStats(params)[1], RULE)).toBeNull(); // 2 values < 4
    expect(derivedBounds({ ...f, largestStepPct: 0 }, RULE)).toBeNull();
  });
});

describe("judgeSeries: bounds on file against what the rule gives", () => {
  const d = { maxChangePct: 30, minAtMost: 25, maxAtLeast: 220 };
  it("as derived, wider, and the three ways to be too tight", () => {
    expect(judgeSeries({ ...B, max_change_pct: 30 }, d)).toEqual({ status: "as derived", notes: [] });
    expect(judgeSeries({ ...B, max_change_pct: 40 }, d).status).toBe("wider");
    expect(judgeSeries({ ...B, max_change_pct: 20 }, d)).toMatchObject({ status: "review", notes: ["largest move 20% is tighter than the 30% the rule gives"] });
    expect(judgeSeries({ ...B, max_change_pct: 30, min: 30 }, d).notes.join()).toMatch(/lowest value 30 is above 25/);
    expect(judgeSeries({ ...B, max_change_pct: 30, max: 200 }, d).notes.join()).toMatch(/highest value 200 is below 220/);
    expect(judgeSeries({ min: B.min, max: B.max, basis: B.basis, why: B.why }, d).notes).toContain("no largest move is set");
  });
  it("a label that does not match the history is flagged either way", () => {
    expect(judgeSeries({ ...B, basis: "judgment" }, d).status).toBe("review");
    expect(judgeSeries(B, null).status).toBe("review");
    expect(judgeSeries({ ...B, basis: "judgment" }, null)).toEqual({ status: "judgment", notes: [] });
  });
});

describe("the page a person reads", () => {
  const table = boundsTable(params, RULE);
  const text = boundsMarkdown(table, RULE);
  it("groups series that share the same bounds and shows the arithmetic", () => {
    expect(table[0].groups).toHaveLength(1);
    expect(table[0].groups[0].ids).toEqual(["syn.a", "syn.b", "syn.text"]);
    expect(text).toContain("largest move 20% × 1.5 = 30%, rounded up to **30%**");
    expect(text).toContain("lowest value at most 50 ÷ 2 = **25**");
    expect(text).toContain("REVIEW: largest move 20% is tighter than the 30% the rule gives");
    expect(text).toContain("Not derived: 2 values on file is fewer than 4.");
    expect(text).toContain("our judgment (too few values on file to derive)");
  });
  it("is a valid markdown table whatever a reason says, and has no doubled blank lines", () => {
    const odd = { "syn.x": series([["2025-01-01", 1], ["2026-01-01", 2]], { min: 0, max: 9, basis: "judgment", why: "A reason with a | pipe and a \\ backslash in it." }) };
    const page = boundsMarkdown(boundsTable(odd, RULE), RULE);
    const row = page.split("\n").find((l) => l.startsWith("|") && l.includes("syn.x`"));
    expect(row.split(/(?<!\\)\|/).length - 2).toBe(4);
    expect(text).not.toMatch(/\n\n\n/);
  });
});
