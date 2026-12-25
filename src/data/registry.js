// Parameter registry: the one place the app reads a sourced number from.
//
// The data lives in data/params/**/*.yaml and is compiled to params.generated.json by
// `pnpm data:build` (tools/registry/build.mjs). Every record carries its values by
// effective date, how it moves with inflation, where it came from, and when it must be
// looked at again. Nothing here touches the network: a refresh reaches the app only as a
// reviewed change to the YAML, then a rebuild.
//
// Tests import a frozen copy instead (see the alias in vite.config.js), so refreshing data
// cannot break a formula test.
import registry from "./params.generated.json" with { type: "json" };

export const DATA_VERSION = registry.dataVersion;
export const DATA_RELEASED = registry.released;
export const DATA_HASH = registry.contentHash;
/** The tax year the model treats as "today". */
export const BASE_YEAR = registry.baseYear;

export const TIER_LABELS = {
  A: "Official data",
  B: "Law or official release",
  C: "Researched rule or estimate",
  D: "Our assumption",
};

export const CONFIDENCE_LABELS = {
  law: "Set by law",
  official: "Official projection",
  "plan-rule": "Plan rule",
  estimate: "Estimate",
  assumption: "Our assumption",
  placeholder: "Placeholder",
};

const record = (id) => {
  const rec = registry.params[id];
  if (!rec) throw new Error(`Unknown parameter "${id}". Add it under data/params and run pnpm data:build.`);
  return rec;
};

/**
 * The dated entry in effect during `year`: the last value dated on or before 31 December
 * of that year. A year before the first entry returns the first entry.
 * @returns {{ effective: string, value: any }}
 */
export function paramEntry(id, year = BASE_YEAR) {
  const { values } = record(id);
  const cutoff = `${year}-12-31`;
  let hit = values[0];
  for (const entry of values) {
    if (entry[0] <= cutoff) hit = entry;
    else break;
  }
  return { effective: hit[0], value: hit[1] };
}

/** The value in effect during `year` (default: the base year). */
export const param = (id, year = BASE_YEAR) => paramEntry(id, year).value;

// One frozen provenance object per id, built on first use. The engine asks for a parameter's
// indexation inside its yearly tax loop, so this must not copy the record on every call.
const metaCache = new Map();

/** Provenance for a parameter: label, tier, confidence, source, review dates. */
export function paramMeta(id) {
  let meta = metaCache.get(id);
  if (!meta) {
    // eslint-disable-next-line no-unused-vars
    const { values, ...rest } = record(id);
    meta = Object.freeze({ id, ...rest });
    metaCache.set(id, meta);
  }
  return meta;
}

/** How a parameter moves with inflation (none | cpi | wage | statute | n/a). Cheap to call. */
export const paramIndexation = (id) => record(id).indexation;

export const hasParam = (id) => Object.hasOwn(registry.params, id);
export const listParamIds = () => Object.keys(registry.params);

/**
 * How a parameter's value moves, in TODAY'S dollars, `yearsAhead` years after the base year.
 * The engine works in real (inflation-adjusted) dollars, so:
 *   - "cpi"   values keep pace with prices: factor 1.
 *   - "wage"  values grow with wages, i.e. prices plus real wage growth.
 *   - "none"  values are fixed in nominal dollars, so they shrink by inflation each year.
 *   - "statute" and "n/a" do not scale.
 * @param {string} indexation one of none | cpi | wage | statute | n/a
 * @param {number} yearsAhead whole years after the base year (negative clamps to 0)
 * @param {{ inflation?: number, realWageGrowth?: number }} [rates]
 */
export function realIndexFactor(indexation, yearsAhead, { inflation = 0, realWageGrowth = 0 } = {}) {
  const n = Math.max(0, Number(yearsAhead) || 0);
  if (indexation === "none") return 1 / Math.pow(1 + (Number(inflation) || 0), n);
  if (indexation === "wage") return Math.pow(1 + (Number(realWageGrowth) || 0), n);
  return 1;
}

/** Is a parameter past its review-by date on `today` (YYYY-MM-DD)? */
export function isStale(id, today) {
  const { reviewBy } = record(id);
  return Boolean(reviewBy) && today > reviewBy;
}

/** Ids past their review-by date on `today`, optionally limited to some confidence levels. */
export function staleParamIds(today, { confidence } = {}) {
  return listParamIds().filter((id) => {
    const rec = registry.params[id];
    if (confidence && !confidence.includes(rec.confidence)) return false;
    return Boolean(rec.reviewBy) && today > rec.reviewBy;
  });
}

