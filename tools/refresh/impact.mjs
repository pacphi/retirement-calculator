#!/usr/bin/env node
// Impact report: what a data change does to a set of sample households.
//
//   node tools/refresh/impact.mjs                      compare the last commit's data with the working tree
//   node tools/refresh/impact.mjs --base origin/main   compare another git ref with the working tree
//   node tools/refresh/impact.mjs --before a.json --after b.json    compare two built parameter files
//   node tools/refresh/impact.mjs --report impact.md   also save the table
//
// It reports. It never asserts: a data change is allowed to move results, and a reviewer
// decides whether the movement makes sense. The households are in data/sample-households.yaml:
// the app's two built-in profiles and named variations of them (tools/refresh/households.mjs).

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const BUILT = join("src", "data", "params.generated.json");

/** Run every sample household on one built parameter file, in a child process. */
export function runOn(paramsFile) {
  const out = execFileSync(process.execPath, [join(here, "impact-worker.mjs")], {
    cwd: root, env: { ...process.env, IMPACT_PARAMS_FILE: resolve(paramsFile) }, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(out.trim().split("\n").at(-1));
}

const usd = (n) => (n == null ? "—" : `$${Math.round(n).toLocaleString("en-US")}`);
const lasts = (h) => (h.runsOutAtAge == null ? `through ${h.lastYearModeled} (end of plan)` : `until age ${h.runsOutAtAge}`);
const delta = (a, b) => {
  if (a == null || b == null) return "";
  const d = b - a;
  if (d === 0) return "no change";
  const pct = a !== 0 ? ` (${d > 0 ? "+" : ""}${((d / Math.abs(a)) * 100).toFixed(1)}%)` : "";
  return `${d > 0 ? "+" : "−"}${usd(Math.abs(d))}${pct}`;
};

/** Pure: build the markdown table from two worker results. */
export function impactTable(before, after) {
  const lines = [
    `## What changed for the sample households`,
    "",
    `Data version ${before.dataVersion} → ${after.dataVersion}. Each household is one of the app's two built-in profiles or a named variation of one (data/sample-households.yaml). This table is a report, not a test.`,
    "",
    "| Household | Money lasts (before → after) | Ending balance (before → after) | Change | Tax in first year (before → after) | Yearly income once retired (before → after) |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  let moved = 0;
  for (const b of before.households) {
    const a = after.households.find((h) => h.id === b.id);
    if (!a) { lines.push(`| ${b.label} | removed from the sample | | | | |`); continue; }
    if (a.error || b.error) { lines.push(`| ${b.label} | could not run: ${a.error ?? b.error} | | | | |`); moved++; continue; }
    const same = JSON.stringify({ ...a, label: "" }) === JSON.stringify({ ...b, label: "" });
    if (!same) moved++;
    lines.push(`| ${b.label} | ${lasts(b)} → ${lasts(a)} | ${usd(b.endingBalance)} → ${usd(a.endingBalance)} | ${delta(b.endingBalance, a.endingBalance)} | ${usd(b.firstYearTax)} → ${usd(a.firstYearTax)} | ${usd(b.steadyIncome)} → ${usd(a.steadyIncome)} |`);
  }
  for (const a of after.households) if (!before.households.some((h) => h.id === a.id)) lines.push(`| ${a.label} | new in the sample | ${usd(a.endingBalance)} | | ${usd(a.firstYearTax)} | ${usd(a.steadyIncome)} |`);
  lines.push("", moved === 0 ? "No sample household moved." : `${moved} of ${before.households.length} sample households moved.`, "");
  return lines.join("\n");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const tmp = mkdtempSync(join(tmpdir(), "impact-"));
  try {
    let beforeFile = arg("--before");
    if (!beforeFile) {
      const ref = arg("--base") ?? "HEAD";
      beforeFile = join(tmp, "before.json");
      writeFileSync(beforeFile, execFileSync("git", ["show", `${ref}:${BUILT}`], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
    }
    const afterFile = arg("--after") ?? join(root, BUILT);
    const table = impactTable(runOn(beforeFile), runOn(afterFile));
    console.log(table);
    if (arg("--report")) writeFileSync(arg("--report"), table);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
