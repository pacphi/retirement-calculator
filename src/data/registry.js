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

/** Provenance for a parameter: label, tier, confidence, source, review dates. */
export function paramMeta(id) {
  // eslint-disable-next-line no-unused-vars
  const { values, ...meta } = record(id);
  return { id, ...meta };
}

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
