// @vitest-environment node
// Framework tests. Every input here is SYNTHETIC and named as such: these tests prove the
// rules of the framework (checks, writing, dates), not that any real service works.
import { describe, expect, it } from "vitest";
import {
  addDays, applyToYaml, bumpDates, bumpMeta, changelogSection, evaluateProposal, isAutoMergeable, keepHeaderSpacing,
  nextDataVersion, pageText, prependChangelog, runReport, validateProposalShape,
} from "./lib.mjs";

const TODAY = "2027-02-01";
const evidence = { url: "https://example.org/synthetic", retrieved: TODAY, excerpt: "synthetic row" };
const record = (over = {}) => ({
  label: "Synthetic series", unit: "USD", tier: "A", confidence: "official", indexation: "n/a", cadence: "monthly",
  review_by: "2027-03-01", source: { id: "synthetic.source" }, bounds: { min: 50, max: 150, max_change_pct: 10 },
  values: { "2026-11-01": 100, "2026-12-01": 102 }, ...over,
});
const proposal = (over = {}) => ({ paramId: "synthetic.series", effective: "2027-01-01", value: 104, evidence, ...over });
const ctx = { today: TODAY, sourceId: "synthetic.source" };

describe("validateProposalShape", () => {
  it("accepts a complete proposal", () => expect(validateProposalShape(proposal())).toEqual([]));
  it("requires evidence: where the value was read, when, and the text it came from", () => {
    expect(validateProposalShape(proposal({ evidence: undefined })).join()).toMatch(/evidence is required/);
    expect(validateProposalShape(proposal({ evidence: { url: "ftp://x", retrieved: "soon", excerpt: "" } }))).toHaveLength(3);
  });
  it("rejects a missing or non-finite value and a bad date", () => {
    expect(validateProposalShape(proposal({ value: null })).join()).toMatch(/value is missing/);
    expect(validateProposalShape(proposal({ value: NaN })).join()).toMatch(/not a finite number/);
    expect(validateProposalShape(proposal({ effective: "January" })).join()).toMatch(/effective must be/);
  });
});

describe("evaluateProposal", () => {
  it("adds a newest tier A value inside bounds without a person", () => {
    const d = evaluateProposal(record(), proposal(), ctx);
    expect(d).toMatchObject({ action: "add", auto: true, needsReview: false, previous: 102 });
  });
  it("always sends tier B, C and D to a person", () => {
    for (const tier of ["B", "C", "D"]) {
      expect(evaluateProposal(record({ tier }), proposal(), ctx)).toMatchObject({ action: "add", auto: false, needsReview: true });
    }
  });
  it("rejects a value outside min or max", () => {
    expect(evaluateProposal(record(), proposal({ value: 40 }), ctx).reasons.join()).toMatch(/below bounds\.min/);
    expect(evaluateProposal(record(), proposal({ value: 151 }), ctx).reasons.join()).toMatch(/above bounds\.max/);
  });
  it("rejects a move larger than max_change_pct from the value before it", () => {
    const d = evaluateProposal(record(), proposal({ value: 120 }), ctx);
    expect(d.action).toBe("reject");
    expect(d.reasons.join()).toMatch(/moved 17\.6% from 102/);
  });
  it("rejects a value of the wrong kind, a future date, and the wrong source", () => {
    expect(evaluateProposal(record(), proposal({ value: [1, 2] }), ctx).reasons.join()).toMatch(/is a array but the parameter holds a number/);
    expect(evaluateProposal(record(), proposal({ effective: "2027-06-01" }), ctx).reasons.join()).toMatch(/in the future/);
    expect(evaluateProposal(record(), proposal(), { today: TODAY, sourceId: "other.source" }).reasons.join()).toMatch(/fed by source "synthetic.source"/);
  });
  it("rejects a parameter that is not in the registry: jobs cannot invent parameters", () => {
    expect(evaluateProposal(undefined, proposal(), ctx).reasons.join()).toMatch(/unknown parameter/);
  });
  it("confirms an unchanged value and treats a changed one for the same date as a revision needing review", () => {
    expect(evaluateProposal(record(), proposal({ effective: "2026-12-01", value: 102 }), ctx).action).toBe("confirm");
    const d = evaluateProposal(record(), proposal({ effective: "2026-12-01", value: 103 }), ctx);
    expect(d).toMatchObject({ action: "revise", auto: false, needsReview: true, previous: 102 });
  });
  it("sends a backfilled older date to a person", () => {
    const d = evaluateProposal(record(), proposal({ effective: "2026-11-15", value: 101 }), ctx);
    expect(d).toMatchObject({ action: "add", auto: false });
  });
  it("lets a second source veto a change, when one is wired up", () => {
    const veto = () => ({ agrees: false, detail: "synthetic second source says 99" });
    const d = evaluateProposal(record(), proposal(), { ...ctx, secondSource: veto });
    expect(d.action).toBe("reject");
    expect(d.reasons.join()).toMatch(/second source disagrees: synthetic second source says 99/);
    expect(evaluateProposal(record(), proposal(), { ...ctx, secondSource: () => ({ agrees: true }) }).action).toBe("add");
  });
});