// ---------------------------------------------------------------------------------------
// Provenance helpers (what the app shows a user about where a number comes from).
// ---------------------------------------------------------------------------------------

/** Plain words for how far to trust a number, written for a general reader. */
export const TRUST_WORDS = {
  law: "Set by law",
  official: "Official figure",
  "plan-rule": "Plan rule",
  estimate: "Estimate",
  assumption: "Our assumption",
  placeholder: "Placeholder",
};

/** One short sentence explaining each trust level. */
export const TRUST_HELP = {
  law: "A law or regulation sets this number.",
  official: "A government body measured or projected this number.",
  "plan-rule": "This comes from the pension plan's own published rules.",
  estimate: "This is an approximation, not an exact rule.",
  assumption: "This is a choice this tool makes. It is not a fact.",
  placeholder: "No source was found yet. This number is a stand-in.",
};

const SOFT = ["estimate", "assumption", "placeholder"];

/** True when a parameter is a judgment call rather than a sourced rule. */
export const isSoft = (id) => SOFT.includes(record(id).confidence);

/** A source record as the app may show it (no prompts or keys are in the bundle). */
export function sourceMeta(sourceId) {
  const s = registry.sources?.[sourceId];
  return s ? { id: sourceId, ...s } : null;
}

/**
 * Everything the app shows about one parameter: what it is, the value in effect, how far
 * to trust it, who published it, and when it was last checked.
 */
export function provenance(id, year = BASE_YEAR) {
  const meta = paramMeta(id);
  const { effective, value } = paramEntry(id, year);
  const src = meta.source ? sourceMeta(meta.source.id) : null;
  return {
    id,
    label: meta.label,
    unit: meta.unit,
    value,
    effective,
    tier: meta.tier,
    confidence: meta.confidence,
    trust: TRUST_WORDS[meta.confidence] ?? meta.confidence,
    trustHelp: TRUST_HELP[meta.confidence] ?? "",
    soft: SOFT.includes(meta.confidence),
    source: meta.source
      ? { ...meta.source, status: src?.status ?? null, checked: src?.checked ?? null, attribution: src?.attribution ?? null }
      : null,
    rationale: meta.rationale,
    notes: meta.notes,
    lastVerified: meta.lastVerified,
    reviewBy: meta.reviewBy,
  };
}

/**
 * The distinct sources behind a list of parameter ids, in first-use order.
 * Unknown ids are skipped so a caller can pass ids another data release may not have.
 * @returns {Array<{id, publisher, name, url, status, checked, attribution, params: string[]}>}
 */
export function sourcesFor(ids) {
  const out = new Map();
  for (const id of ids) {
    if (!hasParam(id)) continue;
    const src = registry.params[id].source;
    if (!src) continue;
    if (!out.has(src.id)) {
      const s = sourceMeta(src.id);
      out.set(src.id, {
        id: src.id,
        publisher: s?.publisher ?? src.publisher,
        name: s?.name ?? src.title,
        url: s?.url ?? src.url,
        status: s?.status ?? null,
        checked: s?.checked ?? null,
        attribution: s?.attribution ?? null,
        params: [],
      });
    }
    out.get(src.id).params.push(id);
  }
  return [...out.values()];
}

/** Attribution wording that publishers require, for the sources behind `ids` (default: all). */
export function requiredAttributions(ids = listParamIds()) {
  return sourcesFor(ids).filter((s) => s.attribution).map((s) => ({ id: s.id, publisher: s.publisher, text: s.attribution }));
}

/**
 * The judgment calls among `ids` (default: every parameter): assumptions, estimates and
 * placeholders, each with the reason it has the value it has.
 */
export function assumptionsList(ids = listParamIds()) {
  const seen = new Set();
  const out = [];
  for (const id of ids) {
    if (seen.has(id) || !hasParam(id)) continue;
    seen.add(id);
    const rec = registry.params[id];
    if (!SOFT.includes(rec.confidence)) continue;
    out.push({
      id,
      label: rec.label,
      confidence: rec.confidence,
      trust: TRUST_WORDS[rec.confidence],
      rationale: rec.rationale,
      notes: rec.notes,
      reviewBy: rec.reviewBy,
    });
  }
  return out;
}

/**
 * How many law or official numbers are past their review-by date on `today`.
 * @returns {{ count: number, ids: string[], oldestReviewBy: string|null }}
 */
export function staleSummary(today, { confidence = ["law", "official"] } = {}) {
  const ids = staleParamIds(today, { confidence });
  const dates = ids.map((id) => registry.params[id].reviewBy).sort();
  return { count: ids.length, ids, oldestReviewBy: dates[0] ?? null };
}
