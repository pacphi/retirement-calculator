#!/usr/bin/env node
// Run the fetch jobs and write what passes the checks.
//
//   node tools/refresh/run.mjs                    run every source that has a job
//   node tools/refresh/run.mjs --source <id>      run one
//   node tools/refresh/run.mjs --dry-run          check and report, write nothing
//   node tools/refresh/run.mjs --report <file>    also save the report (used for the pull request)
//   node tools/refresh/run.mjs --today 2027-01-15 pretend it is another day (for testing)
//   node tools/refresh/run.mjs --source <id> --record-fixture
//                                                 send the source's documented probe request(s) with your
//                                                 key and save the real response under tools/refresh/fixtures
//                                                 (key removed). Changes no data. A parser is written against
//                                                 that recording, never against a guessed response.
//
// What it will and will not do is in docs/data-operations.md. In short: a job proposes, this
// file checks, and only a value that passes is written as a new dated line. A failed fetch or
// a failed check changes nothing.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadParams, loadSources } from "../registry/lib.mjs";
import {
  applyToYaml, AUTO_MERGE_ON_WORDS, bumpMeta, changelogSection, conflictingProposals, envFor, evaluateProposal, fillProbe, isAutoMergeable, mergePlan,
  prependChangelog, recordingExt, redact, REVIEW_WINDOW_DAYS, runReport, secondSourceCheck, validateProposalShape,
} from "./lib.mjs";
import { politeFetch } from "./net.mjs";
import { DEFAULT_NETWORK, loadSettings, SETTINGS_FILE } from "./settings.mjs";
import { writeRelease } from "./delta.mjs";
import { DEFAULT_FILE, parseEnvFile } from "./secrets.mjs";

/**
 * Run jobs against a data folder. Everything outside (network, clock, files, job modules) is
 * passed in, so tests can drive it with clearly synthetic inputs.
 * @returns {Promise<{ jobs: object[], version: string|null, report: string, auto: boolean, changed: boolean }>}
 */
