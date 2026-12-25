import { STATE_TAX_MODEL } from "../retirementData.js";

/**
 * Residence income tax: the tax of the US state or foreign country a household lives in.
 * Composes ON TOP of the federal engine — never forks it. Three kinds of profile:
 *
 * 1. MODEL profile (profile.basis === "model"; every US state filled from PolicyEngine US).
 *    The profile holds a table of state income tax computed by the model for standard
 *    households (one kind of income at a time, at fixed income levels, for three age bands
 *    and two filing statuses). stateTaxFromTable() reads between the table's points for the
 *    household's own income. Every figure is an estimate; see data/formulas/tax.residence.yaml
 *    for what is and is not captured.
 *
 * 2. CURATED profile (US states the model was not used for, and every foreign country): one
 *    hand-set effective rate on an income-type-aware base.
 *      Working years (base.isRetirement === false): wages × profile.wageRate
 *      Retirement years (default / base.isRetirement !== false):
 *        base = (taxesSS ? ssTaxablePortion × (1 − ssExemptShare) : 0)
 *               [ssExemptShare applies only when the profile has ssExemptFromAge]
 *             + max(0, pension − pensionExclusionAmount)   [exclusion:"full" removes all]
 *             + (taxesTradWithdrawal ? deferredWithdrawal : 0)
 *             + otherOrdinary
 *        × profile.retireRate
 *      Roth (the non-deferred share) is NEVER included in the residence base.
 *
 * 3. No profile (null): flatRate × taxableIncome, the manual "state rate override" path.
 *
 * @param {object|null} profile - a US_STATE_TAX entry, INTL_TAX entry, or null for the flat fallback
 * @param {{ taxableIncome?:number, ss?:number, pension?:number, deferredWithdrawal?:number, wages?:number, isRetirement?:boolean, ssTaxablePortion?:number, otherOrdinary?:number, flatRate?:number,
 *           status?:string, ages?:number[], pensionKind?:string, capitalGains?:number }} base
 *   For a MODEL profile, `status` ("single" | "married") and `ages` (one age, or two for a
 *   couple) are required; `pensionKind` says which table the pension uses (see
 *   pensionKindFor); `capitalGains` are counted as other ordinary income.
 * @returns {number}
 */
export function residenceTaxForYear(profile, base) {
  if (!profile) {
    // Flat fallback: unchanged from Task 2.
    return (Number(base.flatRate) || 0) * (Number(base.taxableIncome) || 0);
  }
  if (profile.basis === "model") {
    return stateTaxFromTable(profile, STATE_TAX_MODEL, {
      status: base.status,
      ages: base.ages,
      income: {
        wages: base.wages,
        [base.pensionKind || "privatePension"]: base.pension,
        ira: base.deferredWithdrawal,
        other: (Number(base.otherOrdinary) || 0) + (Number(base.capitalGains) || 0),
      },
      socialSecurity: base.ss,
    });
  }
  if (base.isRetirement === false) {
    // Working years: wages taxed at the work-state wage rate.
    return (Number(profile.wageRate) || 0) * (Number(base.wages) || 0);
  }
  // Retirement years: income-type-aware base.
  // Some places tax Social Security only below a certain age (profile.ssExemptFromAge).
  // base.ssExemptShare is the share of the household's benefits paid to people at or over
  // that age (see ssExemptShareFor); with no share given, nothing is exempt.
  const ssExempt = profile.ssExemptFromAge != null ? Math.min(1, Math.max(0, Number(base.ssExemptShare) || 0)) : 0;
  const ss = profile.taxesSS ? (Number(base.ssTaxablePortion ?? base.ss) || 0) * (1 - ssExempt) : 0;
  const pensionGross = Number(base.pension) || 0;
  const pensionExcl = profile.pensionExclusion === "full"
    ? pensionGross
    : Math.min(pensionGross, Number(profile.pensionExclusion) || 0);
  const pension = Math.max(0, pensionGross - pensionExcl);
  const deferred = profile.taxesTradWithdrawal ? (Number(base.deferredWithdrawal) || 0) : 0;
  const other = Number(base.otherOrdinary) || 0;
  const stateBase = ss + pension + deferred + other;
  return (Number(profile.retireRate) || 0) * Math.max(0, stateBase);
}

/**
 * Share of a household's Social Security paid to people old enough to be exempt from this
 * place's tax on benefits. 0 when the profile has no age rule.
 * @param {object|null} profile a tax profile; uses profile.ssExemptFromAge
 * @param {Array<{ age: number, amount: number }>} people each person's age and yearly benefit
 */
