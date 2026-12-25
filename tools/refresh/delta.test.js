// @vitest-environment node
// Tests for the delta report. The two registries below are SYNTHETIC: made-up numbers and
// sources that exist only to exercise the comparison. The last block reads the real release
// snapshots under data/releases.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  compactValue, compareVersions, computeDelta, currentSnapshot, deltaMarkdown, loadReleases, previousRelease, resolveSince, snapshotOf,
} from "./delta.mjs";

const root = resolve(import.meta.dirname, "..", "..");

const param = (over = {}) => ({
  label: "Synthetic rate", tier: "A", confidence: "official", indexation: "n/a", source: { id: "synthetic.api" },
  lastVerified: "2026-11-01", reviewBy: "2027-03-01", values: [["2026-10-01", 2]], ...over,
});
const src = (over = {}) => ({
  publisher: "Synthetic Publisher", name: "Synthetic API", kind: "api", status: "documented", checked: null, terms: "Synthetic terms.",
  endpoint: "https://example.org/v1", docs: "https://example.org/docs", auth: { type: "none" }, job: null, ...over,
});
const syntheticBefore = snapshotOf({
  dataVersion: "2026.4", baseYear: 2026, released: "2026-12-01", contentHash: "aaa",
  params: {
    "synthetic.rate": param(),
    "synthetic.law": param({ label: "Synthetic limit", tier: "B", confidence: "law", values: [["2026-01-01", 1000]], reviewBy: "2026-12-31" }),
    "synthetic.table": param({ label: "Synthetic table", tier: "C", confidence: "estimate", values: [["2026-01-01", Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, i]))]] }),
    "synthetic.gone": param({ label: "Synthetic retired number" }),
  },
}, { "synthetic.api": src(), "synthetic.old": src({ name: "Synthetic old source" }) });
const syntheticAfter = snapshotOf({
  dataVersion: "2026.5", baseYear: 2026, released: "2027-01-05", contentHash: "bbb",
  params: {
    "synthetic.rate": param({ lastVerified: "2027-01-05", values: [["2026-09-01", 1.9], ["2026-10-01", 2], ["2027-01-01", 2.5]] }),
    "synthetic.law": param({ label: "Synthetic limit", tier: "B", confidence: "law", values: [["2026-01-01", 1010]], reviewBy: "2026-12-31" }),
    "synthetic.table": param({ label: "Synthetic table", tier: "C", confidence: "placeholder", values: [["2026-01-01", Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, i + 1]))]] }),
    "synthetic.new": param({ label: "Synthetic new number", tier: "D", confidence: "assumption", source: null, values: [["2027-01-01", 0.5]] }),
  },
}, { "synthetic.api": src({ status: "verified", checked: "2027-01-05", job: "tools/refresh/jobs/synthetic.mjs", job_status: "fixture-tested" }), "synthetic.keyed": src({ name: "Synthetic keyed source", auth: { type: "api-key", env: "SYNTHETIC_KEY" } }) });

describe("snapshots", () => {
  it("keep short values in full and long ones as a fingerprint", () => {
    expect(compactValue(2.5)).toBe(2.5);
    expect(compactValue([1, 2])).toEqual([1, 2]);
    const big = compactValue(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, i])));
    expect(big).toEqual({ digest: expect.stringMatching(/^[0-9a-f]{12}$/), kind: "table of 40" });
  });
  it("record each source's status, terms, address and key name, never a key", () => {
    expect(syntheticAfter.sources["synthetic.keyed"]).toMatchObject({ key: "SYNTHETIC_KEY", job: null, job_status: null });
    expect(syntheticAfter.sources["synthetic.api"]).toMatchObject({ status: "verified", terms: "Synthetic terms.", endpoint: "https://example.org/v1", key: null });
  });
  it("order versions by number, not by text", () => {
    expect(["2026.10", "2026.9", "2027.1", "2026.2"].sort(compareVersions)).toEqual(["2026.2", "2026.9", "2026.10", "2027.1"]);
    expect(previousRelease([{ dataVersion: "2026.9" }, { dataVersion: "2026.10" }], "2026.10").dataVersion).toBe("2026.9");
    expect(previousRelease([{ dataVersion: "2026.10" }], "2026.10")).toBeNull();
  });
});

describe("computeDelta on two synthetic registries", () => {
  const d = computeDelta(syntheticBefore, syntheticAfter);
  const value = (id, effective) => d.values.find((v) => v.id === id && v.effective === effective);

  it("tells a new newest value from a back-filled older date and from a revision", () => {
    expect(value("synthetic.rate", "2027-01-01")).toMatchObject({ change: "new value", was: 2, wasDate: "2026-10-01", now: 2.5, tier: "A" });
    expect(value("synthetic.rate", "2026-09-01")).toMatchObject({ change: "older date added", now: 1.9 });
    expect(value("synthetic.law", "2026-01-01")).toMatchObject({ change: "revised", was: 1000, now: 1010, approver: "A person" });
  });
  it("sees a change inside a long table through its fingerprint", () => {
    const v = value("synthetic.table", "2026-01-01");
    expect(v.change).toBe("revised");
    expect(v.was.digest).not.toBe(v.now.digest);
  });
  it("lists numbers added and removed, reclassified, verified and newly stale", () => {
    expect(d.paramsAdded.map((p) => p.id)).toEqual(["synthetic.new"]);
    expect(d.paramsRemoved.map((p) => p.id)).toEqual(["synthetic.gone"]);
    expect(d.reclassified).toEqual([expect.objectContaining({ id: "synthetic.table", fields: [{ field: "confidence", was: "estimate", now: "placeholder" }] })]);
    expect(d.verified).toEqual([expect.objectContaining({ id: "synthetic.rate", was: "2026-11-01", now: "2027-01-05" })]);
    // The law's review date (2026-12-31) was ahead of the first release and behind the second.
    expect(d.becameStale.map((p) => p.id)).toEqual(["synthetic.law"]);
  });
  it("lists sources added, removed and changed, field by field", () => {
    expect(d.sourcesAdded.map((s) => s.id)).toEqual(["synthetic.keyed"]);
    expect(d.sourcesRemoved.map((s) => s.id)).toEqual(["synthetic.old"]);
    expect(d.sourcesChanged[0].fields.map((f) => f.field)).toEqual(["status", "checked", "job", "job_status"]);
  });
  it("says so plainly when nothing changed", () => {
    const same = computeDelta(syntheticBefore, syntheticBefore);
    expect(same.unchanged).toBe(true);
    expect(deltaMarkdown(same)).toContain("Nothing changed: no value, no classification, no verification date and no source.");
  });
});

