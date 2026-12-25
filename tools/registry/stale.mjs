#!/usr/bin/env node
// List the numbers that need a person's attention:
//   - past their review-by date,
//   - past the date the publisher's next release was expected,
//   - never compared with their source on a recorded date.
//
//   node tools/registry/stale.mjs                 print a report
//   node tools/registry/stale.mjs --json          machine-readable (used by the staleness workflow)
//   node tools/registry/stale.mjs --today 2027-02-01
//   node tools/registry/stale.mjs --fail-on overdue   exit 1 when anything is overdue

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRegistry } from "./lib.mjs";

/** Pure: classify every parameter as of `today` (YYYY-MM-DD). */
export function staleness(registry, today) {
  const overdue = [];
  const releaseDue = [];
  const neverVerified = [];
  for (const [id, p] of Object.entries(registry.params)) {
    const row = { id, label: p.label, tier: p.tier, confidence: p.confidence, reviewBy: p.reviewBy, nextExpected: p.nextExpected, source: p.source?.id ?? null, file: p.file };
    if (p.reviewBy && today > p.reviewBy) overdue.push(row);
    if (p.nextExpected && today > p.nextExpected) releaseDue.push(row);
    if (!p.lastVerified) neverVerified.push(row);
  }
  return { today, total: Object.keys(registry.params).length, overdue, releaseDue, neverVerified };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const today = arg("--today") ?? new Date().toISOString().slice(0, 10);
  const report = staleness(buildRegistry(join(root, "data")), today);

  if (args.includes("--json")) {
    console.log(JSON.stringify(report, null, 1));
  } else {
    const list = (title, rows, date) => {
      console.log(`\n${title}: ${rows.length}`);
      for (const r of rows) console.log(`  ${r.id}  [tier ${r.tier}, ${r.confidence}]${date ? `  ${date(r)}` : ""}  (data/${r.file})`);
    };
    console.log(`Staleness report for ${today}: ${report.total} parameters.`);
    list("Past review-by date", report.overdue, (r) => `review by ${r.reviewBy}`);
    list("Publisher's next release was due", report.releaseDue, (r) => `expected ${r.nextExpected}`);
    list("Never compared with the source on a recorded date", report.neverVerified);
  }
  const failOn = arg("--fail-on");
  if (failOn === "overdue" && report.overdue.length) process.exit(1);
}
