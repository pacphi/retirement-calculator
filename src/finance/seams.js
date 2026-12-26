/**
 * Wave 0 phase 0D — spending-need seam functions.
 *
 * These functions decompose spendingNeed() into named, composable parts so
 * that later feature waves (housing, smile-curve, lifestyle steps, one-time
 * events) can plug in without touching simulate.js's loop.
 *
 * Floor-handling note
 * -------------------
 * The two spending bases use DIFFERENT floor conventions and composeNeed must
 * preserve them exactly:
 *
 *   LOCATION basis:
 *     base  = living + healthcare          (healthcare IS part of the floor base)
 *     floor = Math.max(0.35 * base, base - liveSav)
 *
 *   INCOME basis:
 *     base  = income * targetPct           (healthcare is NOT part of the floor base)
 *     total = base + hcBump
 *     floor = Math.max(0.35 * base, total - liveSav)
 *
 * composeNeed() therefore accepts an explicit `floorBase` parameter so each
 * basis can pass the correct denominator for the 35 % floor.  When callers
 * pass only `parts`, `floorBase` defaults to the full sum (location convention).
 *
 * Wave 2 floor policy (Task 4 — confirmed, do not revert)
 * --------------------------------------------------------
 * Housing (rent / mortgage P&I / property tax / insurance / maintenance) is a
 * hard obligation added OUTSIDE the 0.35 safety floor.  The floor and any
 * live-in savings credit apply to NON-HOUSING essentials only.  _floorBase
 * NEVER includes the housing component — housing is always added on top of the
 * max() expression, paid in full regardless of liveSav.
 *
 * @module seams
 */

import { TAX_YEAR, SINGLE_COST_FACTOR, STRESS_EARLY_DROP, ESSENTIAL_SPENDING_FLOOR } from "../retirementData.js";
import { smileMultiplier } from "./spending/smile.js";
import { lifestyleStepDelta } from "./spending/lifestyle.js";
import { housingCostForYear } from "./housing.js";
import { netOfFee, resolveYearReturn } from "./returns.js";
import { MEDICARE_ELIGIBILITY_AGE, STRESS_EARLY_YEARS, STRESS_LATER_HAIRCUT, STRESS_LATER_YEARS } from "./ruleConstants.js";

/**
 * ctx shape accepted by spendingComponents:
 *   { isSurvivor: boolean, survivorAge: number|null }
 *
 * The survivor-age fallback (use the younger spouse when survivorAge is null)
 * is computed here, matching simulate.js's spendingNeed verbatim.
 */

/**
 * Decompose spending into named components.
 *
 * @param {object} i             - Inputs (same object passed to spendingNeed)
 * @param {number} ageA          - Person A's age in the projection year
 * @param {number} ageB          - Person B's age in the projection year
 * @param {{ isSurvivor: boolean, survivorAge: number|null, spendMult?: number }} ctx
 * @returns {{
 *   nonHousingBase: number,   // living / income portion (no healthcare), scaled by spendMult
 *   healthcare:     number,   // age-based healthcare annual amount
 *   housing:        number,   // Annual housing cost (rent / P&I / property tax / insurance / maintenance)
 *   lifestyleSteps: number,   // Wave 0: always 0 (seam for smile/step curve)
 *   events:         number,   // Wave 0: always 0 (seam for extra events)
 *   _floorBase:     number,   // internal: the correct base for the 35 % floor
 * }}
 */
/**
 * How much health and care costs have outrun prices by calendar year `cal`:
 * (1 + i.healthCostGrowth) ^ (years since the base year). 1 when there is no year or no growth.
 */
export function healthCostFactor(i, cal) {
  const g = Number(i?.healthCostGrowth) || 0;
  if (cal == null || g === 0) return 1;
  return Math.pow(1 + g, Math.max(0, cal - TAX_YEAR));
}

