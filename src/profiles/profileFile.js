// Saved profiles: the pure part. Turning a plan into a profile record or file, and turning a
// file back into a plan the app can trust. No clock, no storage, no DOM in this module.
//
// A profile file is plain JSON:
//   { format, formatVersion, name, savedAt, appVersion, dataVersion, baseYear, plan }
// Reading one never runs anything from the file. Every field of the plan is checked against the
// app's own field list (the Example household); anything unknown is dropped, anything missing
// or of the wrong kind is replaced by the Example's value, and each replacement is reported.
import { BASE_YEAR, DATA_VERSION } from "../data/registry.js";
import { LOCATIONS, US_STATE_TAX } from "../retirementData.js";
import { makeExamplePlan } from "./builtin.js";

export const PROFILE_FORMAT = "nest-and-next-profile";
export const PROFILE_FORMAT_VERSION = 1;
export const MAX_PROFILE_NAME = 60;
/** A profile file larger than this is refused before it is parsed. */
export const MAX_PROFILE_FILE_CHARS = 1_000_000;

const MAX_STRING = 2000;
const MAX_ARRAY = 500;
const MAX_DEPTH = 8;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Fields whose value must come from a fixed list. A value outside the list is replaced by the
 * Example's value, so a hand-edited file cannot put the app in a state no screen can show.
 * Lists that live in the registry (places, states) are read from it, not typed here.
 */
const choices = () => ({
  status: ["married", "single"],
  ssMode: ["full", "trustees", "oasi", "custom"],
  ssModeA: ["estimate", "statement"],
  ssModeB: ["estimate", "statement"],
  pensionType: ["drs", "fers", "calstrs", "calpers", "txtrs", "nystrs", "ohiostrs", "military", "generic"],
  system: ["TRS", "SERS"],
  plan: [2, 3],
  calstrsTier: ["2at60", "2at62"],
  calpersTier: ["classic2at55", "pepra2at62"],
  militaryPlan: ["highThree", "brs"],
  returnPreset: ["conservative", "balanced", "growth", "custom"],
  swrMode: ["auto", "flexible", "custom"],
  spendBasis: ["income", "location"],
  contribMode: ["simple", "detailed"],
  contribGrowth: ["prices", "flat"],
  spendingStrategy: ["fixed", "guardrails"],
  riskTolerance: ["conservative", "moderate", "aggressive"],
  retireLoc: LOCATIONS.map((l) => l.name),
  workLoc: Object.keys(US_STATE_TAX),
  stateCode: [null, ...Object.keys(US_STATE_TAX)],
  "housing.tenure": ["rent", "mortgage", "own"],
  "spendingShape.mode": ["flat", "smile", "custom"],
  "returnModel.mode": ["blended", "glidepath", "byBucket"],
});

/** Plan fields that are allowed even though the starting plan does not have them. */
const OPTIONAL_FIELDS = ["bucketSplit"];

/** Copy a value keeping only plain data: finite numbers, short strings, booleans, null, lists, maps. */
function cleanJson(v, depth = 0) {
  if (v === null) return null;
  const t = typeof v;
  if (t === "number") return Number.isFinite(v) ? v : null;
  if (t === "boolean") return v;
  if (t === "string") return v.slice(0, MAX_STRING);
  if (depth >= MAX_DEPTH) return null;
  if (Array.isArray(v)) return v.slice(0, MAX_ARRAY).map((x) => cleanJson(x, depth + 1));
  if (t === "object") {
    const out = {};
    for (const k of Object.keys(v)) {
      if (UNSAFE_KEYS.has(k)) continue;
      out[k] = cleanJson(v[k], depth + 1);
    }
    return out;
  }
  return null; // functions, symbols, undefined: never kept
}

const samePrimitiveKind = (base, v) =>
  v === null || typeof v === typeof base || (typeof base === "number" && v === "");

/**
 * Check one plan against a base plan. Returns a new plan; never changes its arguments.
 * @param {unknown} raw    what the file (or storage) holds
 * @param {object}  base   a complete plan to fall back on (the Example household)
 * @param {string[]} warnings  plain sentences are pushed here for every value replaced
 */
