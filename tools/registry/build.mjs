#!/usr/bin/env node
// Build src/data/params.generated.json from data/params/**/*.yaml.
//
//   node tools/registry/build.mjs            write the file
//   node tools/registry/build.mjs --check    exit 1 if the committed file is out of date
//   node tools/registry/build.mjs --freeze   also copy it to test/fixtures/params.frozen.json
//
// The frozen copy is what the logic tests run against (see vite.config.js), so a
// data refresh can never break a formula test. Re-freeze on purpose, in the same
// change that re-baselines the golden tests.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRegistry, serialize } from "./lib.mjs";
import { loadFormulas, validateFormulas } from "./formulas.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dataDir = join(root, "data");
const outFile = join(root, "src", "data", "params.generated.json");
const frozenFile = join(root, "test", "fixtures", "params.frozen.json");

const args = new Set(process.argv.slice(2));

let registry;
try {
  registry = buildRegistry(dataDir);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
// Formula records (data/formulas) are validated on every build: their code paths, exported
// names and parameter ids must exist, so "how we calculate" cannot drift from the code.
const { formulas, errors: formulaLoadErrors } = loadFormulas(dataDir);
const formulaErrors = [...formulaLoadErrors, ...validateFormulas(formulas, registry, root)];
if (formulaErrors.length) {
  console.error(`Formula registry is invalid:\n  ${formulaErrors.join("\n  ")}`);
  process.exit(1);
}
const formulaCount = Object.keys(formulas).length;

const text = serialize(registry);
const count = Object.keys(registry.params).length;

if (args.has("--check")) {
  const current = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  if (current !== text) {
    console.error("src/data/params.generated.json is out of date. Run: pnpm data:build");
    process.exit(1);
  }
  console.log(`Registry OK: ${count} parameters, ${formulaCount} formula records, data version ${registry.dataVersion} (${registry.contentHash}).`);
} else {
  writeFileSync(outFile, text);
  console.log(`Wrote ${count} parameters, data version ${registry.dataVersion} (${registry.contentHash}). ${formulaCount} formula records are valid.`);
  if (args.has("--freeze")) {
    writeFileSync(frozenFile, text);
    console.log("Froze the same data for logic tests: test/fixtures/params.frozen.json");
  }
}