export function spendingComponents(i, ageA, ageB, ctx = {}) {
  const {
    isSurvivor = false,
    survivorAge = null,
    retireAgeA = Infinity,
    cal = null,
    inflation,
    propertyTaxRate,
    // Task 8 (v3 §4): per-person working flags. A still-working spouse carries employer
    // insurance, so the pre-65 ACA bridge does NOT apply to them. Default false (retired)
    // preserves pre-Task-8 behaviour for callers that don't pass these (e.g. headline/steady).
    workingA = false,
    workingB = false,
    // Task 6 (Wave 3): Guyton-Klinger guardrail multiplier. Scales nonHousingBase ONLY
    // (discretionary). Housing and healthcare are hard obligations — never scaled.
    // Default 1 → byte-identical to pre-Task-6 behaviour (fixed strategy).
    spendMult = 1,
  } = ctx;

  // Preserve the survivor-age fallback from the original spendingNeed.
  const survAge = survivorAge != null ? survivorAge : Math.min(ageA, ageB);

  // Health costs that rise faster than prices: every health figure below is in today's
  // dollars, so it grows by i.healthCostGrowth for each year after the base year.
  const healthFactor = healthCostFactor(i, cal);

  // Housing cost — computed once regardless of basis (Wave 2, Task 4).
  // Uses cal from the simulation loop; zero when cal is null (pre-sim contexts).
  // inflation deflates mortgage P&I only; rent/tax/insurance/maintenance are real-flat.
  const housing = (cal != null)
    ? housingCostForYear(
        i.housing,
        cal,
        inflation != null ? inflation : (i.inflation || 0),
        propertyTaxRate != null ? propertyTaxRate : (i.activePropertyTaxRate || 0),
      ).total
    : 0;

  // ── LOCATION basis ──────────────────────────────────────────────────────────
  if (i.spendBasis === "location" && i.retLocObj) {
    const L = i.retLocObj;
    // Exclude rent from the basket when housing is active (tenure is set), so
    // rent isn't double-counted — the housing line owns it.
    const housingActive = i.housing && i.housing.tenure !== undefined;
    const livingMo = Object.entries(L.m).reduce((a, [k, v]) =>
      (housingActive && k === "rent") ? a : a + v, 0);
    const single = isSurvivor || i.status === "single";
    const scale = single ? SINGLE_COST_FACTOR : 1;
    const lifestyle = (Number(i.lifestyle) || 100) / 100;
    const smile = smileMultiplier(ageA, retireAgeA, i.spendingShape);
    const nonHousingBase = livingMo * 12 * scale * lifestyle * smile * spendMult;

    // Task 8: the pre-65 ACA figure (hcPre) applies to a person only when under 65 AND not
    // working; a still-working pre-65 person uses the post-65/Medicare figure (employer-insured).
    const hcPer = (age, working) => ((age < MEDICARE_ELIGIBILITY_AGE && !working) ? L.hcPre : L.hcPost) / 2; // couple figures ÷ 2
    const healthcare = (isSurvivor
      ? hcPer(survAge, false)
      : single ? hcPer(ageA, workingA) : hcPer(ageA, workingA) + hcPer(ageB, workingB)) * 12 * healthFactor;

    // Location basis: floor applies to living + healthcare together (housing excluded — Wave 2).
    const _floorBase = nonHousingBase + healthcare;

    return { nonHousingBase, healthcare, housing, lifestyleSteps: cal != null ? lifestyleStepDelta(i.lifestyleSteps, cal) : 0, events: 0, _floorBase };
  }

  // ── INCOME basis (default) ──────────────────────────────────────────────────
  // targetPct is reframed as the NON-HOUSING share of income (Wave 2, Task 4).
  // Default changed: 0.40 → 0.28 in RetirementCalculator.jsx.
  const smile = smileMultiplier(ageA, retireAgeA, i.spendingShape);
  const nonHousingBase = i.incomeHH * i.targetPct * smile * spendMult;
  const perPersonHC = Math.max(0, (i.hcPre - i.hcPost)) / 2;
  // Task 8: count a person in the pre-65 ACA bridge only if under 65 AND not working
  // (a still-working spouse carries employer insurance). A survivor is retired.
  const under65 = isSurvivor
    ? (survAge < MEDICARE_ELIGIBILITY_AGE ? 1 : 0)
    : ((ageA < MEDICARE_ELIGIBILITY_AGE && !workingA) ? 1 : 0) + ((ageB < MEDICARE_ELIGIBILITY_AGE && !workingB) ? 1 : 0);
  // The income target already holds today's health costs. What is added on top is (a) the
  // before-65 insurance bridge, as before, and (b) the part of every health cost that outruns
  // prices: the household's health costs today times (growth factor - 1).
  const single = isSurvivor || i.status === "single";
  const hcToday = (age, working) => ((age < MEDICARE_ELIGIBILITY_AGE && !working) ? i.hcPre : i.hcPost) / 2; // couple figures / 2
  const healthToday = (isSurvivor
    ? hcToday(survAge, false)
    : single ? hcToday(ageA, workingA) : hcToday(ageA, workingA) + hcToday(ageB, workingB)) * 12;
  const healthcare = perPersonHC * under65 * 12 + (Number(healthToday) || 0) * (healthFactor - 1);

  // Income basis: floor applies to income*targetPct ONLY (not healthcare, not housing).
  const _floorBase = nonHousingBase;

  return { nonHousingBase, healthcare, housing, lifestyleSteps: cal != null ? lifestyleStepDelta(i.lifestyleSteps, cal) : 0, events: 0, _floorBase };
}