export function ssExemptShareFor(profile, people) {
  if (!profile || profile.ssExemptFromAge == null) return 0;
  let total = 0;
  let exempt = 0;
  for (const p of people || []) {
    const amt = Math.max(0, Number(p.amount) || 0);
    total += amt;
    if ((Number(p.age) || 0) >= profile.ssExemptFromAge) exempt += amt;
  }
  return total > 0 ? exempt / total : 0;
}

/** The kinds of income the state tax tables know, in table order. */
export const STATE_TAX_INCOME_TYPES = ["wages", "publicPension", "federalPension", "military", "privatePension", "ira", "other"];

/**
 * Which state-tax table a pension uses: a state or local government pension, a federal
 * civilian pension, military retired pay, or a private employer pension (also used for a
 * pension the user typed in by hand, whose kind the app does not know).
 * @param {string} pensionType the plan's pensionType
 */
export function pensionKindFor(pensionType) {
  if (pensionType === "fers") return "federalPension";
  if (pensionType === "military") return "military";
  if (pensionType === "generic") return "privatePension";
  return "publicPension";
}

/**
 * The age band a person falls in: the last band whose starting age they have reached.
 * @param {number} age
 * @param {Array<{ key: string, fromAge: number }>} bands youngest first (us.state.tax_model.ageBands)
 */
export function stateAgeBand(age, bands = STATE_TAX_MODEL.ageBands) {
  const a = Number(age) || 0;
  let key = bands[0].key;
  for (const b of bands) if (a >= b.fromAge) key = b.key;
  return key;
}

// A table block written as "=name" repeats the block of that name (see compactTable in
// tools/oracles/state_tax_to_registry.mjs).
const follow = (group, key) => {
  let v = group[key];
  while (typeof v === "string" && v.startsWith("=")) v = group[v.slice(1)];
  return v;
};

// Straight-line reading between table points. Below the first point the first value is
// used; above the last point the last step's slope continues.
const readBetween = (xs, ys, x) => {
  const n = xs.length;
  if (n === 1 || x <= xs[0]) return ys[0];
  let k = 1;
  while (k < n - 1 && x > xs[k]) k++;
  const t = (x - xs[k - 1]) / (xs[k] - xs[k - 1]);
  return ys[k - 1] + t * (ys[k] - ys[k - 1]);
};

/**
 * State income tax for a household, read from a model-computed table.
 *
 * The table holds the model's tax for households with ONE kind of income (plus Social
 * Security). For a household with several kinds, each kind's table is read at the
 * household's TOTAL non-Social-Security income and the results are blended by each kind's
 * share of that total. A couple whose two ages fall in different bands gets the average of
 * the two bands. A negative result (a refundable credit) counts as zero. This is an
 * estimate of an estimate: test/oracles/state-tax measures how far it lands from the model
 * on mixed households.
 *
 * @param {object} profile a model profile: { table, ssLevels }
 * @param {{ incomeLevels: number[], ageBands: object[] }} grid the shared table description (us.state.tax_model)
 * @param {{ status: string, ages: number[], income: object, socialSecurity?: number }} household
 *   income: dollars a year by kind (keys from STATE_TAX_INCOME_TYPES)
 * @returns {number} dollars of state income tax for the year, never below zero
 */
export function stateTaxFromTable(profile, grid, household) {
  const { status, ages, income = {}, socialSecurity = 0 } = household || {};
  if (status !== "single" && status !== "married") throw new Error("stateTaxFromTable needs status \"single\" or \"married\"");
  if (!Array.isArray(ages) || ages.length === 0) throw new Error("stateTaxFromTable needs the age of each person in the household");
  const amounts = STATE_TAX_INCOME_TYPES.map((t) => Math.max(0, Number(income[t]) || 0));
  const total = amounts.reduce((a, b) => a + b, 0);
  const ss = Math.max(0, Number(socialSecurity) || 0);
  const levels = [0, ...grid.incomeLevels];
  const ssLevels = profile.ssLevels;
  const bandOf = (age) => stateAgeBand(age, grid.ageBands);
  const bands = status === "single" ? [bandOf(ages[0])] : [...new Set(ages.slice(0, 2).map(bandOf))];

  let sum = 0;
  for (const band of bands) {
    const cell = follow(profile.table[status], band);
    // One kind of income at `total`, for each Social Security level, then read across those.
    const forType = (type) => {
      const rows = follow(cell, type);
      return readBetween(ssLevels, ssLevels.map((_, si) => readBetween(levels, [cell.zero[si], ...rows[si]], total)), ss);
    };
    let tax = 0;
    if (total <= 0) tax = readBetween(ssLevels, cell.zero, ss);
    else STATE_TAX_INCOME_TYPES.forEach((type, k) => { if (amounts[k] > 0) tax += (amounts[k] / total) * forType(type); });
    sum += tax;
  }
  return Math.max(0, sum / bands.length);
}