export async function refresh({ root, today, only = null, dryRun = false, fetchImpl, env, loadJob, secondSource = null, autoMergeSwitch = "", settings = null }) {
  const dataDir = join(root, "data");
  // The maintainer's settings (review windows, the words that switch automatic merging on).
  // A data folder without the file (a test's temporary copy) gets the built-in values.
  const conf = settings ?? (existsSync(join(root, SETTINGS_FILE)) ? loadSettings(root) : { autoMergeOnWords: AUTO_MERGE_ON_WORDS, reviewWindowDays: REVIEW_WINDOW_DAYS });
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
    let check = secondSource ? (p) => secondSource(p) : null;
    try {
      const mod = await loadJob(src.job);
      if (mod.source !== id) throw new Error(`job file says it serves "${mod.source}"`);
      // A job sees only the one secret its own source record names, never the others.
      const jobEnv = envFor(src, env);
      proposals = await mod.fetchLatest({ fetch: fetchImpl, env: jobEnv, source: src, today });
      if (!Array.isArray(proposals)) throw new Error("job did not return a list of proposals");
      const clash = conflictingProposals(proposals);
      if (clash.length) throw new Error(`the job read two different values for the same figure (${clash.slice(0, 3).join("; ")}${clash.length > 3 ? `; and ${clash.length - 3} more` : ""})`);
      // A second source, when the source record declares one (cross_check) and the job can
      // read it (crossCheck). The two must be declared together, so neither is forgotten.
      const declares = src.cross_check != null;
      const reads = typeof mod.crossCheck === "function";
      if (declares !== reads) {
        throw new Error(declares
          ? "the source record declares a cross_check but the job file has no crossCheck()"
          : "the job file has a crossCheck() but the source record does not declare cross_check (what it is and its address)");
      }
      let readings = null;
      if (reads) {
        readings = await mod.crossCheck({ fetch: fetchImpl, env: jobEnv, source: src, today, proposals });
        if (!Array.isArray(readings)) throw new Error("the job's crossCheck() did not return a list of readings");
        const bad = readings.flatMap((r) => validateProposalShape(r).map((m) => `second reading for ${r?.paramId ?? "?"}: ${m}`));
        if (bad.length) throw new Error(bad.slice(0, 3).join("; "));
        const clash2 = conflictingProposals(readings);
        if (clash2.length) throw new Error(`the second source gave two different values for the same figure (${clash2.slice(0, 3).join("; ")})`);
      }
      // Used when the caller passed no check of its own (the normal case).
      if (!check) {
        const bySecond = secondSourceCheck(readings, { tolerancePct: src.cross_check?.tolerance_pct ?? 0, what: src.cross_check?.what, sourceId: src.cross_check?.source ?? null });
        check = (p) => bySecond(p, params[p?.paramId]);
      }
    } catch (e) {
      job.status = "failed";
      // A service can repeat the key it was sent in its error text; that text ends up in a
      // public report, so the key is removed first.
      const key = src.auth?.type && src.auth.type !== "none" ? env[src.auth.env] : "";
      job.message = redact(String(e?.message ?? e), key);
      continue;
    }
    for (const proposal of proposals) {
      const record = params[proposal?.paramId];
      const decision = evaluateProposal(record, proposal, { today, sourceId: id, secondSource: check });
      job.results.push({ proposal, decision, label: record?.label ?? "", tier: record?.tier ?? null });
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
    // Keep a snapshot of the release being replaced, so "what changed since last time" never
    // depends on git history. Written before anything changes, and only if it is missing.
    if (written.length) writeRelease(root, { onlyIfMissing: true });
    let filesChanged = false;
    for (const [file, changes] of byFile) {
      const path = join(dataDir, file);
      const before = readFileSync(path, "utf8");
      const after = applyToYaml(before, changes, today, { reviewWindowDays: conf.reviewWindowDays });
      if (after !== before) {
        writeFileSync(path, after);
        filesChanged = true;
      }
    }
    // Only verification dates moved: no value changed, so the version stays. The snapshot of
    // this version is rewritten so that it still describes the data on file (what
    // `pnpm data:release` does by hand). Without this the run's own tests stop it.
    if (!written.length && filesChanged) writeRelease(root);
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
      writeRelease(root); // the snapshot of the new release
    }
  }
  const plan = mergePlan(jobs, { switchValue: autoMergeSwitch, onWords: conf.autoMergeOnWords });
  return { jobs, version, report: runReport({ today, dryRun, jobs, version }), auto: isAutoMergeable(jobs), changed: written.length > 0, plan };
}

/**
 * Send a source's documented probe requests and save the real responses as fixtures.
 * Changes no data. The key is taken from `env`, used for the call, and replaced with
 * REDACTED everywhere before anything is written or returned.
 * @returns {Promise<Array<{ probe: string, status: number|null, saved: string|null, message: string }>>}
 */
