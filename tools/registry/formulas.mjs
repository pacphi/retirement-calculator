// Formula registry: one record per calculation the app performs (data/formulas/*.yaml).
//
// A record says, in plain words, what the calculation does, which code does it, which
// registry numbers it reads, where the rule comes from (or that it is this project's own
// choice), what is NOT modeled, how it is tested, and whether an outside referee agrees.
// This module loads and validates the records. docs.mjs turns them into
// docs/data/formulas.md ("How we calculate").

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import YAML from "yaml";

// rule:       an outside rule (law, regulation, plan document). Needs rule_source.
// method:     arithmetic or an algorithm of our own with no outside rule. Needs rationale.
// assumption: a modeling choice. Needs rationale.
export const BASIS = ["rule", "method", "assumption"];

// run:         an outside referee's answers are stored and the code is tested against them.
// partly-run:  some of the calculation is refereed; the note says which part is not.
// not-run:     a referee exists but has not been run. The note says why.
// none-exists: nothing outside can check this (a user input, a display step, our own choice).
export const REFEREE_STATUS = ["run", "partly-run", "not-run", "none-exists"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;
const isDate = (s) => typeof s === "string" && DATE_RE.test(s) && !Number.isNaN(Date.parse(s));
const isText = (s) => typeof s === "string" && s.trim().length > 0;
const isTextList = (v) => Array.isArray(v) && v.every(isText);

/** Read every formula record. Returns { formulas: {id: record}, errors }. */
export function loadFormulas(dataDir) {
  const root = join(dataDir, "formulas");
  const formulas = {};
  const errors = [];
  if (!existsSync(root)) return { formulas, errors };
  for (const name of readdirSync(root).sort()) {
    if (!/\.ya?ml$/.test(name)) continue;
    const file = join(root, name);
    const rel = relative(dataDir, file);
    const rec = YAML.parse(readFileSync(file, "utf8"));
    if (!rec || typeof rec !== "object" || !rec.id) {
      errors.push(`${rel}: a formula file must be a map with an id`);
      continue;
    }
    if (formulas[rec.id]) errors.push(`${rel}: duplicate formula id "${rec.id}"`);
    if (name !== `${rec.id}.yaml`) errors.push(`${rel}: file name must match the id (${rec.id}.yaml)`);
    formulas[rec.id] = { ...rec, file: rel };
  }
  return { formulas, errors };
}

/** Does `source` (the text of a JS module) export `name`? */
export function exportsName(source, name) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`export\\s+(?:async\\s+)?(?:function\\*?|const|let|var|class)\\s+${n}\\b`).test(source)) return true;
  // export { a, b as c }
  for (const m of source.matchAll(/export\s*\{([^}]*)\}/g)) {
    const names = m[1].split(",").map((part) => part.trim().split(/\s+as\s+/).pop());
    if (names.includes(name)) return true;
  }
  return false;
}

/**
 * Validate one formula record.
 * @param {string} id
 * @param {object} rec
 * @param {{ paramIds: Set<string>, sourceIds: Set<string>, rootDir: string, readFile?: (rel: string) => string|null }} ctx
 *   `readFile` returns a repo file's text, or null when it does not exist (injected for tests).
 * @returns {string[]} error strings (empty when valid)
 */
