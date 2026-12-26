import { CONTRIB_LIMITS, TAX_YEAR } from "../retirementData.js";

const L = CONTRIB_LIMITS;

// Resolve the annual limit for a vehicle at a given age (catch-up tiers auto-apply).
// SECURE 2.0: the 60–63 super catch-up replaces (not stacks on) the standard 50+ catch-up.
// HSA catch-up is additive (IRS § 223(b)(3)) and independent of the 401k/IRA tiers.
export function vehicleLimit(vehicle, age) {
  const v = L[vehicle];
  if (!v) return Infinity; // unknown vehicle: no clamp
  let limit = v.base;
  if (age >= 60 && age <= 63 && v.superCatchUp60to63) {
    // Super catch-up (SECURE 2.0): replaces the standard 50+ catch-up.
    limit += v.superCatchUp60to63;
  } else if (age >= 50 && v.catchUp50) {
    limit += v.catchUp50;
  }
  // HSA catch-up is a separate additive tier (age 55+), independent of 401k/IRA.
  if (age >= 55 && v.catchUp55) limit += v.catchUp55;
  return limit;
}

// Roth IRA MAGI phase-out: returns allowed flag + the linear allowed fraction in the band.
// `band` is [start, end] of the phase-out; it defaults to the registry's range for the base
// year. A caller (the IRS worksheet referee test) may pass another year's range.
export function rothIraAllowed(magi, status, band = L.rothIraPhaseOut[status === "married" ? "married" : "single"]) {
  const [lo, hi] = band;
  if (magi <= lo) return { allowed: true, phaseFrac: 1 };
  if (magi >= hi) return { allowed: false, phaseFrac: 0 };
  return { allowed: true, phaseFrac: (hi - magi) / (hi - lo) };
}

export const realRaiseFactor = (realRaise, y) => Math.pow(1 + (Number(realRaise) || 0), y);

const ownerAge = (owner, ctx) => (owner === "A" ? ctx.ageA : ctx.ageB);

// Account lines that share one yearly limit. The two HSA kinds (self-only and family) are one
// account per person; anything without a legal limit is its own group and is never clamped.
const limitGroup = (vehicle) => (vehicle === "hsaSelf" || vehicle === "hsaFamily" ? "hsa" : vehicle);

/**
 * How a household's yearly savings are divided in Simple mode: by each WORKING spouse's share
 * of household pay, so savings stop with the pay that funded them. With no pay on file the
 * split falls back to half per working spouse.
 * @returns {number} the share of the entered yearly savings still being made (0 to 1)
 */
export function simpleSavingsShare(i, workingA, workingB) {
  const payA = Math.max(0, Number(i.incomeA) || 0);
  const payB = Math.max(0, Number(i.incomeB) || 0);
  const total = payA + payB;
  if (total <= 0) return (workingA ? 0.5 : 0) + (workingB ? 0.5 : 0);
  return ((workingA ? payA : 0) + (workingB ? payB : 0)) / total;
}

/**
 * Whether yearly savings keep pace with prices. "prices" (the default) keeps the same buying
 * power every year, which in today's dollars is a flat line. "flat" saves the same number of
 * dollars every year, which buys less each year.
 */
export function savingsGrowthFactor(i, y) {
  if (i.contribGrowth !== "flat") return 1;
  return 1 / Math.pow(1 + Math.max(0, Number(i.inflation) || 0), Math.max(0, y));
}