const FILE = `# Synthetic file for tests.
# A second comment line.


synthetic.series:
  label: Synthetic series
  unit: USD
  tier: A
  cadence: monthly # how often it changes
  next_expected: 2027-01-15
  review_by: 2027-03-01
  last_verified: 2026-12-02
  bounds: {min: 50, max: 150}
  values:
    2026-11-01: 100
    2026-12-01: 102

synthetic.table:
  label: Synthetic table
  unit: USD pair
  tier: B
  cadence: yearly
  review_by: 2027-12-31
  values:
    2026-01-01: [1, 2]
`;

describe("applyToYaml", () => {
  it("returns the file unchanged when there is nothing to do", () => {
    expect(applyToYaml(FILE, [], TODAY)).toBe(FILE);
  });
  it("adds a new dated line and keeps comments, spacing and the other record", () => {
    const out = applyToYaml(FILE, [{ paramId: "synthetic.series", effective: "2027-01-01", value: 104, action: "add" }], TODAY);
    expect(out).toContain("    2026-12-01: 102\n    2027-01-01: 104\n");
    expect(out).toContain("# Synthetic file for tests.\n# A second comment line.\n\n\nsynthetic.series:");
    expect(out).toContain("cadence: monthly # how often it changes");
    expect(out).toContain("  last_verified: 2027-02-01\n");
    expect(out).toContain("  next_expected: null\n");
    expect(out).toContain(`  review_by: ${addDays(TODAY, 75)}\n`);
    // the other record is byte-identical
    expect(out.slice(out.indexOf("synthetic.table:"))).toBe(FILE.slice(FILE.indexOf("synthetic.table:")));
  });
  it("inserts an older date in order and writes lists in the file's one-line style", () => {
    const out = applyToYaml(FILE, [
      { paramId: "synthetic.series", effective: "2026-11-15", value: 101, action: "add" },
      { paramId: "synthetic.table", effective: "2027-01-01", value: [3, 4], action: "add" },
    ], TODAY);
    expect(out).toContain("    2026-11-01: 100\n    2026-11-15: 101\n    2026-12-01: 102\n");
    expect(out).toContain("    2026-01-01: [1, 2]\n    2027-01-01: [3, 4]\n");
  });
  it("replaces the value for a revised date", () => {
    const out = applyToYaml(FILE, [{ paramId: "synthetic.series", effective: "2026-12-01", value: 103, action: "revise" }], TODAY);
    expect(out).toContain("    2026-12-01: 103\n");
    expect(out).not.toContain("2026-12-01: 102");
  });
  it("only moves the dates when a value is confirmed", () => {
    const out = applyToYaml(FILE, [{ paramId: "synthetic.series", effective: "2026-12-01", value: 102, action: "confirm" }], TODAY);
    expect(out).toContain("    2026-11-01: 100\n    2026-12-01: 102\n\nsynthetic.table:");
    expect(out).toContain("  last_verified: 2027-02-01\n");
  });
  it("refuses a parameter that is not in the file", () => {
    expect(() => applyToYaml(FILE, [{ paramId: "nope", effective: "2027-01-01", value: 1, action: "add" }], TODAY)).toThrow(/not in this file/);
  });
});

