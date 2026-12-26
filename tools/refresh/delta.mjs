#!/usr/bin/env node
// Delta report: what changed in the data since last time.
//
//   node tools/refresh/delta.mjs                      today's data against the previous release
//   node tools/refresh/delta.mjs --since 2026.2       against a named data version
//   node tools/refresh/delta.mjs --since 2026-11-01   against the release in force on a date
//   node tools/refresh/delta.mjs --since origin/main  against any git ref
//   node tools/refresh/delta.mjs --json               machine-readable
//   node tools/refresh/delta.mjs --report delta.md    also save the report
//   node tools/refresh/delta.mjs --no-impact          skip the sample-household table (faster)
//   node tools/refresh/delta.mjs --write-release      save a snapshot of today's data as data/releases/<version>.json
//   node tools/refresh/delta.mjs --write-release --from <git ref>   save a snapshot of an older commit's data
//
// A release snapshot (data/releases/<version>.json) is a small record of one data version:
// every parameter's dated values (long tables as a fingerprint), its tier, source and review
// dates, and every source's status, terms and address. Comparing two snapshots needs no git
// history, so the generated page docs/data/changes.md is always reproducible.
//
// Like the impact report, this reports. It never asserts.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRegistry, loadSources } from "../registry/lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..", "..");
const BUILT = join("src", "data", "params.generated.json");

// A value longer than this (as JSON) is stored as a fingerprint, not in full.
const INLINE_LIMIT = 160;

const APPROVER = {
  A: "Nobody, if it is the newest value and inside its bounds",
  B: "A person",
  C: "A person, with the source open",
  D: "The maintainer",
};

const fingerprint = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 12);
const kindOf = (v) => (Array.isArray(v) ? `list of ${v.length}` : v && typeof v === "object" ? `table of ${Object.keys(v).length}` : typeof v);

/** A value as a snapshot stores it: in full when short, otherwise { digest, kind }. */
export function compactValue(v) {
  return JSON.stringify(v).length <= INLINE_LIMIT ? v : { digest: fingerprint(v), kind: kindOf(v) };
}
const isDigest = (v) => v && typeof v === "object" && !Array.isArray(v) && typeof v.digest === "string" && typeof v.kind === "string" && Object.keys(v).length === 2;

/**
 * Build a snapshot from a built registry (the object in params.generated.json) and the full
 * source records. Pure.
 */
export function snapshotOf(registry, sources) {
  const params = {};
  for (const id of Object.keys(registry.params).sort()) {
    const p = registry.params[id];
    params[id] = {
      label: p.label, tier: p.tier, confidence: p.confidence, indexation: p.indexation,
      source: p.source?.id ?? null, lastVerified: p.lastVerified ?? null, reviewBy: p.reviewBy ?? null,
      values: p.values.map(([d, v]) => [d, compactValue(v)]),
    };
  }
  const src = {};
  for (const id of Object.keys(sources ?? {}).sort()) {
    const s = sources[id];
    src[id] = {
      publisher: s.publisher ?? null, name: s.name ?? null, kind: s.kind ?? null, status: s.status ?? null, checked: s.checked ?? null,
      terms: s.terms ?? null, endpoint: s.endpoint ?? null, docs: s.docs ?? null,
      key: s.auth?.type && s.auth.type !== "none" ? s.auth.env : null,
      job: s.job ?? null, job_status: s.job ? (s.job_status ?? null) : null,
    };
  }
  return { snapshot: 1, dataVersion: registry.dataVersion, baseYear: registry.baseYear, released: registry.released, contentHash: registry.contentHash, params, sources: src };
}

/** The snapshot of the data in a working tree (reads the YAML, not the built file). */
export function currentSnapshot(root = ROOT) {
  const dataDir = join(root, "data");
  return snapshotOf(buildRegistry(dataDir), loadSources(dataDir).sources);
}

const versionKey = (v) => String(v).split(".").map(Number);
export const compareVersions = (a, b) => {
  const [a1, a2] = versionKey(a);
  const [b1, b2] = versionKey(b);
  return a1 - b1 || a2 - b2;
};

/** Every snapshot on file, oldest first. */
export function loadReleases(root = ROOT) {
  const dir = join(root, "data", "releases");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^\d{4}\.\d+\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")))
    .sort((a, b) => compareVersions(a.dataVersion, b.dataVersion));
}

/** The newest snapshot of a version other than `currentVersion`, or null. */
export function previousRelease(releases, currentVersion) {
  return releases.filter((r) => compareVersions(r.dataVersion, currentVersion) < 0).at(-1) ?? null;
}

