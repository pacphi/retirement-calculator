/**
 * Composed residence-income-tax layer. Composes ON TOP of the federal engine — never
 * forks it. Task 2 ships only the flat-rate fallback (numerically identical to the
 * old in-engine `stateRate × taxableIncome`); Task 6 adds the typed per-source rules.
 *
 * Typed path (profile != null):
 *   Working years (base.isRetirement === false): wages × profile.wageRate
 *   Retirement years (default / base.isRetirement !== false):
 *     state base = (taxesSS ? ssTaxablePortion × (1 − ssExemptShare) : 0)
 *                  [ssExemptShare applies only when the profile has ssExemptFromAge]
 *                + max(0, pension − pensionExclusionAmount)   [exclusion:"full" removes all]
 *                + (taxesTradWithdrawal ? deferredWithdrawal : 0)
 *                + otherOrdinary
 *     × profile.retireRate
 *   Roth (the non-deferred share) is NEVER included in the residence base.
 *
 * Flat fallback (profile == null): flatRate × taxableIncome — byte-identical to the
 * pre-Task-6 in-engine stateRate path; unchanged for international overrides / no typed entry.
 *
 * @param {object|null} profile - a US_STATE_TAX entry, INTL_TAX entry, or null for the flat fallback
 * @param {{ taxableIncome?:number, ss?:number, pension?:number, deferredWithdrawal?:number, wages?:number, isRetirement?:boolean, ssTaxablePortion?:number, otherOrdinary?:number, flatRate?:number }} base
 * @returns {number}
 */
export function residenceTaxForYear(profile, base) {
  if (!profile) {
    // Flat fallback: unchanged from Task 2.
    return (Number(base.flatRate) || 0) * (Number(base.taxableIncome) || 0);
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