function checkAgainst(raw, base, path, warnings, allowed) {
  const out = {};
  const src = isPlainObject(raw) ? raw : {};
  for (const key of Object.keys(base)) {
    const b = base[key];
    const here = path ? `${path}.${key}` : key;
    if (!Object.hasOwn(src, key) || src[key] === undefined) {
      out[key] = cleanJson(b);
      continue;
    }
    const v = src[key];
    if (allowed[here]) {
      if (allowed[here].includes(v)) out[key] = v;
      else {
        warnings.push(`"${here}" had a value this app does not know, so the example's value was used.`);
        out[key] = cleanJson(b);
      }
      continue;
    }
    if (Array.isArray(b)) {
      if (!Array.isArray(v)) {
        warnings.push(`"${here}" was not a list, so the example's value was used.`);
        out[key] = cleanJson(b);
      } else if (key === "withdrawalOrder") {
        const want = ["taxable", "deferred", "roth"];
        const ok = v.length === 3 && want.every((w) => v.includes(w));
        if (!ok) warnings.push(`"${here}" was not a valid order, so the usual order was used.`);
        out[key] = ok ? [...v] : cleanJson(b);
      } else {
        // Lists of rows (homes, events, accounts, savings streams): keep rows that are maps.
        const rows = v.slice(0, MAX_ARRAY).filter(isPlainObject).map((row) => cleanJson(row));
        if (rows.length !== Math.min(v.length, MAX_ARRAY)) warnings.push(`Some rows in "${here}" were not readable and were left out.`);
        out[key] = rows.map((row, i) => (typeof row.id === "string" && row.id ? row : { ...row, id: `imported-${key}-${i}` }));
      }
      continue;
    }
    if (isPlainObject(b)) {
      if (!isPlainObject(v)) {
        warnings.push(`"${here}" was not a group of settings, so the example's values were used.`);
        out[key] = cleanJson(b);
        continue;
      }
      // Known settings are checked one by one; extra settings inside a group are kept as plain data
      // (for example the glide-path numbers stored beside returnModel.mode).
      const known = checkAgainst(v, b, here, warnings, allowed);
      const extra = {};
      for (const k of Object.keys(v)) {
        if (!Object.hasOwn(b, k) && !UNSAFE_KEYS.has(k)) extra[k] = cleanJson(v[k]);
      }
      out[key] = { ...extra, ...known };
      continue;
    }
    if (b === null) {
      // A field that starts empty ("not entered"): accept any plain data.
      out[key] = cleanJson(v);
      continue;
    }
    if (isPlainObject(v) || Array.isArray(v) || !samePrimitiveKind(b, v) || (typeof v === "number" && !Number.isFinite(v))) {
      warnings.push(`"${here}" was not the kind of value expected, so the example's value was used.`);
      out[key] = b;
      continue;
    }
    out[key] = typeof v === "string" ? v.slice(0, MAX_STRING) : v;
  }
  return out;
}

/**
 * Make any plan-shaped data safe to load. Unknown fields are dropped; missing or wrong ones are
 * filled from the Example household.
 * @returns {{ plan: object, warnings: string[] }}
 */
export function sanitizePlan(raw) {
  const warnings = [];
  const base = makeExamplePlan();
  const plan = checkAgainst(raw, base, "", warnings, choices());
  if (isPlainObject(raw)) {
    for (const key of OPTIONAL_FIELDS) {
      if (Object.hasOwn(raw, key) && isPlainObject(raw[key])) plan[key] = cleanJson(raw[key]);
    }
  }
  return { plan, warnings };
}

/** Trim a profile name to something safe to show and to use in a file name. */
export function cleanProfileName(name) {
  // eslint-disable-next-line no-control-regex
  return String(name ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_PROFILE_NAME);
}

/**
 * Build a profile record from a plan. `savedAt` is passed in (an ISO date-time string); this
 * module never reads the clock.
 */
export function makeProfileRecord({ name, plan, savedAt, appVersion }) {
  return {
    format: PROFILE_FORMAT,
    formatVersion: PROFILE_FORMAT_VERSION,
    name: cleanProfileName(name),
    savedAt: String(savedAt ?? ""),
    appVersion: String(appVersion ?? ""),
    dataVersion: DATA_VERSION,
    baseYear: BASE_YEAR,
    plan: sanitizePlan(plan).plan,
  };
}

/** The text of a profile file. */
export const serializeProfile = (record) => `${JSON.stringify(record, null, 2)}\n`;