export function validateFormula(id, rec, ctx) {
  const e = [];
  const err = (m) => e.push(`formula ${id}: ${m}`);
  const read = ctx.readFile ?? ((rel) => {
    const p = join(ctx.rootDir, rel);
    return existsSync(p) ? readFileSync(p, "utf8") : null;
  });

  if (!ID_RE.test(id)) err("id must be lower-case words joined by . _ or -");
  for (const k of ["name", "statement"]) if (!isText(rec[k])) err(`${k} is required`);
  if (!isTextList(rec.inputs)) err("inputs must be a list of plain-language inputs (it may be empty)");
  if (!isTextList(rec.simplifications) || rec.simplifications.length === 0) {
    err("simplifications must list at least one thing that is not modeled");
  }

  // code: files and exported names must exist, so the record cannot drift from the code.
  if (!Array.isArray(rec.code) || rec.code.length === 0) err("code must list at least one file");
  else {
    for (const c of rec.code) {
      if (!c || !isText(c.file) || !isTextList(c.exports) || c.exports.length === 0) {
        err("each code entry needs a file and a list of exported names");
        continue;
      }
      const src = read(c.file);
      if (src == null) { err(`code file ${c.file} does not exist`); continue; }
      for (const name of c.exports) if (!exportsName(src, name)) err(`${c.file} does not export "${name}"`);
    }
  }

  // parameters: every id must be in the registry.
  if (!Array.isArray(rec.parameters)) err("parameters must be a list of registry ids (it may be empty)");
  else for (const p of rec.parameters) if (!ctx.paramIds.has(p)) err(`parameter "${p}" is not in the registry`);

  // basis: a rule names its source; anything else says why.
  if (!BASIS.includes(rec.basis)) err(`basis must be one of ${BASIS.join(", ")}`);
  if (rec.basis === "rule") {
    const s = rec.rule_source;
    if (!s || typeof s !== "object" || (!s.id && !s.url)) err("basis \"rule\" requires rule_source with an id (a file under data/sources) or a url");
    else {
      if (s.id && !ctx.sourceIds.has(s.id)) err(`rule_source.id "${s.id}" has no file under data/sources`);
      if (s.url != null && !/^https:\/\//.test(s.url)) err("rule_source.url must be an https URL");
    }
  } else if (BASIS.includes(rec.basis) && !isText(rec.rationale)) {
    err(`basis "${rec.basis}" requires a rationale`);
  }

  // tests and referee files must exist.
  if (!isTextList(rec.tests) || rec.tests.length === 0) err("tests must list at least one test file");
  else for (const t of rec.tests) if (read(t) == null) err(`test file ${t} does not exist`);

  const r = rec.referee;
  if (!r || typeof r !== "object") err("referee is required (use status: none-exists when nothing can referee it)");
  else {
    if (!REFEREE_STATUS.includes(r.status)) err(`referee.status must be one of ${REFEREE_STATUS.join(", ")}`);
    if (!isText(r.note)) err("referee.note is required: say what was compared, or why nothing was");
    if (["run", "partly-run"].includes(r.status)) {
      if (!isText(r.name)) err("a referee that was run needs a name");
      for (const k of ["vectors", "test"]) {
        if (!isText(r[k])) err(`a referee that was run needs referee.${k}`);
        else if (read(r[k]) == null) err(`referee.${k} file ${r[k]} does not exist`);
      }
    }
    if (r.status === "not-run" && !isText(r.name)) err("a referee that was not run still needs a name");
  }

  // verification: a date only with a statement of what was checked.
  if (rec.last_verified != null && !isDate(rec.last_verified)) err("last_verified must be a date or null");
  if (rec.last_verified != null && !isText(rec.verified_how)) err("a verified formula must say how in verified_how");
  if (rec.last_verified == null && rec.verified_how != null) err("verified_how without last_verified: give the date or remove it");

  if (!Array.isArray(rec.known_issues)) err("known_issues must be a list (it may be empty)");
  else for (const k of rec.known_issues) if (!k || !isText(k.summary)) err("each known issue needs a summary");
  return e;
}

/** Validate every record. `registry` is the object buildRegistry() returns. */
export function validateFormulas(formulas, registry, rootDir, readFile) {
  const ctx = {
    paramIds: new Set(Object.keys(registry.params)),
    sourceIds: new Set(Object.keys(registry.sources)),
    rootDir,
    readFile,
  };
  return Object.entries(formulas).flatMap(([id, rec]) => validateFormula(id, rec, ctx));
}
