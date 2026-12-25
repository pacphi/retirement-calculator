#!/usr/bin/env node
// Load the maintainer's API keys into GitHub Actions secrets, in bulk, from a local file.
//
//   pnpm data:secrets                      load every key in .env.data-keys into this repo's secrets
//   pnpm data:secrets -- --dry-run         show what would be loaded (names only, never values)
//   pnpm data:secrets -- --check           compare the keys the project names with the secrets on GitHub
//   pnpm data:secrets -- --only BLS_API_KEY,BEA_API_KEY
//   pnpm data:secrets -- --file ~/keys/nest.data-keys --repo pacphi/retirement-calculator
//   pnpm data:secrets -- --write-example   regenerate .env.data-keys.example from data/sources
//
// What it will and will not do:
//   - The list of allowed names comes from data/sources/*.yaml (auth.env). A name that no source
//     declares is refused, so a typo cannot create a stray secret.
//   - A value is handed to the GitHub CLI on standard input. It is never put on a command line,
//     never printed and never written anywhere by this script.
//   - It refuses to read a keys file that git tracks or that other users on the machine can read.
//   - The app in the browser needs none of these. Keys are only for the refresh jobs.
//
// How to get each key: docs/data/keys.md (generated from the same source files).

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSources } from "../registry/lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DEFAULT_FILE = ".env.data-keys";
export const EXAMPLE_FILE = ".env.data-keys.example";

// Secrets the workflows use that are not a data source's key. Optional; see docs/data-operations.md.
export const WORKFLOW_SECRETS = [
  {
    name: "DATA_REFRESH_TOKEN",
    optional: true,
    purpose: "A GitHub App token or personal access token for the refresh workflow to open its pull request with. GitHub holds the CI checks of a pull request opened with the built-in token until a person approves them; with this token they start by themselves. Without it the workflow uses the built-in token and runs the tests itself before it opens the pull request.",
    // GitHub's own page on this behaviour (read 2026-12-25).
    signupUrl: "https://docs.github.com/actions/using-workflows/triggering-a-workflow",
    renewal: "On the expiry date you choose when you create it.",
  },
];

/**
 * Every secret name the project declares, with what it is for.
 * @returns {Array<{ name, sources: string[], services: string[], priority, signupUrl, renewal, unlocks, optional, workflow }>}
 */
export function declaredSecrets(sources) {
  const byName = new Map();
  for (const s of Object.values(sources)) {
    if (!s.auth || s.auth.type === "none" || !s.auth.env) continue;
    const cur = byName.get(s.auth.env) ?? {
      name: s.auth.env, sources: [], services: [], priority: "later", signupUrl: s.signup?.url ?? null,
      renewal: s.signup?.renewal ?? s.auth.renewal ?? null, unlocks: s.signup?.unlocks ?? null, optional: true, workflow: false,
    };
    cur.sources.push(s.id);
    cur.services.push(`${s.publisher}: ${s.name}`);
    if (s.signup?.priority === "first") { cur.priority = "first"; cur.optional = false; }
    byName.set(s.auth.env, cur);
  }
  const out = [...byName.values()].sort((a, b) => (a.priority === b.priority ? a.name.localeCompare(b.name) : a.priority === "first" ? -1 : 1));
  for (const w of WORKFLOW_SECRETS) {
    out.push({ name: w.name, sources: [], services: ["GitHub (workflow token)"], priority: "later", signupUrl: w.signupUrl, renewal: w.renewal, unlocks: w.purpose, optional: true, workflow: true });
  }
  return out;
}

/**
 * Parse a dotenv-style file: NAME=value, one per line. `export NAME=value`, blank lines and
 * # comments are allowed; matching quotes around a value are removed. Nothing is expanded.
 * @returns {{ entries: Array<{ name: string, value: string, line: number }>, errors: string[] }}
 */
export function parseEnvFile(text) {
  const entries = [];
  const errors = [];
  const seen = new Set();
  String(text).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) { errors.push(`line ${i + 1}: not NAME=value`); return; }
    let value = m[2].trim();
    const q = /^(["'])(.*)\1$/.exec(value);
    if (q) value = q[2];
    else value = value.replace(/\s+#.*$/, "");
    if (seen.has(m[1])) { errors.push(`line ${i + 1}: ${m[1]} appears twice`); return; }
    seen.add(m[1]);
    entries.push({ name: m[1], value, line: i + 1 });
  });
  return { entries, errors };
}

/**
 * Decide what to load. Pure.
 * @returns {{ toSet: string[], empty: string[], unknown: string[], notInFile: string[], errors: string[] }}
 */