/** Write data/releases/<version>.json for the working tree. Returns the path, or null if kept. */
export function writeRelease(root = ROOT, { onlyIfMissing = false } = {}) {
  const snap = currentSnapshot(root);
  const dir = join(root, "data", "releases");
  const file = join(dir, `${snap.dataVersion}.json`);
  if (onlyIfMissing && existsSync(file)) return null;
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, `${JSON.stringify(snap, null, 1)}\n`);
  return file;
}

/** Snapshot of the data at a git ref: the built file as committed, and the source files as committed. */
export function snapshotFromGit(ref, root = ROOT) {
  const registry = JSON.parse(execFileSync("git", ["show", `${ref}:${BUILT}`], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  const tmp = mkdtempSync(join(tmpdir(), "delta-"));
  try {
    let sources = {};
    try {
      const tar = execFileSync("git", ["archive", ref, "data/sources"], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
      execFileSync("tar", ["-x", "-C", tmp], { input: tar });
      sources = loadSources(join(tmp, "data")).sources;
    } catch {
      // An old commit may have no data/sources folder. The parameters are still compared.
    }
    return snapshotOf(registry, sources);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const digestOf = (v) => (isDigest(v) ? v.digest : fingerprint(v));
const sameValue = (a, b) => (isDigest(a) || isDigest(b) ? digestOf(a) === digestOf(b) : same(a, b));

/**
 * Compare two snapshots. Pure. Returns everything the report prints.
 */
export function computeDelta(before, after) {
  const out = {
    from: { dataVersion: before.dataVersion, released: before.released },
    to: { dataVersion: after.dataVersion, released: after.released },
    values: [], paramsAdded: [], paramsRemoved: [], reclassified: [], verified: [], becameStale: [],
    sourcesAdded: [], sourcesRemoved: [], sourcesChanged: [],
  };
  const row = (id, p) => ({ id, label: p.label, tier: p.tier, confidence: p.confidence, source: p.source, approver: APPROVER[p.tier] ?? "A person" });

  for (const [id, p] of Object.entries(after.params)) {
    const old = before.params[id];
    if (!old) {
      const [effective, value] = p.values.at(-1);
      out.paramsAdded.push({ ...row(id, p), effective, value });
      continue;
    }
    const oldByDate = new Map(old.values);
    const newByDate = new Map(p.values);
    for (const [date, value] of p.values) {
      if (!oldByDate.has(date)) {
        const earlier = old.values.filter(([d]) => d < date).at(-1) ?? null;
        const newest = old.values.every(([d]) => d < date);
        out.values.push({ ...row(id, p), change: newest ? "new value" : "older date added", effective: date, was: earlier ? earlier[1] : null, wasDate: earlier ? earlier[0] : null, now: value });
      } else if (!sameValue(oldByDate.get(date), value)) {
        out.values.push({ ...row(id, p), change: "revised", effective: date, was: oldByDate.get(date), wasDate: date, now: value });
      }
    }
    for (const [date, value] of old.values) {
      if (!newByDate.has(date)) out.values.push({ ...row(id, p), change: "removed", effective: date, was: value, wasDate: date, now: null });
    }
    const moved = ["tier", "confidence", "source", "label", "indexation"].filter((k) => !same(old[k], p[k]));
    if (moved.length) out.reclassified.push({ ...row(id, p), fields: moved.map((k) => ({ field: k, was: old[k], now: p[k] })) });
    if (p.lastVerified && p.lastVerified !== old.lastVerified && (!old.lastVerified || p.lastVerified > old.lastVerified)) {
      out.verified.push({ ...row(id, p), was: old.lastVerified, now: p.lastVerified });
    }
    const staleBefore = old.reviewBy && before.released > old.reviewBy;
    const staleAfter = p.reviewBy && after.released > p.reviewBy;
    if (staleAfter && !staleBefore) out.becameStale.push({ ...row(id, p), reviewBy: p.reviewBy });
  }
  for (const [id, p] of Object.entries(before.params)) {
    if (!after.params[id]) out.paramsRemoved.push(row(id, p));
  }

  const FIELDS = ["status", "checked", "terms", "endpoint", "docs", "key", "job", "job_status"];
  for (const [id, s] of Object.entries(after.sources ?? {})) {
    const old = before.sources?.[id];
    if (!old) { out.sourcesAdded.push({ id, ...s }); continue; }
    const moved = FIELDS.filter((k) => !same(old[k] ?? null, s[k] ?? null));
    if (moved.length) out.sourcesChanged.push({ id, name: s.name, fields: moved.map((k) => ({ field: k, was: old[k] ?? null, now: s[k] ?? null })) });
  }
  for (const [id, s] of Object.entries(before.sources ?? {})) {
    if (!after.sources?.[id]) out.sourcesRemoved.push({ id, name: s.name });
  }
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (const k of ["values", "paramsAdded", "paramsRemoved", "reclassified", "verified", "becameStale", "sourcesAdded", "sourcesRemoved", "sourcesChanged"]) out[k].sort(byId);
  out.unchanged = [out.values, out.paramsAdded, out.paramsRemoved, out.reclassified, out.verified, out.becameStale, out.sourcesAdded, out.sourcesRemoved, out.sourcesChanged].every((l) => l.length === 0);
  return out;
}

const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();
const show = (v) => {
  if (v === null || v === undefined) return "—";
  if (isDigest(v)) return `${v.kind} (fingerprint \`${v.digest}\`)`;
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return `\`${s.length > 80 ? `${s.slice(0, 77)}...` : s}\``;
};

/**
 * The report as Markdown. `impact` is an optional ready-made section (the sample-household
 * table, or a sentence saying why there is none).
 */
export function deltaMarkdown(delta, { impact = null, heading = "#" } = {}) {
  const d = delta;
  const lines = [
    `${heading} What changed in the data: ${d.from.dataVersion} → ${d.to.dataVersion}`,
    "",
    `From the release of ${d.from.released} (data version ${d.from.dataVersion}) to the data of ${d.to.released} (data version ${d.to.dataVersion}).`,
    "",
  ];
  if (d.unchanged) {
    lines.push("Nothing changed: no value, no classification, no verification date and no source.", "");
  } else {
    lines.push(
      `- Values changed: ${d.values.length}`,
      `- Numbers added: ${d.paramsAdded.length}; removed: ${d.paramsRemoved.length}`,
      `- Numbers reclassified (tier, trust level or source): ${d.reclassified.length}`,
      `- Numbers checked against their source since then: ${d.verified.length}`,
      `- Numbers that passed their review-by date since then: ${d.becameStale.length}`,
      `- Sources added: ${d.sourcesAdded.length}; removed: ${d.sourcesRemoved.length}; changed: ${d.sourcesChanged.length}`,
      "",
    );
  }
  if (d.values.length) {
    lines.push(`${heading}# Values that changed`, "", "| Number | Change | Was | Now | In effect from | Source | Tier | Who approves |", "| --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const v of d.values) {
      const approver = v.change === "new value" ? v.approver : v.tier === "A" ? "A person (not the newest value of the series)" : v.approver;
      lines.push(`| ${cell(v.label)}<br>\`${v.id}\` | ${v.change} | ${show(v.was)}${v.wasDate && v.change !== "revised" && v.change !== "removed" ? ` (${v.wasDate})` : ""} | ${show(v.now)} | ${v.effective} | ${v.source ? `\`${v.source}\`` : "none"} | ${v.tier} | ${approver} |`);
    }
    lines.push("");
  }
  if (d.paramsAdded.length) {
    lines.push(`${heading}# Numbers added`, "", "| Number | Value | In effect from | Trust level | Source | Tier |", "| --- | --- | --- | --- | --- | --- |");
    for (const p of d.paramsAdded) lines.push(`| ${cell(p.label)}<br>\`${p.id}\` | ${show(p.value)} | ${p.effective} | ${p.confidence} | ${p.source ? `\`${p.source}\`` : "none"} | ${p.tier} |`);
    lines.push("");
  }
  if (d.paramsRemoved.length) {
    lines.push(`${heading}# Numbers removed`, "");
    for (const p of d.paramsRemoved) lines.push(`- ${cell(p.label)} (\`${p.id}\`)`);
    lines.push("");
  }
  if (d.reclassified.length) {
    lines.push(`${heading}# Numbers reclassified`, "", "| Number | What changed | Was | Now |", "| --- | --- | --- | --- |");
    for (const p of d.reclassified) for (const f of p.fields) lines.push(`| ${cell(p.label)}<br>\`${p.id}\` | ${f.field} | ${show(f.was)} | ${show(f.now)} |`);
    lines.push("");
  }
  if (d.verified.length) {
    lines.push(`${heading}# Checked against the source`, "", "| Number | Last check before | Last check now |", "| --- | --- | --- |");
    for (const p of d.verified) lines.push(`| ${cell(p.label)}<br>\`${p.id}\` | ${p.was ?? "never"} | ${p.now} |`);
    lines.push("");
  }
  if (d.becameStale.length) {
    lines.push(`${heading}# Now past their review-by date`, "");
    for (const p of d.becameStale) lines.push(`- ${cell(p.label)} (\`${p.id}\`), review by ${p.reviewBy}`);
    lines.push("");
  }
  if (d.sourcesAdded.length || d.sourcesRemoved.length || d.sourcesChanged.length) {
    lines.push(`${heading}# Sources`, "");
    for (const s of d.sourcesAdded) lines.push(`- Added \`${s.id}\`: ${cell(s.name)} (${s.status}${s.key ? `; needs the key ${s.key}` : ""}${s.job ? `; job ${s.job_status}` : "; no fetch job"})`);
    for (const s of d.sourcesRemoved) lines.push(`- Removed \`${s.id}\`: ${cell(s.name)}`);
    if (d.sourcesChanged.length) {
      if (d.sourcesAdded.length || d.sourcesRemoved.length) lines.push("");
      lines.push("| Source | What changed | Was | Now |", "| --- | --- | --- | --- |");
      for (const s of d.sourcesChanged) for (const f of s.fields) lines.push(`| \`${s.id}\` | ${f.field} | ${show(f.was)} | ${show(f.now)} |`);
    }
    lines.push("");
  }
  if (impact) lines.push(impact.trimEnd(), "");
  return lines.join("\n");
}

/** Resolve --since into a snapshot and, when one exists, a git ref to run the engine on. */
export function resolveSince(since, { root = ROOT, releases = loadReleases(root), currentVersion } = {}) {
  if (!since) {
    const prev = previousRelease(releases, currentVersion);
    if (!prev) return { snapshot: null, gitRef: null, why: "No earlier release snapshot is on file under data/releases." };
    return { snapshot: prev, gitRef: releaseCommit(prev.dataVersion, root), why: null };
  }
  if (/^\d{4}\.\d+$/.test(since)) {
    const hit = releases.find((r) => r.dataVersion === since);
    if (!hit) return { snapshot: null, gitRef: null, why: `No snapshot for data version ${since} under data/releases.` };
    return { snapshot: hit, gitRef: releaseCommit(since, root), why: null };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    const hit = releases.filter((r) => r.released <= since).at(-1);
    if (!hit) return { snapshot: null, gitRef: null, why: `No release snapshot dated on or before ${since}.` };
    return { snapshot: hit, gitRef: releaseCommit(hit.dataVersion, root), why: null };
  }
  return { snapshot: snapshotFromGit(since, root), gitRef: since, why: null };
}

/** The commit that wrote a release snapshot, when git history is available. */
function releaseCommit(version, root) {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%H", "--", join("data", "releases", `${version}.json`)], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return out || null;
  } catch {
    return null;
  }
}

/** The sample-household section, or a plain sentence saying why it could not be made. */
async function impactSection(gitRef, root) {
  if (!gitRef) return "## What changed for the sample households\n\nNot available: this comparison has no git commit to run the calculator on. Use `--since <git ref>`.\n";
  const { impactTable, runOn } = await import("./impact.mjs");
  const tmp = mkdtempSync(join(tmpdir(), "delta-impact-"));
  try {
    const beforeFile = join(tmp, "before.json");
    writeFileSync(beforeFile, execFileSync("git", ["show", `${gitRef}:${BUILT}`], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
    // The calculator must run on data built from the YAML as it is now, even if the built
    // file on disk has not been refreshed yet.
    const afterFile = join(tmp, "after.json");
    writeFileSync(afterFile, JSON.stringify(buildRegistry(join(root, "data"))));
    let before;
    try {
      before = runOn(beforeFile);
    } catch (e) {
      const msg = /Unknown parameter "([^"]+)"/.exec(String(e.stderr ?? e.message));
      return `## What changed for the sample households\n\nNot available: today's calculator cannot run on the older data${msg ? ` (it has no \`${msg[1]}\`, which the code now needs)` : ""}. This happens when code and data changed together.\n`;
    }
    return impactTable(before, runOn(afterFile));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  if (args.includes("--write-release")) {
    const from = arg("--from");
    if (from) {
      const snap = snapshotFromGit(from, ROOT);
      const dir = join(ROOT, "data", "releases");
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${snap.dataVersion}.json`);
      writeFileSync(file, `${JSON.stringify(snap, null, 1)}\n`);
      console.log(`Wrote the snapshot of ${from} (data version ${snap.dataVersion}) to data/releases/${snap.dataVersion}.json`);
    } else {
      const file = writeRelease(ROOT);
      console.log(`Wrote ${file.slice(ROOT.length + 1)}`);
    }
    process.exit(0);
  }
  const after = currentSnapshot(ROOT);
  const { snapshot: before, gitRef, why } = resolveSince(arg("--since"), { root: ROOT, currentVersion: after.dataVersion });
  if (!before) {
    console.error(why);
    process.exit(1);
  }
  const delta = computeDelta(before, after);
  if (args.includes("--json")) {
    console.log(JSON.stringify(delta, null, 1));
  } else {
    const impact = args.includes("--no-impact") || delta.unchanged ? null : await impactSection(gitRef, ROOT);
    const text = deltaMarkdown(delta, { impact });
    console.log(text);
    if (arg("--report")) writeFileSync(arg("--report"), text);
  }
}
