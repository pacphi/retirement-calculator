#!/usr/bin/env node
// Run the fetch jobs and write what passes the checks.
//
//   node tools/refresh/run.mjs                    run every source that has a job
//   node tools/refresh/run.mjs --source <id>      run one
//   node tools/refresh/run.mjs --dry-run          check and report, write nothing
//   node tools/refresh/run.mjs --report <file>    also save the report (used for the pull request)
//   node tools/refresh/run.mjs --today 2027-01-15 pretend it is another day (for testing)
//
// What it will and will not do is in docs/data-operations.md. In short: a job proposes, this
// file checks, and only a value that passes is written as a new dated line. A failed fetch or
// a failed check changes nothing.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadParams, loadSources } from "../registry/lib.mjs";
import { applyToYaml, bumpMeta, changelogSection, evaluateProposal, isAutoMergeable, prependChangelog, runReport } from "./lib.mjs";

/**
 * Run jobs against a data folder. Everything outside (network, clock, files, job modules) is
 * passed in, so tests can drive it with clearly synthetic inputs.
 * @returns {Promise<{ jobs: object[], version: string|null, report: string, auto: boolean, changed: boolean }>}
 */
export async function refresh({ root, today, only = null, dryRun = false, fetchImpl, env, loadJob, secondSource = null }) {
  const dataDir = join(root, "data");
  const { params, files } = loadParams(dataDir);
  const { sources } = loadSources(dataDir);
  const ids = Object.keys(sources).filter((id) => sources[id].job).filter((id) => !only || id === only).sort();
  if (only && !ids.length) throw new Error(`source "${only}" has no job (or does not exist)`);

  const jobs = [];
  for (const id of ids) {
    const src = sources[id];
    const job = { sourceId: id, status: "ok", message: "", results: [] };
    jobs.push(job);
    if (src.auth?.type !== "none" && !env[src.auth.env]) {
      job.status = "skipped";
      job.message = `no key configured (set the ${src.auth.env} secret)`;
      continue;
    }
    let proposals;
    try {
      const mod = await loadJob(src.job);
      if (mod.source !== id) throw new Error(`job file says it serves "${mod.source}"`);
      proposals = await mod.fetchLatest({ fetch: fetchImpl, env, source: src, today });
      if (!Array.isArray(proposals)) throw new Error("job did not return a list of proposals");
    } catch (e) {
      job.status = "failed";
      job.message = e.message;
      continue;
    }
    for (const proposal of proposals) {
      const record = params[proposal?.paramId];
      const decision = evaluateProposal(record, proposal, { today, sourceId: id, secondSource });
      job.results.push({ proposal, decision, label: record?.label ?? "" });
    }
  }

  // Group what passed by file, then write each file once.
  const byFile = new Map();
  for (const job of jobs) {
    for (const r of job.results) {
      if (r.decision.action === "reject") continue;
      const file = files[r.proposal.paramId];
      if (!byFile.has(file)) byFile.set(file, []);
      byFile.get(file).push({ paramId: r.proposal.paramId, effective: r.proposal.effective, value: r.proposal.value, action: r.decision.action });
    }
  }
  const written = jobs.flatMap((j) => j.results.map((r) => ({ ...r, sourceId: j.sourceId }))).filter((r) => ["add", "revise"].includes(r.decision.action));
  let version = null;
  if (!dryRun) {
    for (const [file, changes] of byFile) {
      const path = join(dataDir, file);
      const before = readFileSync(path, "utf8");
      const after = applyToYaml(before, changes, today);
      if (after !== before) writeFileSync(path, after);
    }
    if (written.length) {
      const metaPath = join(dataDir, "meta.yaml");
      const bumped = bumpMeta(readFileSync(metaPath, "utf8"), today);
      writeFileSync(metaPath, bumped.text);
      version = bumped.version;
      const logPath = join(dataDir, "CHANGELOG.md");
      const section = changelogSection({
        version,
        today,
        changes: written.map((r) => ({
          paramId: r.proposal.paramId, label: r.label, action: r.decision.action, previous: r.decision.previous,
          value: r.proposal.value, effective: r.proposal.effective, sourceId: r.sourceId, evidenceUrl: r.proposal.evidence.url, auto: r.decision.auto,
        })),
      });
      writeFileSync(logPath, prependChangelog(existsSync(logPath) ? readFileSync(logPath, "utf8") : "", section));
    }
  }
  return { jobs, version, report: runReport({ today, dryRun, jobs, version }), auto: isAutoMergeable(jobs), changed: written.length > 0 };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const result = await refresh({
    root,
    today: arg("--today") ?? new Date().toISOString().slice(0, 10),
    only: arg("--source"),
    dryRun: args.includes("--dry-run"),
    fetchImpl: globalThis.fetch,
    env: process.env,
    loadJob: (path) => import(pathToFileURL(join(root, path)).href),
  });
  console.log(result.report);
  if (arg("--report")) writeFileSync(arg("--report"), result.report);
  // For GitHub Actions: tell later steps whether anything changed and whether a person is needed.
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `changed=${result.changed}\nauto=${result.auto}\nversion=${result.version ?? ""}\n`);
  }
  if (!args.includes("--dry-run") && result.changed) {
    console.log("\nNext: pnpm data:build && pnpm data:docs && pnpm test:data");
  }
  // A failed job is reported, not fatal: the other sources still refresh. Use --strict to fail the run.
  if (args.includes("--strict") && result.jobs.some((j) => j.status === "failed")) process.exit(1);
}