export function planSecrets({ entries, declared, only = null }) {
  const known = new Set(declared.map((d) => d.name));
  const errors = [];
  const unknown = entries.filter((e) => !known.has(e.name)).map((e) => e.name);
  if (unknown.length) errors.push(`not declared by any source under data/sources: ${unknown.join(", ")}. Fix the name, or add the source record first.`);
  if (only) {
    const bad = only.filter((n) => !known.has(n));
    if (bad.length) errors.push(`--only names a secret the project does not declare: ${bad.join(", ")}`);
  }
  const wanted = (n) => !only || only.includes(n);
  const withValue = entries.filter((e) => known.has(e.name) && e.value !== "");
  const toSet = withValue.filter((e) => wanted(e.name)).map((e) => e.name);
  const empty = entries.filter((e) => known.has(e.name) && e.value === "").map((e) => e.name);
  const inFile = new Set(withValue.map((e) => e.name));
  const notInFile = declared.map((d) => d.name).filter((n) => !inFile.has(n));
  if (only) for (const n of only) if (known.has(n) && !inFile.has(n)) errors.push(`${n} has no value in the keys file`);
  return { toSet, empty, unknown, notInFile, errors };
}

/**
 * Is it safe to read this keys file? Pure: the facts are passed in.
 * @param {{ path: string, tracked: boolean, mode: number, platform?: string }} f
 * @returns {string[]} reasons to refuse (empty when safe)
 */
export function fileProblems({ path, tracked, mode, platform = process.platform }) {
  const out = [];
  if (tracked) out.push(`${path} is tracked by git. Keys must never be committed. Run: git rm --cached ${path}   (then rotate any key that was pushed)`);
  // File modes mean nothing on Windows; there the file's own permissions apply.
  if (platform !== "win32" && (mode & 0o044)) out.push(`${path} can be read by other users on this machine. Run: chmod 600 ${path}`);
  return out;
}