describe("dates and versions", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-25", 75)).toBe("2027-03-10");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
  it("moves review_by forward by the cadence window and never backwards", () => {
    expect(bumpDates({ cadence: "monthly", review_by: "2027-01-01" }, TODAY)).toEqual({ last_verified: TODAY, review_by: addDays(TODAY, 75), next_expected: null });
    expect(bumpDates({ cadence: "twice-yearly", review_by: "2026-01-01" }, TODAY).review_by).toBe(addDays(TODAY, 270));
    expect(bumpDates({ cadence: "monthly", review_by: "2029-01-01" }, TODAY).review_by).toBe("2029-01-01");
  });
  it("bumps the data version and release date and keeps the comments", () => {
    expect(nextDataVersion("2026.1")).toBe("2026.2");
    expect(nextDataVersion("2026.19")).toBe("2026.20");
    expect(() => nextDataVersion("v1")).toThrow();
    const meta = '# Data release.\ndata_version: "2026.1"\nbase_year: 2026\nreleased: "2026-12-25"\n';
    const out = bumpMeta(meta, TODAY);
    expect(out.version).toBe("2026.2");
    expect(out.text).toBe('# Data release.\ndata_version: "2026.2"\nbase_year: 2026\nreleased: "2027-02-01"\n');
  });
  it("keeps the blank lines a file had after its opening comment", () => {
    expect(keepHeaderSpacing("# a\n\n\nx: 1\n", "# a\n\nx: 1\n")).toBe("# a\n\n\nx: 1\n");
    expect(keepHeaderSpacing("x: 1\n", "x: 1\n")).toBe("x: 1\n");
  });
});

describe("change log and report", () => {
  const change = { paramId: "synthetic.series", label: "Synthetic | series", action: "add", previous: 102, value: 104, effective: "2027-01-01", sourceId: "synthetic.source", evidenceUrl: "https://example.org/synthetic", auto: true };
  it("writes one row per change, with was, now, date, source and evidence", () => {
    const s = changelogSection({ version: "2026.2", today: TODAY, changes: [change, { ...change, action: "confirm" }] });
    expect(s).toContain("## 2026.2 (2027-02-01)");
    expect(s).toContain("| Synthetic \\| series<br>`synthetic.series` | new value | `102` | `104` | 2027-01-01 | `synthetic.source` | <https://example.org/synthetic> | automatic |");
    expect(s.match(/synthetic\.series/g)).toHaveLength(1);
  });
  it("puts the newest section first under one header", () => {
    const first = prependChangelog("", "## 2026.2 (2027-02-01)\n\nrows\n");
    const second = prependChangelog(first, "## 2026.3 (2027-03-01)\n\nrows\n");
    expect(second.startsWith("# Data change log\n")).toBe(true);
    expect(second.indexOf("2026.3")).toBeLessThan(second.indexOf("2026.2"));
    expect(second.match(/# Data change log/g)).toHaveLength(1);
  });
  const job = (decision, status = "ok") => ({ sourceId: "synthetic.source", status, message: status === "ok" ? "" : "synthetic failure", results: decision ? [{ proposal: proposal(), decision, label: "Synthetic series" }] : [] });
  it("reports changes, rejections and failed jobs in plain words", () => {
    const r = runReport({ today: TODAY, dryRun: true, version: null, jobs: [job({ action: "add", auto: false, previous: 102, reasons: [] }), job({ action: "reject", reasons: ["value 400 is above bounds.max 150"], previous: null }), job(null, "failed")] });
    expect(r).toContain("dry run: nothing was written");
    expect(r).toContain("**needs a person**");
    expect(r).toContain("value 400 is above bounds.max 150");
    expect(r).toContain("`synthetic.source` failed: synthetic failure");
    expect(r).toContain("A failed or skipped job changes nothing.");
  });
  it("is auto-mergeable only when something changed, all of it is automatic, and no job failed", () => {
    expect(isAutoMergeable([job({ action: "add", auto: true })])).toBe(true);
    expect(isAutoMergeable([job({ action: "add", auto: true }), job({ action: "add", auto: false })])).toBe(false);
    expect(isAutoMergeable([job({ action: "confirm", auto: true })])).toBe(false);
    expect(isAutoMergeable([job({ action: "add", auto: true }), job(null, "failed")])).toBe(false);
  });
});

describe("pageText", () => {
  it("drops tags, scripts, styles and comments so only wording changes are noticed", () => {
    const a = "<html><head><style>p{}</style><script>var t=123</script></head><body><!-- build 1 --><p>Limit  is\n $24,500</p></body></html>";
    const b = "<html><head><script>var t=999</script></head><body><!-- build 2 --><p>Limit is $24,500</p></body></html>";
    expect(pageText(a)).toBe("Limit is $24,500");
    expect(pageText(a)).toBe(pageText(b));
  });
});