export async function recordFixtures({ root, sourceId, today, fetchImpl, env }) {
  const { sources } = loadSources(join(root, "data"));
  const src = sources[sourceId];
  if (!src) throw new Error(`no source "${sourceId}" under data/sources`);
  if (!Array.isArray(src.probes) || !src.probes.length) {
    throw new Error(`source "${sourceId}" has no probes. Add the documented request to its file first (see data/README.md).`);
  }
  const needsKey = src.auth?.type && src.auth.type !== "none";
  const key = needsKey ? env[src.auth.env] : "";
  if (needsKey && !key) throw new Error(`no ${src.auth.env} found. Put it in .env.data-keys (see docs/data/keys.md) or set it in your shell. It is used for this call only and never saved.`);
  const dir = join(root, "tools", "refresh", "fixtures");
  mkdirSync(dir, { recursive: true });
  const out = [];
  for (const probe of src.probes) {
    const req = fillProbe(probe, key);
    const shownUrl = redact(req.url, key);
    let res;
    try {
      res = await fetchImpl(req.url, { method: req.method, headers: req.headers, body: req.body });
    } catch (e) {
      out.push({ probe: probe.name, status: null, saved: null, message: `request failed: ${redact(e.message, key)}` });
      continue;
    }
    const body = redact(await res.text(), key);
    if (!res.ok) {
      out.push({ probe: probe.name, status: res.status, saved: null, message: `HTTP ${res.status}; nothing saved. The service said: ${body.replace(/\s+/g, " ").slice(0, 300)}` });
      continue;
    }
    const contentType = res.headers?.get?.("content-type") ?? null;
    const name = `${sourceId}.${probe.name}.recorded.${recordingExt(contentType, body)}`;
    writeFileSync(join(dir, name), body);
    writeFileSync(join(dir, `${name}.meta.json`), `${JSON.stringify({
      source: sourceId, probe: probe.name, method: req.method, url: shownUrl, status: res.status, content_type: contentType,
      retrieved: today, recorded_by: `pnpm data:refresh --source ${sourceId} --record-fixture`,
      note: "A real response from the live service, saved as received. Any copy of the key was replaced with REDACTED before saving.",
    }, null, 2)}\n`);
    out.push({ probe: probe.name, status: res.status, saved: join("tools", "refresh", "fixtures", name), message: `saved ${body.length} characters` });
  }
  return out;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  // A time limit and an honest name on every request (data/refresh-settings.yaml, network).
  const network = existsSync(join(root, SETTINGS_FILE)) ? loadSettings(root).network : DEFAULT_NETWORK;
  if (args.includes("--record-fixture")) {
    if (!arg("--source")) {
      console.error("--record-fixture needs --source <id>");
      process.exit(1);
    }
    try {
      // The key comes from the environment or, failing that, from the local keys file
      // (.env.data-keys). It is never typed on the command line.
      const env = { ...process.env };
      const keysFile = join(root, arg("--keys-file") ?? DEFAULT_FILE);
      if (existsSync(keysFile)) {
        for (const e of parseEnvFile(readFileSync(keysFile, "utf8")).entries) if (e.value && !env[e.name]) env[e.name] = e.value;
      }
      const results = await recordFixtures({ root, sourceId: arg("--source"), today: arg("--today") ?? new Date().toISOString().slice(0, 10), fetchImpl: politeFetch(globalThis.fetch, network), env });
      for (const r of results) console.log(`${r.probe}: ${r.saved ? `${r.message} -> ${r.saved}` : r.message}`);
      if (results.some((r) => r.saved)) {
        console.log("\nNext: add a row for each new file to tools/refresh/fixtures/README.md, then write the job's parser against it.");
      }
      process.exit(results.every((r) => r.saved) ? 0 : 1);
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
  }
  const result = await refresh({
    root,
    today: arg("--today") ?? new Date().toISOString().slice(0, 10),
    only: arg("--source"),
    dryRun: args.includes("--dry-run"),
    fetchImpl: politeFetch(globalThis.fetch, network),
    env: process.env,
    loadJob: (path) => import(pathToFileURL(join(root, path)).href),
    autoMergeSwitch: process.env.DATA_AUTO_MERGE ?? "",
  });
  // Say what would happen to the pull request, so a dry run answers "would this have merged?".
  const decision = `## What happens to the pull request\n\n${result.plan.note}\n`;
  const report = `${result.report.trimEnd()}\n\n${decision}`;
  console.log(report);
  if (arg("--report")) writeFileSync(arg("--report"), report);
  // For GitHub Actions: tell later steps whether anything changed and whether a person is needed.
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `changed=${result.changed}\nauto=${result.auto}\nversion=${result.version ?? ""}\nmerge=${result.plan.mode}\n`);
  }
  // The note for the top of the pull request: who has to act, and why.
  if (arg("--plan")) {
    writeFileSync(arg("--plan"), `${JSON.stringify(result.plan, null, 2)}\n`);
  }
  if (!args.includes("--dry-run") && result.changed) {
    console.log("\nNext: pnpm data:build && pnpm data:docs && pnpm test:data");
  }
  // A failed job is reported, not fatal: the other sources still refresh. Use --strict to fail the run.
  if (args.includes("--strict") && result.jobs.some((j) => j.status === "failed")) process.exit(1);
}