/** owner/repo from a git remote address, or null. */
export function repoFromRemote(url) {
  const m = /github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\s*$/.exec(String(url ?? ""));
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Secret names from `gh secret list` output (JSON when available, else the first column). */
export function parseSecretList(stdout) {
  const t = String(stdout ?? "").trim();
  if (!t) return [];
  if (t.startsWith("[")) return JSON.parse(t).map((s) => s.name);
  return t.split(/\r?\n/).map((l) => l.split(/\s+/)[0]).filter((n) => /^[A-Z_][A-Z0-9_]*$/.test(n));
}

/** The example file, generated from the source records. No value is ever in it. */
export function exampleFile(declared) {
  const lines = [
    "# Keys for the data refresh jobs. Copy this file to .env.data-keys, fill in the keys you have,",
    "# then run:  chmod 600 .env.data-keys && pnpm data:secrets",
    "#",
    "# The app in the browser needs NONE of these. They are only for the maintainer's refresh jobs.",
    "# .env.data-keys is ignored by git. Never commit a key. Leave a line empty to skip that key.",
    "# How to get each key, step by step: docs/data/keys.md",
    "#",
    "# Generated by `pnpm data:secrets -- --write-example` from data/sources. Do not edit by hand.",
    "",
  ];
  for (const d of declared) {
    lines.push(`# ${d.services.join("; ")}`);
    lines.push(`#   ${d.priority === "first" ? "Register this one first." : "Optional. Nothing depends on it yet."}`);
    if (d.signupUrl) lines.push(`#   ${d.workflow ? "Read first" : "Get it at"}: ${d.signupUrl}`);
    if (d.renewal) lines.push(`#   Renewal: ${String(d.renewal).replace(/\s+/g, " ")}`);
    lines.push(`${d.name}=`, "");
  }
  return lines.join("\n");
}

/**
 * Do the work. Everything outside (running commands, reading the file, file facts) is passed
 * in, so tests never touch the real GitHub CLI.
 * @returns {{ ok: boolean, lines: string[] }} `lines` is everything to print. It never holds a value.
 */
export function loadSecrets({ declared, fileText, filePath, tracked, mode, platform, repo, only = null, dryRun = false, run }) {
  const lines = [];
  const problems = fileProblems({ path: filePath, tracked, mode, platform });
  if (problems.length) return { ok: false, lines: ["Refusing to read the keys file:", ...problems.map((p) => `  ${p}`)] };
  const { entries, errors: parseErrors } = parseEnvFile(fileText);
  if (parseErrors.length) return { ok: false, lines: [`Cannot read ${filePath}:`, ...parseErrors.map((e) => `  ${e}`)] };
  const plan = planSecrets({ entries, declared, only });
  if (plan.errors.length) return { ok: false, lines: ["Nothing was loaded:", ...plan.errors.map((e) => `  ${e}`)] };
  if (!repo) return { ok: false, lines: ["Cannot tell which repository to load into. Pass --repo owner/name."] };

  const info = new Map(declared.map((d) => [d.name, d]));
  const value = new Map(entries.map((e) => [e.name, e.value]));
  lines.push(`${dryRun ? "Would load" : "Loading"} ${plan.toSet.length} secret${plan.toSet.length === 1 ? "" : "s"} into ${repo}:`);
  let ok = true;
  for (const name of plan.toSet) {
    const d = info.get(name);
    const what = d.workflow ? "used by the refresh workflow" : `unlocks ${d.sources.join(", ")}`;
    if (dryRun) { lines.push(`  ${name}  (${what})`); continue; }
    const res = run("gh", ["secret", "set", name, "--repo", repo], { input: value.get(name) });
    if (res.status === 0) lines.push(`  ${name}  set  (${what})`);
    else {
      ok = false;
      // The CLI's own message cannot contain the value (it was sent on standard input), but
      // strip it anyway in case a future version echoes its input.
      const msg = String(res.stderr ?? "").split(value.get(name)).join("***").trim().split(/\r?\n/)[0] ?? "";
      lines.push(`  ${name}  FAILED: ${msg || `gh exited with ${res.status}`}`);
    }
  }
  const skipped = plan.notInFile.filter((n) => !only || only.includes(n));
  if (skipped.length) {
    lines.push("", "Not set (no value in the keys file):");
    for (const n of skipped) {
      const d = info.get(n);
      lines.push(`  ${n}  ${d.priority === "first" ? "REGISTER FIRST" : "optional"}${d.signupUrl ? `  ${d.signupUrl}` : ""}`);
    }
  }
  return { ok, lines };
}

/** Compare what the project declares with what the repository has. */
export function checkSecrets({ declared, repo, run }) {
  if (!repo) return { ok: false, lines: ["Cannot tell which repository to check. Pass --repo owner/name."] };
  let res = run("gh", ["secret", "list", "--repo", repo, "--json", "name"], {});
  if (res.status !== 0) res = run("gh", ["secret", "list", "--repo", repo], {});
  if (res.status !== 0) return { ok: false, lines: [`Could not list secrets on ${repo}: ${String(res.stderr ?? "").trim().split(/\r?\n/)[0]}`] };
  const have = new Set(parseSecretList(res.stdout));
  const lines = [`Secrets on ${repo}, against the keys the project names:`];
  let missingFirst = 0;
  for (const d of declared) {
    const present = have.has(d.name);
    if (!present && d.priority === "first") missingFirst++;
    lines.push(`  ${present ? "set    " : "MISSING"}  ${d.name}  ${d.priority === "first" ? "(register first)" : "(optional)"}`);
  }
  const extra = [...have].filter((n) => !declared.some((d) => d.name === n));
  if (extra.length) lines.push("", `On GitHub but not named by any source (not touched): ${extra.join(", ")}`);
  lines.push("", missingFirst ? `${missingFirst} key${missingFirst === 1 ? "" : "s"} to register first ${missingFirst === 1 ? "is" : "are"} missing. Steps: docs/data/keys.md` : "Every key marked \"register first\" is set.");
  return { ok: missingFirst === 0, lines };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2).filter((a) => a !== "--");
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const run = (cmd, a, { input } = {}) => spawnSync(cmd, a, { input, encoding: "utf8" });
  const declared = declaredSecrets(loadSources(join(ROOT, "data")).sources);

  if (args.includes("--write-example")) {
    writeFileSync(join(ROOT, EXAMPLE_FILE), exampleFile(declared));
    console.log(`Wrote ${EXAMPLE_FILE} (${declared.length} names, no values).`);
    process.exit(0);
  }
  const repo = arg("--repo") ?? repoFromRemote(run("git", ["-C", ROOT, "remote", "get-url", "origin"]).stdout);
  if (args.includes("--check")) {
    const { ok, lines } = checkSecrets({ declared, repo, run });
    console.log(lines.join("\n"));
    process.exit(ok ? 0 : 1);
  }
  const filePath = resolve(ROOT, (arg("--file") ?? DEFAULT_FILE).replace(/^~(?=\/)/, process.env.HOME ?? "~"));
  if (!existsSync(filePath)) {
    console.error(`No keys file at ${filePath}.\nCopy ${EXAMPLE_FILE} to ${DEFAULT_FILE}, fill in your keys, then run: chmod 600 ${DEFAULT_FILE} && pnpm data:secrets\nHow to get each key: docs/data/keys.md`);
    process.exit(1);
  }
  const tracked = run("git", ["-C", dirname(filePath), "ls-files", "--error-unmatch", filePath]).status === 0;
  const { ok, lines } = loadSecrets({
    declared, fileText: readFileSync(filePath, "utf8"), filePath, tracked, mode: statSync(filePath).mode, repo,
    only: arg("--only") ? arg("--only").split(",").map((s) => s.trim()).filter(Boolean) : null,
    dryRun: args.includes("--dry-run"), run,
  });
  console.log(lines.join("\n"));
  process.exit(ok ? 0 : 1);
}