/**
 * Bring an older profile record up to the current format. There is only one format so far;
 * later versions add a step here (2: (r) => ({ ...r, ... })) and never change an old step.
 */
const MIGRATIONS = {};
export function migrateProfile(record) {
  let r = record;
  let v = Number(r.formatVersion) || 1;
  while (v < PROFILE_FORMAT_VERSION) {
    const step = MIGRATIONS[v + 1];
    if (!step) break;
    r = step(r);
    v += 1;
  }
  return { ...r, formatVersion: PROFILE_FORMAT_VERSION };
}

/**
 * Read a profile record (already parsed JSON) from a file or from storage.
 * @returns {{ ok: true, profile: object, warnings: string[] } | { ok: false, error: string }}
 */
export function readProfileRecord(obj) {
  if (!isPlainObject(obj)) return { ok: false, error: "This is not a Nest & Next profile file." };
  if (obj.format !== PROFILE_FORMAT) return { ok: false, error: "This is not a Nest & Next profile file." };
  const version = Number(obj.formatVersion);
  if (!Number.isInteger(version) || version < 1) return { ok: false, error: "This profile file has no readable format version." };
  if (version > PROFILE_FORMAT_VERSION) {
    return { ok: false, error: "This profile was saved by a newer version of the app. Update the app, then open it again." };
  }
  if (!isPlainObject(obj.plan)) return { ok: false, error: "This profile file has no plan in it." };
  const migrated = migrateProfile(obj);
  const { plan, warnings } = sanitizePlan(migrated.plan);
  const name = cleanProfileName(migrated.name) || "Imported profile";
  const str = (v) => (typeof v === "string" ? v.slice(0, 80) : "");
  return {
    ok: true,
    warnings,
    profile: {
      format: PROFILE_FORMAT,
      formatVersion: PROFILE_FORMAT_VERSION,
      name,
      savedAt: str(migrated.savedAt),
      appVersion: str(migrated.appVersion),
      dataVersion: str(migrated.dataVersion),
      baseYear: Number.isInteger(migrated.baseYear) ? migrated.baseYear : null,
      plan,
    },
  };
}

/** Read the text of a profile file. Never throws; never runs anything from the file. */
export function parseProfileFile(text) {
  if (typeof text !== "string" || text.trim() === "") return { ok: false, error: "This file is empty." };
  if (text.length > MAX_PROFILE_FILE_CHARS) return { ok: false, error: "This file is too large to be a profile." };
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file could not be read. A profile file is the one this app saved with \"Export file\"." };
  }
  return readProfileRecord(obj);
}

/** Compare two data versions such as "2026.3" and "2026.10". Returns -1, 0 or 1; null if unreadable. */
export function compareDataVersions(a, b) {
  const parse = (v) => {
    const m = /^(\d{4})\.(\d+)$/.exec(String(v ?? ""));
    return m ? [Number(m[1]), Number(m[2])] : null;
  };
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return null;
  if (x[0] !== y[0]) return x[0] < y[0] ? -1 : 1;
  if (x[1] !== y[1]) return x[1] < y[1] ? -1 : 1;
  return 0;
}

/**
 * One plain sentence when a profile was saved under different data than the app has now, or null.
 * The user's own inputs are never changed; only the rules and figures behind the plan differ.
 */
export function dataVersionNotice(savedDataVersion, currentDataVersion = DATA_VERSION) {
  if (!savedDataVersion) return null;
  const cmp = compareDataVersions(savedDataVersion, currentDataVersion);
  if (cmp === 0) return null;
  if (cmp === 1) {
    return `Saved with data version ${savedDataVersion}, which is newer than this app's (${currentDataVersion}). Your answers are unchanged; results may differ.`;
  }
  return `Saved with data version ${savedDataVersion}; the numbers behind the plan have been updated since. Your answers are unchanged; results may differ.`;
}

const stable = (v) => {
  if (Array.isArray(v)) return v.map(stable);
  if (isPlainObject(v)) return Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])]));
  return v;
};
/** Do two plans hold the same answers? (Field order does not matter.) */
export const plansEqual = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

/** A file name for an exported profile, built from its name. */
export function profileFileName(name) {
  const slug = cleanProfileName(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `nest-and-next-${slug || "profile"}.json`;
}
