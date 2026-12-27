// Parameter registry tooling: load the YAML sources under data/params, validate
// them, and build the single JSON file the app imports. No network access here.
//
// A parameter file is a YAML map of `id -> record`. See data/README.md for the
// field reference. The build output is deterministic (sorted ids, stable JSON)
// so `--check` can prove the committed file matches its sources.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { createHash } from "node:crypto";
import YAML from "yaml";

export const TIERS = ["A", "B", "C", "D"];
export const TIER_LABELS = {
  A: "Automatic (official data series)",
  B: "Fetch and review (yearly official release)",
  C: "Curated (rules read from handbooks, statutes and treaties)",
  D: "Assumption (a modeling choice, not a fact)",
};
export const CONFIDENCE = ["law", "official", "plan-rule", "estimate", "assumption", "placeholder"];
export const INDEXATION = ["none", "cpi", "wage", "statute", "n/a"];
export const CADENCE = ["daily", "monthly", "quarterly", "twice-yearly", "yearly", "on-law-change", "ad-hoc"];
export const SOURCE_KINDS = ["api", "web-page", "file", "manual"];
// verified:   a person or agent read the source and compared it with the registry on `checked`.
// documented: the link and facts are recorded but were not re-read on a known date.
// For a source with a fetch job, `job_status` says how far the job itself has been proven.
export const SOURCE_STATUS = ["verified", "documented"];
export const BOUNDS_BASIS = ["derived", "judgment"];
export const JOB_STATUS = ["live-tested", "fixture-tested", "untested"];
// content: the page watch reads the page and compares it with last time (the default).
// manual:  a program cannot read it; a person does, by the source's review dates.
export const WATCH_MODES = ["content", "manual"];
export const AUTH_TYPES = ["none", "api-key", "token"];
// How a value was compared with its source (the optional `evidence` block on a parameter).
// "raw-page" and "api-response" mean the publisher's own bytes were read; "summary-tool" means
// a tool returned a summary with quotes from a stored copy; "screenshot" means a person's capture.
export const EVIDENCE_METHODS = ["raw-page", "api-response", "screenshot", "summary-tool"];
export const EVIDENCE_METHOD_WORDS = {
  "raw-page": "read at the page",
  "api-response": "read from the service's reply",
  screenshot: "read from a screenshot",
  "summary-tool": "read through a summary tool",
};
const EVIDENCE_QUOTE_MAX = 300;

/**
 * The "Last verified" cell on the parameters page, from a BUILT record: the date, with how the
 * value was read when the record says so. A record without evidence shows the date alone.
 */
export const verifiedCell = (built) => {
  if (!built.lastVerified) return "not verified";
  return built.evidence ? `${built.lastVerified}<br>${EVIDENCE_METHOD_WORDS[built.evidence.method]}` : built.lastVerified;
};
// first: the owner registers this key now.  later: optional, nothing depends on it yet.
export const SIGNUP_PRIORITY = ["first", "later"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;

const walk = (dir) =>
  readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) return walk(p);
      return /\.ya?ml$/.test(name) ? [p] : [];
    });

/** Read data/meta.yaml: { data_version, base_year, released }. */
export function loadMeta(dataDir) {
  const meta = YAML.parse(readFileSync(join(dataDir, "meta.yaml"), "utf8"));
  return meta;
}

/** Read every parameter file. Returns { params: {id: record}, files: {id: relPath} }. */
export function loadParams(dataDir) {
  const root = join(dataDir, "params");
  const params = {};
  const files = {};
  const errors = [];
  for (const file of walk(root)) {
    const rel = relative(dataDir, file);
    const doc = YAML.parse(readFileSync(file, "utf8"));
    if (doc == null) continue;
    if (typeof doc !== "object" || Array.isArray(doc)) {
      errors.push(`${rel}: top level must be a map of parameter ids`);
      continue;
    }
    for (const [id, rec] of Object.entries(doc)) {
      if (params[id]) errors.push(`${rel}: duplicate id "${id}" (also in ${files[id]})`);
      params[id] = rec;
      files[id] = rel;
    }
  }
  return { params, files, errors };
}

