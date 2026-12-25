#!/usr/bin/env node
// A small, hand-run mutation check. For each mistake listed in mutants.mjs it serves a changed
// copy of ONE source file to the tests that cover that file and records whether any test
// fails ("killed") or all still pass ("survived"). The source tree is never modified: the
// changed copy lives in a temporary folder and a test-config plugin swaps it in.
//
//   node tools/mutation/hand-mutants.mjs                 all mutants
//   node tools/mutation/hand-mutants.mjs --only ss-tax   mutants whose id contains "ss-tax"
//   node tools/mutation/hand-mutants.mjs --list          list them and exit
//   node tools/mutation/hand-mutants.mjs --json out.json also write the results as JSON
//
// It is not part of CI and takes a few minutes (about six seconds a mutant). The fuller,
// automatic tool is Stryker (`pnpm test:mutation`); this one is the quick, readable check.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MUTANTS, TESTS } from "./mutants.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CONFIG = "tools/mutation/vitest.mutants.config.js";
const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

/** Apply one mutant to the text of its file. Throws when the text to find is not where it should be. */
export function applyMutant(text, m) {
  const parts = text.split(m.find);
  const count = parts.length - 1;
  if (count === 0) throw new Error(`${m.id}: the text to find is not in ${m.file}. The code changed; update the mutant.`);
  const nth = m.nth ?? 1;
  if (!m.nth && count !== 1) throw new Error(`${m.id}: the text to find occurs ${count} times in ${m.file}. Add nth.`);
  if (nth > count) throw new Error(`${m.id}: nth is ${nth} but the text occurs ${count} times in ${m.file}.`);
  return parts.slice(0, nth).join(m.find) + m.replace + parts.slice(nth).join(m.find);
}

function runTests(testFiles, env = {}) {
  const existing = testFiles.filter((f) => existsSync(join(ROOT, f)));
  const r = spawnSync("pnpm", ["-s", "vitest", "run", "--root", ".", "--config", CONFIG, "--reporter", "dot", ...existing], {
    cwd: ROOT, env: { ...process.env, ...env }, encoding: "utf8",
  });
  return { passed: r.status === 0, output: `${r.stdout}\n${r.stderr}` };
}

function main() {
  const only = arg("--only");
  const chosen = MUTANTS.filter((m) => !only || m.id.includes(only));
  if (args.includes("--list")) {
    for (const m of chosen) console.log(`${m.id.padEnd(34)} ${m.file}: ${m.mistake}`);
    return;
  }
  const ids = new Set();
  for (const m of MUTANTS) {
    if (ids.has(m.id)) throw new Error(`duplicate mutant id ${m.id}`);
    ids.add(m.id);
  }
  // 1. The tests must pass on the real code, or "killed" would mean nothing.
  const files = [...new Set(chosen.map((m) => m.file))];
  for (const f of files) {
    const base = runTests(TESTS[f]);
    if (!base.passed) {
      console.error(`The tests for ${f} fail on the unchanged code. Fix that first.\n${base.output.slice(-2000)}`);
      process.exit(2);
    }
    console.log(`Unchanged ${f}: its tests pass.`);
  }
  // 2. One mutant at a time.
  const tmp = mkdtempSync(join(tmpdir(), "hand-mutants-"));
  const results = [];
  try {
    for (const m of chosen) {
      const target = join(ROOT, m.file);
      const copy = join(tmp, `${m.id}.js`);
      const marker = join(tmp, `${m.id}.served`);
      writeFileSync(copy, applyMutant(readFileSync(target, "utf8"), m));
      const r = runTests(TESTS[m.file], { HAND_MUTANT_TARGET: target, HAND_MUTANT_SOURCE: copy, HAND_MUTANT_MARKER: marker });
      // If the plugin never served the copy, the run tested the real code and proves nothing.
      const status = !existsSync(marker) ? "NOT APPLIED" : r.passed ? "survived" : "killed";
      results.push({ id: m.id, file: m.file, mistake: m.mistake, status });
      console.log(`${status.padEnd(11)} ${m.id}: ${m.mistake}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const count = (s) => results.filter((r) => r.status === s).length;
  console.log(`\n${results.length} mutants: ${count("killed")} killed, ${count("survived")} survived, ${count("NOT APPLIED")} not applied.`);
  if (arg("--json")) writeFileSync(arg("--json"), `${JSON.stringify(results, null, 2)}\n`);
  if (count("NOT APPLIED")) process.exit(3);
  process.exit(count("survived") ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