describe("deltaMarkdown", () => {
  const text = deltaMarkdown(computeDelta(syntheticBefore, syntheticAfter), { impact: "## What changed for the sample households\n\n(synthetic table)\n" });
  it("is a plain-language report with who must approve each change", () => {
    expect(text).toContain("# What changed in the data: 2026.4 → 2026.5");
    expect(text).toContain("| Synthetic rate<br>`synthetic.rate` | new value | `2` (2026-10-01) | `2.5` | 2027-01-01 | `synthetic.api` | A | Nobody, if it is the newest value and inside its bounds |");
    expect(text).toContain("| Synthetic rate<br>`synthetic.rate` | older date added | — | `1.9` | 2026-09-01 | `synthetic.api` | A | A person (not the newest value of the series) |");
    expect(text).toContain("| Synthetic limit<br>`synthetic.law` | revised | `1000` | `1010` | 2026-01-01 | `synthetic.api` | B | A person |");
    expect(text).toMatch(/table of 40 \(fingerprint `[0-9a-f]{12}`\)/);
    expect(text).toContain("- Added `synthetic.keyed`: Synthetic keyed source (documented; needs the key SYNTHETIC_KEY; no fetch job)");
    expect(text).toContain("- Synthetic limit (`synthetic.law`), review by 2026-12-31");
    expect(text.trimEnd().endsWith("(synthetic table)")).toBe(true);
  });
  it("never leaves two blank lines in a row, with or without added sources (the docs lint rejects them)", () => {
    expect(text).not.toMatch(/\n\n\n/);
    const onlyChanged = { ...syntheticBefore, sources: { ...syntheticBefore.sources } };
    const id = Object.keys(onlyChanged.sources)[0];
    onlyChanged.sources[id] = { ...onlyChanged.sources[id], status: "verified", checked: "2026-12-25" };
    const d = computeDelta(syntheticBefore, onlyChanged);
    expect(d.sourcesChanged.length).toBe(1);
    expect(deltaMarkdown(d)).not.toMatch(/\n\n\n/);
  });
});

describe("resolveSince", () => {
  const releases = [{ dataVersion: "2026.4", released: "2026-12-01" }, { dataVersion: "2026.5", released: "2027-01-05" }];
  it("defaults to the previous release, and accepts a version or a date", () => {
    expect(resolveSince(null, { root, releases, currentVersion: "2026.5" }).snapshot.dataVersion).toBe("2026.4");
    expect(resolveSince("2026.5", { root, releases, currentVersion: "2026.6" }).snapshot.dataVersion).toBe("2026.5");
    expect(resolveSince("2026-12-20", { root, releases, currentVersion: "2026.6" }).snapshot.dataVersion).toBe("2026.4");
  });
  it("explains what is missing instead of guessing", () => {
    expect(resolveSince(null, { root, releases: [], currentVersion: "2026.5" })).toMatchObject({ snapshot: null, why: expect.stringMatching(/No earlier release snapshot/) });
    expect(resolveSince("2025.1", { root, releases, currentVersion: "2026.5" }).why).toMatch(/No snapshot for data version 2025\.1/);
    expect(resolveSince("2026-01-01", { root, releases, currentVersion: "2026.5" }).why).toMatch(/No release snapshot dated on or before 2026-01-01/);
  });
});

describe("the release snapshots on file", () => {
  const releases = loadReleases(root);
  const current = currentSnapshot(root);
  it("are valid, named by their version, and in order", () => {
    expect(releases.length).toBeGreaterThan(0);
    for (const r of releases) {
      expect(r.snapshot).toBe(1);
      expect(r.dataVersion).toMatch(/^\d{4}\.\d+$/);
      expect(Object.keys(r.params).length).toBeGreaterThan(100);
      expect(JSON.parse(readFileSync(join(root, "data", "releases", `${r.dataVersion}.json`), "utf8")).dataVersion).toBe(r.dataVersion);
    }
  });
  it("a snapshot of the current version, if one is on file, matches today's data", () => {
    const mine = releases.find((r) => r.dataVersion === current.dataVersion);
    // No snapshot for the current version is fine: it is written when the next release replaces it.
    if (mine) expect(mine, "data changed after its release snapshot was written. Bump data_version, or run: pnpm data:release").toEqual(current);
  });
  it("today's data can be compared with the previous release", () => {
    const prev = previousRelease(releases, current.dataVersion);
    expect(prev).toBeTruthy();
    const d = computeDelta(prev, current);
    expect(d.from.dataVersion).toBe(prev.dataVersion);
    expect(deltaMarkdown(d)).toContain(`# What changed in the data: ${prev.dataVersion} → ${current.dataVersion}`);
  });
});