/**
 * Compose a spending need from its parts.
 *
 * The 35 % safety floor is applied against `floorBase` (defaults to the full
 * component sum).  This parameter exists solely to honour the income-basis
 * convention where the floor multiplies income*targetPct but the liveSav
 * offset is subtracted from income*targetPct + healthcare.
 *
 * @param {{ nonHousingBase: number, healthcare: number, housing: number,
 *            lifestyleSteps: number, events: number, _floorBase?: number }} parts
 * @param {number} [liveSav=0]   - Annual rent-savings from an inherited home
 * @returns {number}
 */
export function composeNeed(parts, liveSav = 0) {
  const { nonHousingBase, healthcare, housing, lifestyleSteps, events } = parts;
  const nonHousingTotal = nonHousingBase + healthcare + lifestyleSteps + events;
  const floorBase = parts._floorBase != null ? parts._floorBase : nonHousingBase + healthcare;

  // Floor policy (Wave 2, Task 4 — confirmed, do not revert):
  // The 0.35 safety floor and live-in savings credit apply to NON-HOUSING
  // essentials only.  Housing (rent / mortgage P&I / property tax / insurance /
  // maintenance) is a hard obligation added in full OUTSIDE the floor.
  const nonHousing = Math.max(ESSENTIAL_SPENDING_FLOOR * floorBase, nonHousingTotal - liveSav);
  return nonHousing + (Number(housing) || 0);
}

/**
 * Apply the stress-test return schedule for a given year index.
 *
 * Schedule:
 *   y <= 2 → STRESS_EARLY_DROP (-0.10)
 *   y <= 5 → realReturn - 0.02
 *   y >  5 → realReturn
 *
 * Single source of truth — simulate.js imports this rather than defining its own.
 *
 * @param {number} realReturn  - The base real return rate
 * @param {number} yearIndex   - Year index (0-based) within the simulation
 * @returns {number}
 */
export function stressReturnForYear(realReturn, yearIndex) {
  if (yearIndex < STRESS_EARLY_YEARS) return STRESS_EARLY_DROP;
  if (yearIndex < STRESS_EARLY_YEARS + STRESS_LATER_YEARS) return realReturn - STRESS_LATER_HAIRCUT;
  return realReturn;
}

/**
 * Resolve the per-year portfolio return for a simulation step.
 *
 * Resolution order:
 *   1. If ssOpt.returns is provided, use ssOpt.returns[y] (falling back to
 *      i.realReturn if the array has no entry at y). MC paths win — always first.
 *   2. Else if ssOpt.stress is set, apply the stress schedule via
 *      stressReturnForYear(realReturn, y). Stress wins over the return model.
 *   3. Else delegate to resolveYearReturn(i, y, ctx) which applies the
 *      returnModel (blended / glidepath / byBucket). Blended default returns
 *      i.realReturn — byte-identical to pre-Task-5 behavior.
 *
 * Wave 3 Task 5: extended signature to accept ctx = { yearsToRetire,
 * totalAccumYears, buckets } so glidepath and byBucket can resolve per-year.
 * ctx defaults to {} so every existing call site without ctx still compiles.
 *
 * @param {{ realReturn: number, returnModel?: object }} i   - Inputs object
 * @param {number} y                   - Year index (0-based) within the simulation
 * @param {{ returns?: number[], stress?: boolean }} ssOpt - Scenario options
 * @param {{ yearsToRetire?: number, totalAccumYears?: number, buckets?: object }} [ctx]
 * @returns {number}
 */
export function yearReturn(i, y, ssOpt, ctx = {}) {
  // Investment costs (i.annualFee) come off every path: sampled, stressed or modeled.
  if (ssOpt.returns) {
    return netOfFee(i, ssOpt.returns[y] ?? i.realReturn);
  }
  if (ssOpt.stress) {
    return netOfFee(i, stressReturnForYear(i.realReturn, y));
  }
  return netOfFee(i, resolveYearReturn(i, y, ctx));
}
