import { hasParam, listParamIds, param, paramMeta } from "../../data/registry.js";

// pensionType (plan state) -> the folder name used in parameter ids (pension.<system>.*).
const PENSION_SYSTEM = {
  drs: "wa-drs", fers: "fers", calstrs: "calstrs", calpers: "calpers",
  txtrs: "tx-trs", nystrs: "nystrs", ohiostrs: "ohio-strs", military: "military",
};

let placeSlugByName = null;
/** Place name (as stored in plan state) -> registry slug. */
export function placeSlug(name) {
  if (!placeSlugByName) {
    placeSlugByName = new Map(param("places.index").map((slug) => [param(`place.${slug}.profile`).name, slug]));
  }
  return placeSlugByName.get(name) ?? null;
}

/** Parameter id for a place's cost basket, or null when the place is unknown. */
export const placeProfileId = (name) => {
  const slug = placeSlug(name);
  return slug ? `place.${slug}.profile` : null;
};

/**
 * Is this place's long-term-care cost a stand-in? True when the place's record says no
 * published figure was found (the record's `notes` call it a placeholder).
 */
export const ltcIsPlaceholder = (name) => {
  const id = placeProfileId(name);
  return Boolean(id) && /placeholder/i.test(paramMeta(id).notes ?? "");
};

/** Parameter id for a place's residence-tax estimate (only places outside the US have one). */
export const placeResidenceTaxId = (name) => {
  const slug = placeSlug(name);
  const id = slug ? `place.${slug}.residence_tax` : null;
  return id && hasParam(id) ? id : null;
};

/** Parameter id for a US state's tax profile, or null. */
export const stateTaxId = (code) => {
  const id = code ? `us.state.${String(code).toLowerCase()}.tax_profile` : null;
  return id && hasParam(id) ? id : null;
};

/** Every parameter id of one pension system, or [] for a generic pension or none. */
export function pensionParamIds(pensionType) {
  const sys = PENSION_SYSTEM[pensionType];
  if (!sys) return [];
  const prefix = `pension.${sys}.`;
  return listParamIds().filter((id) => id.startsWith(prefix));
}

/** The return-preset parameter the plan uses, or null for a custom return. */
export const returnPresetId = (preset) => {
  const id = preset ? `model.returns.real.${preset}` : null;
  return id && hasParam(id) ? id : null;
};

const withPrefix = (prefix) => listParamIds().filter((id) => id.startsWith(prefix));

/**
 * The registry parameters a plan actually uses, so the report can list only the sources and
 * assumptions that are in play. Deliberately simple and explicit: one line per feature.
 * @param {object} s plan state (see src/defaultPlan.js)
 * @returns {string[]} parameter ids, in reading order, without duplicates
 */
export function planParamIds(s = {}) {
  const ids = [];
  const add = (...xs) => { for (const x of xs.flat()) if (x && hasParam(x) && !ids.includes(x)) ids.push(x); };

  // Every plan: federal income tax, Social Security, required withdrawals.
  add(withPrefix("us.fed."), withPrefix("us.ss."), withPrefix("us.ret.rmd."));

  // Saving for retirement: contribution limits.
  if (Number(s.contrib) > 0 || (s.contribStreams || []).length > 0) {
    add(withPrefix("us.ret.limits."), "us.ret.roth_ira_phaseout", "us.ret.high_earner_roth_catchup_wage_floor");
  }

  // Pension, when one is switched on.
  if (s.pensionOn) add(pensionParamIds(s.pensionType || "drs"));

  // Where the household works and retires.
  add(stateTaxId(s.workLoc), stateTaxId(s.stateCode));
  for (const place of [s.retireLoc, s.workLoc]) add(placeProfileId(place), placeResidenceTaxId(place));

  // Homes the plan includes: the inherited or owned property rules for each place.
  for (const p of s.properties || []) {
    if (!p?.on) continue;
    const pid = placeProfileId(p.place);
    if (!pid) continue;
    add(pid, param(pid).region === "US" ? "model.inheritance.us" : "model.inheritance.foreign");
  }
  if (s.housing && s.housing.tenure && s.housing.tenure !== "rent") add("model.housing.home_sell_net", "model.housing.home_rent_yield");

  // Modeling choices in play.
  add(returnPresetId(s.returnPreset), "model.returns.volatility", "model.spending.essential_floor");
  if (s.returnModel?.mode === "glidepath") add("model.returns.glidepath");
  if (s.showStress) add("model.stress.early_drop");
  if (s.spendingShape?.mode === "smile") add("model.spending.smile");
  if (s.spendingStrategy === "guardrails") add("model.guardrails");
  if (s.spendBasis === "location" || s.life?.on || s.survivor?.on) add("model.spending.single_cost_factor");

  // The report always shows the example funds and target mixes.
  add("invest.allocation_split", "invest.funds");
  return ids;
}
