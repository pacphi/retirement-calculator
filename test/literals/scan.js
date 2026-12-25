// Finds numbers written directly in the engine's code (src/finance), for the check that keeps
// new rule figures out of code and in the registry. Not a parser: it strips comments and
// strings line by line, which is enough for this code base and easy to read.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Numbers that are arithmetic, not rules: nothing, one, a pair or a half-split, months in a
// year, and per cent.
export const STRUCTURAL = new Set(["0", "1", "2", "12", "100"]);

// Files that are allowed to hold numbers by design.
//   ruleConstants.js  the one place rule figures wait for a registry record (issue #111)
export const EXEMPT_FILES = new Set(["ruleConstants.js"]);

export function engineFiles(dir, root = dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...engineFiles(path, root));
    else if (/\.js$/.test(name) && !/\.test\.js$/.test(name) && !EXEMPT_FILES.has(relative(root, path))) out.push(path);
  }
  return out;
}

/** Numbers in one file's code: [{ line, text, numbers: ["0.85", ...] }]. */
export function literalsIn(source) {
  const found = [];
  let inBlock = false;
  source.split("\n").forEach((raw, i) => {
    let line = raw;
    if (inBlock) {
      if (!line.includes("*/")) return;
      inBlock = false;
      line = line.slice(line.indexOf("*/") + 2);
    }
    line = line.replace(/\/\*.*?\*\//g, "");
    if (line.includes("/*")) {
      inBlock = true;
      line = line.slice(0, line.indexOf("/*"));
    }
    line = line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""').replace(/\/\/.*$/, "");
    const numbers = [...line.matchAll(/(?<![\w.$])(\d+\.?\d*(?:e-?\d+)?)(?![\w$])/g)].map((m) => m[1]).filter((n) => !STRUCTURAL.has(n));
    if (numbers.length) found.push({ line: i + 1, text: raw.trim(), numbers });
  });
  return found;
}

/** { "pension.js": { "55": 3, "65": 2 }, ... } for every engine file that holds a number. */
export function literalCounts(dir) {
  const counts = {};
  for (const path of engineFiles(dir)) {
    const tally = {};
    for (const hit of literalsIn(readFileSync(path, "utf8"))) for (const n of hit.numbers) tally[n] = (tally[n] ?? 0) + 1;
    if (Object.keys(tally).length) counts[relative(dir, path)] = Object.fromEntries(Object.entries(tally).sort(([a], [b]) => Number(a) - Number(b) || a.localeCompare(b)));
  }
  return counts;
}