/** Read every source record under data/sources. Returns { sources: {id: record}, errors }. */
export function loadSources(dataDir) {
  const root = join(dataDir, "sources");
  const sources = {};
  const errors = [];
  for (const file of walk(root)) {
    const rel = relative(dataDir, file);
    const rec = YAML.parse(readFileSync(file, "utf8"));
    if (!rec || typeof rec !== "object" || !rec.id) {
      errors.push(`${rel}: a source file must be a map with an id`);
      continue;
    }
    if (sources[rec.id]) errors.push(`${rel}: duplicate source id "${rec.id}"`);
    if (rel !== join("sources", `${rec.id}.yaml`)) errors.push(`${rel}: file name must match the id (${rec.id}.yaml)`);
    sources[rec.id] = { ...rec, file: rel };
  }
  return { sources, errors };
}

/** Validate one source record. Returns a list of error strings. */
export function validateSource(id, rec) {
  const e = [];
  const err = (m) => e.push(`source ${id}: ${m}`);
  for (const k of ["publisher", "name", "terms", "release_timing", "checked_how", "prompt"]) {
    if (!rec[k] || typeof rec[k] !== "string") err(`${k} is required`);
  }
  if (!SOURCE_KINDS.includes(rec.kind)) err(`kind must be one of ${SOURCE_KINDS.join(", ")}`);
  if (!/^https:\/\//.test(rec.url || "")) err("url must be an https URL");
  for (const k of ["docs", "endpoint"]) {
    if (rec[k] != null && !/^https:\/\//.test(rec[k])) err(`${k} must be an https URL or null`);
  }
  if (rec.kind === "api" && !rec.endpoint) err("an api source needs an endpoint");
  if (rec.kind === "api" && !rec.docs) err("an api source needs a docs link");
  if (!TIERS.includes(rec.tier)) err(`tier must be one of ${TIERS.join(", ")}`);
  if (!CADENCE.includes(rec.cadence)) err(`cadence must be one of ${CADENCE.join(", ")}`);
  if (!SOURCE_STATUS.includes(rec.status)) err(`status must be one of ${SOURCE_STATUS.join(", ")}`);
  if (rec.status === "verified" && !isDate(rec.checked)) err("a verified source needs a checked date");
  if (rec.checked != null && !isDate(rec.checked)) err("checked must be a date or null");
  if (!rec.auth || !AUTH_TYPES.includes(rec.auth.type)) err(`auth.type must be one of ${AUTH_TYPES.join(", ")}`);
  else if (rec.auth.type !== "none" && !/^[A-Z][A-Z0-9_]*$/.test(rec.auth.env || "")) {
    err("auth.env must name the secret that holds the key (for example BLS_API_KEY)");
  }
  if (rec.job != null) {
    if (typeof rec.job !== "string") err("job must be a path or null");
    if (!JOB_STATUS.includes(rec.job_status)) err(`a source with a job needs job_status: ${JOB_STATUS.join(" | ")}`);
    // "live-tested" is a claim about something that happened, so it must say when and where:
    // the date, the address of the run, and what the job did in it.
    const run = rec.job_live_run;
    if (rec.job_status === "live-tested") {
      if (!run || typeof run !== "object") err("job_status: live-tested needs job_live_run: { date, run, result } (the run that proved it)");
      else {
        if (!isDate(run.date)) err("job_live_run.date must be a date (YYYY-MM-DD)");
        if (typeof run.run !== "string" || !/^https:\/\//.test(run.run)) err("job_live_run.run must be the https address of the run");
        if (typeof run.result !== "string" || run.result.trim().length < 10) err("job_live_run.result must say what the job did in that run");
        for (const k of Object.keys(run)) if (!["date", "run", "result"].includes(k)) err(`job_live_run.${k} is not a known field`);
      }
    } else if (run != null) err("job_live_run is only for a source whose job_status is live-tested");
  } else if (rec.job_live_run != null) err("job_live_run is only for a source with a job");
  // Page watch (tools/refresh/watch.mjs). `watch: manual` means a program cannot read the page
  // (the site refuses it) and a person does; it must say why and when that was seen.
  // `watch_url` is the address to watch when `url` is a dated page that will never change.
  if (rec.watch != null && !WATCH_MODES.includes(rec.watch)) err(`watch must be one of ${WATCH_MODES.join(", ")} (or left out, which means content)`);
  if (rec.watch === "manual" && (typeof rec.watch_reason !== "string" || rec.watch_reason.trim().length < 20)) {
    err("watch: manual needs a watch_reason: what happened when a program tried to read the page, and on which date");
  }
  if (rec.watch_reason != null && rec.watch !== "manual") err("watch_reason is only for a source with watch: manual");
  if (rec.watch_url != null && !/^https:\/\//.test(rec.watch_url)) err("watch_url must be an https URL or left out");
  if (rec.watch_url != null && rec.kind === "api") err("watch_url is for pages and files; an api source is exercised by its job");
  // A cross-check: a second place the same figures can be read. The job reads it and the
  // framework refuses a value the two do not agree on (tools/refresh/run.mjs).
  if (rec.cross_check != null) {
    const c = rec.cross_check;
    if (!c || typeof c !== "object" || Array.isArray(c)) err("cross_check must be a map (what, url, tolerance_pct)");
    else {
      if (!c.what || typeof c.what !== "string") err("cross_check.what must say what the second source is");
      if (!/^https:\/\//.test(c.url || "")) err("cross_check.url must be an https URL");
      if (c.tolerance_pct != null && (typeof c.tolerance_pct !== "number" || c.tolerance_pct < 0 || c.tolerance_pct > 5)) err("cross_check.tolerance_pct must be a number from 0 to 5, or left out (exact agreement)");
      if (c.tolerance_pct != null && c.tolerance_pct > 0 && !c.rationale) err("cross_check with a tolerance above 0 needs a rationale (why the two sources may differ)");
      if (rec.job == null) err("cross_check is only for a source with a job");
    }
  }
  // A source that needs a key must tell the maintainer how to get one. Every field may be
  // null when the publisher's page did not say (never guess), but read_from must say which
  // page the steps were read on, or that the page could not be opened.
  if (rec.auth && AUTH_TYPES.includes(rec.auth.type) && rec.auth.type !== "none") {
    const s = rec.signup;
    if (!s || typeof s !== "object" || Array.isArray(s)) err("a source that needs a key needs a signup block (see data/README.md)");
    else {
      if (s.url != null && !/^https:\/\//.test(s.url)) err("signup.url must be an https URL or null");
      if (!SIGNUP_PRIORITY.includes(s.priority)) err(`signup.priority must be one of ${SIGNUP_PRIORITY.join(", ")}`);
      if (s.steps != null && !(Array.isArray(s.steps) && s.steps.length && s.steps.every((x) => typeof x === "string" && x.trim()))) {
        err("signup.steps must be a list of sentences or null");
      }
      for (const k of ["what_you_get", "cost", "renewal", "where_used"]) {
        if (s[k] != null && typeof s[k] !== "string") err(`signup.${k} must be text or null`);
      }
      for (const k of ["unlocks", "read_from"]) {
        if (!s[k] || typeof s[k] !== "string") err(`signup.${k} is required`);
      }
    }
  } else if (rec.signup != null) {
    err("signup is only for a source that needs a key (auth.type is none)");
  }
  // Probes: the documented requests `pnpm data:refresh --record-fixture` may send to capture a
  // real response. {KEY} stands for the secret and is never written to disk.
  if (rec.probes != null) {
    if (!Array.isArray(rec.probes) || !rec.probes.length) err("probes must be a non-empty list or null");
    else {
      rec.probes.forEach((p, i) => {
        if (!p || typeof p !== "object") return err(`probes[${i}] must be a map`);
        if (!/^[a-z0-9-]+$/.test(p.name || "")) err(`probes[${i}].name must be lower-case words joined by -`);
        if (!["GET", "POST"].includes(p.method)) err(`probes[${i}].method must be GET or POST`);
        if (!/^https:\/\//.test(p.url || "")) err(`probes[${i}].url must be an https URL`);
        if (!p.read_from || typeof p.read_from !== "string") err(`probes[${i}].read_from must say where this request is documented`);
        // `pending: true` marks a request the source's job does not make yet. The recorder sends it
        // even though the source has a job, so the reply is on file before the job is extended.
        if (p.pending != null && typeof p.pending !== "boolean") err(`probes[${i}].pending must be true, false or left out`);
        // Some services answer HTTP 200 with an error message inside. `error_when_contains` is the
        // text that marks such an answer, as the service's own documentation shows it.
        if (p.error_when_contains != null && (typeof p.error_when_contains !== "string" || p.error_when_contains.trim().length < 4)) {
          err(`probes[${i}].error_when_contains must be the text that marks an error answer (4 characters or more), or left out`);
        }
      });
    }
  }
  return e;
}

const isDate = (s) => typeof s === "string" && DATE_RE.test(s) && !Number.isNaN(Date.parse(s));

/**
 * Validate one record. Returns a list of error strings (empty when valid).
 * Rules worth knowing:
 *  - law / official / plan-rule values MUST carry a source with a URL.
 *  - assumptions and estimates MUST carry a rationale (the audit's first finding:
 *    an uncited number has to say that it is a choice).
 *  - numeric values are checked against `bounds` when present.
 */
export function validateRecord(id, rec, sources = null) {
  const e = [];
  const err = (m) => e.push(`${id}: ${m}`);
  if (!ID_RE.test(id)) err("id must be lower-case words joined by . _ or -");
  if (!rec || typeof rec !== "object") return [`${id}: record must be a map`];
  if (!rec.label || typeof rec.label !== "string") err("label is required");
  if (!rec.unit || typeof rec.unit !== "string") err("unit is required");
  if (!TIERS.includes(rec.tier)) err(`tier must be one of ${TIERS.join(", ")}`);
  if (!CONFIDENCE.includes(rec.confidence)) err(`confidence must be one of ${CONFIDENCE.join(", ")}`);
  if (!INDEXATION.includes(rec.indexation)) err(`indexation must be one of ${INDEXATION.join(", ")}`);
  if (!CADENCE.includes(rec.cadence)) err(`cadence must be one of ${CADENCE.join(", ")}`);
  if (!isDate(rec.review_by)) err("review_by must be a YYYY-MM-DD date");
  if (rec.next_expected != null && !isDate(rec.next_expected)) err("next_expected must be a date or null");
  if (rec.last_verified != null && !isDate(rec.last_verified)) err("last_verified must be a date or null");

  const needsSource = ["law", "official", "plan-rule"].includes(rec.confidence);
  if (rec.source != null) {
    if (typeof rec.source !== "object") err("source must be a map");
    else {
      if (!rec.source.id) err("source.id is required (the id of a file under data/sources)");
      else if (sources && !sources[rec.source.id]) err(`source.id "${rec.source.id}" has no file under data/sources`);
      if (rec.source.url != null && !/^https:\/\//.test(rec.source.url)) err("source.url must be an https URL");
    }
  } else if (needsSource) {
    err(`confidence "${rec.confidence}" requires a source`);
  }
  if (!needsSource && !rec.rationale && rec.source == null) {
    err(`confidence "${rec.confidence}" with no source requires a rationale`);
  }
  if (rec.tier === "D" && !rec.rationale) err("tier D (assumption) requires a rationale");
  // A number that must be confirmed by a second source before a fetch job may write it
  // (tools/refresh: secondSourceCheck). Names a file under data/sources.
  if (rec.second_source != null) {
    if (typeof rec.second_source !== "string" || !rec.second_source) err("second_source must be the id of a file under data/sources");
    else if (sources && !sources[rec.second_source]) err(`second_source "${rec.second_source}" has no file under data/sources`);
    else if (rec.source?.id && rec.second_source === rec.source.id) err("second_source must be a different source from source.id");
  }

  if (!rec.values || typeof rec.values !== "object" || Array.isArray(rec.values)) {
    err("values must be a map of YYYY-MM-DD -> value");
  } else {
    const dates = Object.keys(rec.values);
    if (dates.length === 0) err("values must have at least one dated entry");
    for (const d of dates) if (!isDate(d)) err(`values key "${d}" is not a YYYY-MM-DD date`);
    const sorted = [...dates].sort();
    if (dates.join() !== sorted.join()) err("values must be listed oldest first");
    for (const [d, v] of Object.entries(rec.values)) {
      if (v === undefined || v === null) err(`values[${d}] is empty`);
      if (rec.bounds && typeof v === "number") {
        const { min, max } = rec.bounds;
        if (min != null && v < min) err(`values[${d}] = ${v} is below bounds.min ${min}`);
        if (max != null && v > max) err(`values[${d}] = ${v} is above bounds.max ${max}`);
      }
    }
  }
  // Optional: what was looked at when the value was compared with its source. Never required,
  // so a record without it still builds; when present it must be complete enough to re-check.
  if (rec.evidence != null) {
    const ev = rec.evidence;
    if (typeof ev !== "object" || Array.isArray(ev)) err("evidence must be a map");
    else {
      for (const k of Object.keys(ev)) if (!["url", "captured", "method", "quote"].includes(k)) err(`evidence.${k} is not a known field`);
      if (typeof ev.url !== "string" || !/^https:\/\//.test(ev.url)) err("evidence.url must be an https URL");
      if (!isDate(ev.captured)) err("evidence.captured must be a YYYY-MM-DD date");
      if (!EVIDENCE_METHODS.includes(ev.method)) err(`evidence.method must be one of ${EVIDENCE_METHODS.join(", ")}`);
      if (ev.quote != null && (typeof ev.quote !== "string" || !ev.quote.trim())) err("evidence.quote must be text, or left out");
      else if (typeof ev.quote === "string" && ev.quote.length > EVIDENCE_QUOTE_MAX) err(`evidence.quote must be at most ${EVIDENCE_QUOTE_MAX} characters: quote the one line that shows the value`);
      if (rec.last_verified == null) err("evidence without last_verified: set the date the value was compared with it");
      else if (isDate(ev.captured) && isDate(rec.last_verified) && ev.captured > rec.last_verified) err("evidence.captured is later than last_verified");
    }
  }
  if (rec.bounds != null) {
    const b = rec.bounds;
    for (const k of Object.keys(b)) {
      if (["basis", "why"].includes(k)) continue;
      if (!["min", "max", "max_change_pct"].includes(k)) err(`bounds.${k} is not a known bound`);
      else if (typeof b[k] !== "number") err(`bounds.${k} must be a number`);
    }
    // Where a bound comes from: worked out by the rule in data/refresh-settings.yaml (bounds),
    // or our judgment. An official series (tier A) can merge by itself inside its bounds, so
    // its bounds must say which, with a one-line reason.
    if (b.basis != null && !BOUNDS_BASIS.includes(b.basis)) err(`bounds.basis must be one of ${BOUNDS_BASIS.join(", ")}`);
    if (b.why != null && (typeof b.why !== "string" || b.why.trim().length < 20)) err("bounds.why must be a sentence saying where the bounds come from");
    if (rec.tier === "A" && (b.basis == null || b.why == null)) err("a tier A parameter's bounds need basis (derived | judgment) and why");
  }
  return e;
}

export function validateAll(params, sources = null) {
  return Object.entries(params).flatMap(([id, rec]) => validateRecord(id, rec, sources));
}

export function validateMeta(meta) {
  const e = [];
  if (!meta || typeof meta !== "object") return ["meta.yaml: must be a map"];
  if (!/^\d{4}\.\d+$/.test(String(meta.data_version))) e.push('meta.yaml: data_version must look like "2026.1"');
  if (!Number.isInteger(meta.base_year)) e.push("meta.yaml: base_year must be a year");
  if (!isDate(meta.released)) e.push("meta.yaml: released must be a YYYY-MM-DD date");
  return e;
}

const sortKeys = (v) => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    // Value payloads keep author order (bracket rows, age tables); only the record
    // envelope is normalized, and that happens in toBuiltRecord below.
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sortKeys(x)]));
  }
  return v;
};

const toBuiltRecord = (rec, file, sources) => ({
  label: rec.label,
  unit: rec.unit,
  tier: rec.tier,
  confidence: rec.confidence,
  indexation: rec.indexation,
  cadence: rec.cadence,
  nextExpected: rec.next_expected ?? null,
  reviewBy: rec.review_by,
  lastVerified: rec.last_verified ?? null,
  // The page to cite: a parameter may point at a more specific page than its source record.
  source: rec.source
    ? {
        id: rec.source.id,
        publisher: sources[rec.source.id].publisher,
        title: rec.source.title ?? sources[rec.source.id].name,
        url: rec.source.url ?? sources[rec.source.id].url,
      }
    : null,
  rationale: rec.rationale ?? null,
  notes: rec.notes ?? null,
  bounds: rec.bounds ?? null,
  // Only present when the record has it, so records without evidence build exactly as before.
  ...(rec.evidence ? { evidence: { url: rec.evidence.url, captured: rec.evidence.captured, method: rec.evidence.method, quote: rec.evidence.quote ?? null } } : {}),
  file,
  // [[date, value], ...] oldest first, so the resolver can scan from the end.
  values: Object.entries(rec.values).map(([d, v]) => [d, sortKeys(v)]),
});

/** Build the object the app imports. Throws when validation fails. */
export function buildRegistry(dataDir) {
  const meta = loadMeta(dataDir);
  const { params, files, errors: loadErrors } = loadParams(dataDir);
  const { sources, errors: sourceLoadErrors } = loadSources(dataDir);
  const errors = [
    ...loadErrors,
    ...sourceLoadErrors,
    ...validateMeta(meta),
    ...Object.entries(sources).flatMap(([id, rec]) => validateSource(id, rec)),
    ...validateAll(params, sources),
  ];
  if (errors.length) {
    const e = new Error(`Parameter registry is invalid:\n  ${errors.join("\n  ")}`);
    e.errors = errors;
    throw e;
  }
  const ids = Object.keys(params).sort();
  const built = Object.fromEntries(ids.map((id) => [id, toBuiltRecord(params[id], files[id], sources)]));
  // The app needs to say where a number came from and how far to trust it; it does not need
  // the review prompts or key handling, so those stay out of the bundle.
  const builtSources = Object.fromEntries(
    Object.keys(sources)
      .sort()
      .map((id) => {
        const s = sources[id];
        return [id, {
          publisher: s.publisher, name: s.name, kind: s.kind, url: s.url, tier: s.tier, cadence: s.cadence,
          status: s.status, checked: s.checked ?? null, attribution: s.attribution ?? null,
        }];
      }),
  );
  const contentHash = createHash("sha256").update(JSON.stringify([built, builtSources])).digest("hex").slice(0, 12);
  return {
    dataVersion: String(meta.data_version),
    baseYear: meta.base_year,
    released: meta.released,
    contentHash,
    sources: builtSources,
    params: built,
  };
}

// Lists that hold only numbers (a tax table row, a bracket) stay on one line, so the file is
// readable in a diff and a large table does not become thousands of lines.
export const serialize = (registry) =>
  `${JSON.stringify(registry, null, 1).replace(/\[\n\s+(-?[\d.e+-]+(?:,\n\s+-?[\d.e+-]+)*)\n\s+\]/g, (_, body) => `[${body.replace(/,\n\s+/g, ", ")}]`)}\n`;

/** The value in effect during `year`: the last entry dated on or before 31 Dec of that year. */
export function valueFor(record, year) {
  const cutoff = `${year}-12-31`;
  let hit = null;
  for (const [d, v] of record.values) {
    if (d <= cutoff) hit = [d, v];
    else break;
  }
  return hit ?? record.values[0];
}