// Resolve the per-bucket contribution split for a year. Simple mode keeps the single
// `contrib` number split by the initial deferred share; Detailed mode sums typed streams.
// ctx: { ageA, ageB, year, magi?, status? }. `magi` is the year's income for the Roth IRA
// test; when it is not given (unit callers) the test is skipped.
export function contributionPlan(i, ctx) {
  const flags = [];
  const byBucket = { taxable: 0, deferred: 0, roth: 0 };
  let employerMatch = 0;

  if (i.contribMode !== "detailed") {
    // Simple: one number, split by the initial-balance deferred share so the default
    // reproduces today's `defBal += contrib * tradFrac`.
    const split = i.bucketSplit || { mode: "pct", deferredPct: 70, taxablePct: 30, rothPct: 0 };
    const defFrac = split.mode === "pct"
      ? (Number(split.deferredPct) || 0) / 100
      : (Number(split.deferred) || 0) / Math.max(1, (Number(split.deferred) || 0) + (Number(split.taxable) || 0) + (Number(split.roth) || 0));
    const taxFrac = split.mode === "pct" ? (Number(split.taxablePct) || 0) / 100 : 1 - defFrac;
    const total = Number(i.contrib) || 0;
    byBucket.deferred = total * defFrac;
    byBucket.taxable = total * taxFrac;
    byBucket.roth = Math.max(0, total - byBucket.deferred - byBucket.taxable);
    return { total, byBucket, employerMatch: 0, flags };
  }

  // Detailed: typed streams. A limit belongs to a PERSON and an ACCOUNT TYPE, not to a line:
  // a traditional and a Roth 401(k) share one limit, and so do a traditional and a Roth IRA.
  // Lines are filled in the order entered; once a person's limit for that account type is
  // used up, later lines of the same type get nothing more.
  const used = {}; // "<owner>|<limit group>" -> dollars already counted this year
  const NAMES = { "401k": "401(k)", ira: "IRA", hsaSelf: "HSA", hsaFamily: "HSA" };
  for (const s of (i.contribStreams || [])) {
    const amount = Number(s.amount) || 0;
    if (amount <= 0) continue;
    const who = s.owner === "A" ? "A" : "B";
    const group = limitGroup(s.vehicle);
    const name = `${s.roth && (s.vehicle === "401k" || s.vehicle === "ira") ? "Roth " : ""}${NAMES[s.vehicle] ?? s.vehicle}`;
    let allowed = amount;
    // Roth IRA: the income test. Above the phase-out range nothing may go in; inside it, a share.
    if (s.vehicle === "ira" && s.roth && ctx.magi != null) {
      const { phaseFrac } = rothIraAllowed(ctx.magi, ctx.status ?? i.status);
      const roomByIncome = vehicleLimit("ira", ownerAge(who, ctx)) * phaseFrac;
      if (allowed > roomByIncome) {
        flags.push(phaseFrac === 0
          ? `${name} (${who}): income is too high for a Roth IRA this year, so nothing is counted`
          : `${name} (${who}): income is in the Roth IRA phase-out range, so only $${Math.round(roomByIncome).toLocaleString()} is counted`);
        allowed = roomByIncome;
      }
    }
    const limit = vehicleLimit(s.vehicle, ownerAge(who, ctx));
    const key = `${who}|${group}`;
    const room = Math.max(0, limit - (used[key] || 0));
    const capped = Math.min(allowed, room);
    if (capped < allowed) {
      flags.push(`${name} (${who}): over the ${TAX_YEAR} limit of $${limit.toLocaleString()} for this person's ${NAMES[s.vehicle] ?? s.vehicle} accounts together, so only $${Math.round(capped).toLocaleString()} is counted`);
    }
    used[key] = (used[key] || 0) + capped;
    // HSA contributions are pre-tax; route to deferred (planning-grade simplification —
    // no dedicated HSA bucket in the 3-bucket model; HSA is treated as tax-deferred).
    const bucket = s.roth ? "roth" : (s.vehicle === "ira" || s.vehicle === "401k" || s.vehicle === "hsaSelf" || s.vehicle === "hsaFamily" ? "deferred" : "taxable");
    byBucket[bucket] += capped;
    // Employer match applies to pre-tax 401k streams only.
    if (s.vehicle === "401k" && !s.roth && i.employerMatch) {
      const wage = who === "A" ? (Number(i.incomeA) || 0) : (Number(i.incomeB) || 0);
      const m = Math.min(capped * (Number(i.employerMatch.pct) || 0) / 100, wage * (Number(i.employerMatch.capPct) || 0) / 100);
      employerMatch += m;
      byBucket.deferred += m; // employer match is always pre-tax
    }
  }
  const total = byBucket.taxable + byBucket.deferred + byBucket.roth;
  return { total, byBucket, employerMatch, flags };
}
