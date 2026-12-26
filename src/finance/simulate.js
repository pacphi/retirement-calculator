import { TAX_YEAR, GUARDRAIL_DEFAULTS, DEFAULT_PENSION_TYPE } from "../retirementData.js";
import { composeNeed, healthCostFactor, spendingComponents, yearReturn } from "./seams.js";
import { netOfFee } from "./returns.js";
import { drsMultiplier } from "./ruleConstants.js";
import { nextSpendingMultiplier } from "./guardrails.js";
import { housingCostForYear, resolveDwelling } from "./housing.js";
import { calculateFederalTaxYear } from "./tax.js";
import { pensionKindFor, residenceTaxForYear, ssExemptShareFor } from "./residenceTax.js";
import { ownBenefitAtClaimMonthly, piaEstimate, spousalBenefitAtClaimMonthly } from "./socialSecurity.js";
import {
  drsEligibilityNote, pensionERF, resolveAfc, survivorOptionFactor,
  genericPensionAnnual, fersEligibilityNote, fersPensionAnnual,
  calstrsPensionAnnual, calstrsEligibilityNote,
  calpersPensionAnnual, calpersEligibilityNote,
  txTrsPensionAnnual, txTrsEligibilityNote,
  nystrsPensionAnnual, nystrsEligibilityNote,
  ohioStrsPensionAnnual, ohioStrsEligibilityNote,
  militaryPensionAnnual, militaryEligibilityNote,
  pensionColaRule, pensionRealFactor,
} from "./pension.js";
import { ltcSpendForYear, oneTimeSpendForYear, travelSpendForYear } from "./events.js";
import { householdRequiredMinimum, pretaxShareOfA } from "./rmd.js";
import { activeJurisdiction } from "./jurisdiction.js";
import { contributionPlan, realRaiseFactor, savingsGrowthFactor, simpleSavingsShare } from "./contributions.js";
import { seedBuckets, splitWithdrawal, DEFAULT_WITHDRAWAL_ORDER } from "./buckets.js";

export function benefits(i) {
  // The income-based estimate is 0 for a job that does not pay into Social Security
  // (see ssJobCovered); a statement figure is always used as entered.
  const piaA = i.ssModeA === "statement" ? (Number(i.ssFraA) || 0) / 12 : piaEstimate(i, "A");
  const piaB = i.ssModeB === "statement" ? (Number(i.ssFraB) || 0) / 12 : piaEstimate(i, "B");
  const ownA = ownBenefitAtClaimMonthly(piaA, i.claimA) * 12;
  const ownB = ownBenefitAtClaimMonthly(piaB, i.claimB) * 12;
  // A spousal benefit is payable only once the higher earner (the "worker") has filed. So it
  // starts at the LATER of the spouse's own claim and the worker's claim, and its early-claim
  // reduction is set by the spouse's age on that later date. Until then the spouse receives
  // only their own benefit. (Simplified: the engine pays the larger of own and spousal, not
  // SSA's own-benefit-plus-excess computation.)
  const ageGap = (Number(i.ageA) || 0) - (Number(i.ageB) || 0); // A's age minus B's age
  const spousalStartAgeA = Math.max(i.claimA, i.claimB + ageGap); // A's age when B has filed
  const spousalStartAgeB = Math.max(i.claimB, i.claimA - ageGap); // B's age when A has filed
  const spousalA = piaB > piaA ? spousalBenefitAtClaimMonthly(piaB, spousalStartAgeA) * 12 : 0;
  const spousalB = piaA > piaB ? spousalBenefitAtClaimMonthly(piaA, spousalStartAgeB) * 12 : 0;
  const ssA = Math.max(ownA, spousalA);
  const ssB = Math.max(ownB, spousalB);
  // pensionType selects the formula behind i.pensionOn: "drs" (Washington State DRS, the
  // original/legacy default), "fers" (federal FERS), "calstrs", "calpers", "txtrs" (Texas TRS),
  // "nystrs" (NYSTRS Tier 6), "ohiostrs" (Ohio STRS), "military" (Legacy High-3 / BRS via
  // i.militaryPlan), or "generic" (any other employer pension — a user-entered monthly benefit,
  // no formula). i.calstrsTier / i.calpersTier select the benefit tier for those two systems --
  // deliberately SEPARATE fields (not a shared i.pensionTier), since their tier value domains
  // don't overlap ("2at60"/"2at62" vs "classic2at55"/"pepra2at62") and a shared field would go
  // stale (and silently drive the wrong table) when switching between the two types. Absent
  // pensionType defaults to "drs" so existing callers/tests that only set pensionOn keep the
  // original behavior. Systems where phase 0's research found no public factor table for the
  // early/reduced path (Ohio STRS) or no survivor-factor table (CalSTRS, CalPERS) only compute
  // what's actually sourced — see the per-function comments in pension.js.
  const pensionType = i.pensionType || DEFAULT_PENSION_TYPE;
  // erf (early-retirement factor) is DRS-only: it stays 1 for every other pensionType because
  // txtrs/nystrs/etc. already bake their own reduction into `pension` inside their formula
  // functions. Do NOT reuse `erf` generically to reduce a non-DRS pension a second time --
  // that would double-apply the reduction.
  let pension = 0, erf = 1, pensionNote = "";
  // Calendar year of the first pension payment (the base year for a pension already being paid).
  const pensionStartYear = TAX_YEAR + Math.max(0, (Number(i.pensionAge) || 0) - (Number(i.ageB) || 0));
  if (i.pensionOn) {
    switch (pensionType) {
      case "fers":
        pension = fersPensionAnnual(i.pensionAge, i.pYears, resolveAfc(i));
        pensionNote = fersEligibilityNote(i.pensionAge, i.pYears);
        break;
      case "calstrs": {
        const tier = i.calstrsTier || "2at60";
        pension = calstrsPensionAnnual(i.pensionAge, i.pYears, resolveAfc(i), tier);
        pensionNote = calstrsEligibilityNote(i.pensionAge, i.pYears, tier);
        break;
      }
      case "calpers": {
        const tier = i.calpersTier || "classic2at55";
        pension = calpersPensionAnnual(i.pensionAge, i.pYears, resolveAfc(i), tier);
        pensionNote = calpersEligibilityNote(i.pensionAge, i.pYears, tier);
        break;
      }
      case "txtrs":
        pension = txTrsPensionAnnual(i.pensionAge, i.pYears, resolveAfc(i));
        pensionNote = txTrsEligibilityNote(i.pensionAge, i.pYears);
        break;
      case "nystrs":
        pension = nystrsPensionAnnual(i.pensionAge, i.pYears, resolveAfc(i));
        pensionNote = nystrsEligibilityNote(i.pensionAge, i.pYears);
        break;
      case "ohiostrs":
        // STRS Ohio's service requirement depends on the calendar year the pension starts.
        pension = ohioStrsPensionAnnual(i.pensionAge, i.pYears, resolveAfc(i), pensionStartYear);
        pensionNote = ohioStrsEligibilityNote(i.pensionAge, i.pYears, pensionStartYear);
        break;
      case "military":
        pension = militaryPensionAnnual(i.pYears, resolveAfc(i), i.militaryPlan || "highThree");
        pensionNote = militaryEligibilityNote(i.pYears);
        break;
      case "generic":
        pension = genericPensionAnnual(i.genericPensionMonthly);
        break;
      case "drs":
      default: {
        erf = pensionERF(i.pensionAge, i.pYears, i.plan);
        pensionNote = drsEligibilityNote(i.pensionAge, i.pYears, i.plan);
        const multiplier = drsMultiplier(i.plan);
        const monthlyAfc = resolveAfc(i) / 12;
        pension = multiplier * i.pYears * monthlyAfc * erf * 12;
      }
    }
  }
  return { piaA, piaB, ssA, ssB, ownA, ownB, spousalStartAgeA, spousalStartAgeB, pension, erf, pensionNote };
}

// profile: a typed US_STATE_TAX or INTL_TAX entry, or null for the flat fallback.
// When profile is provided the year is a full-retirement year (no wages), so the
// federal engine is called with stateRate:0 and residenceTaxForYear adds the typed
// residence layer on top. The federal engine is NEVER forked.
// flatStateRate: optional per-year override for the flat-path stateRate (used in
// working years to apply the work-state wageRate instead of i.taxRate).
// tradFracForDraw: the per-draw ordinary share. Wave 3 D1 makes this order-dependent —
// callers pass a function of the gross draw (deferred portion / total under the active
// withdrawal order). Working-year/flat callers (wd=0) pass a constant i.tradFrac so their
// behavior is unchanged. Defaults to i.tradFrac when not supplied.
// residence: what the residence-tax layer needs to know about the household this year:
// { ssExemptShare, ages }. ssExemptShare is the share of the year's Social Security paid to
// people old enough to be exempt from the residence's tax on benefits (0 unless a curated
// profile has an age rule). ages lists the age of each person in the tax household (one age
// for a single or surviving filer), which a model-computed state table needs. A bare number
// is still accepted and read as ssExemptShare.
// gainsForDraw: the long-term capital gains realized by a gross draw (the growth part of what
// comes out of the taxable account). Omitted by callers with no taxable-account basis to track.
const residenceCtx = (i, aA, aB, status, residence) => {
  const r = typeof residence === "number" ? { ssExemptShare: residence } : (residence || {});
  return {
    _ctx: true,
    ssExemptShare: r.ssExemptShare ?? 0,
    status,
    ages: r.ages ?? (status === "single" ? [aA] : [aA, aB]),
    pensionKind: pensionKindFor(i.pensionType || DEFAULT_PENSION_TYPE),
  };
};

const taxForYear = (i, aA, aB, wages, pens, rent, ss, grossWithdrawal, statusOverride, year, profile, flatStateRate = null, tradFracForDraw = null, residence = 0, gainsForDraw = null) => {
  const tradFrac = tradFracForDraw ? tradFracForDraw(grossWithdrawal) : (Number(i.tradFrac) || 0);
  const capitalGains = gainsForDraw ? gainsForDraw(grossWithdrawal) : 0;
  if (profile) {
    // Typed retirement path: federal (stateRate:0) + residence layer composed separately.
    const fedResult = calculateFederalTaxYear({
      status: statusOverride || i.status,
      ageA: aA,
      ageB: aB,
      wages,
      pension: pens,
      rental: rent,
      socialSecurity: ss,
      grossWithdrawal,
      tradFrac,
      capitalGains,
      year,
      inflation: i.inflation,
      stateRate: 0,
    });
    // Thread the deferred-withdrawal share into the residence base so income-type
    // rules (taxesTradWithdrawal, pensionExclusion) apply to the correct slice.
    const deferredWithdrawal = grossWithdrawal * tradFrac;
    // The withdrawal solver calls this dozens of times a year with the same household, so it
    // passes the residence context ready-made (residence._ctx) instead of rebuilding it.
    const rc = residence && residence._ctx ? residence : residenceCtx(i, aA, aB, statusOverride || i.status, residence);
    const residenceTax = residenceTaxForYear(profile, {
      isRetirement: true,
      ss,
      ssTaxablePortion: fedResult.taxableSocialSecurity,
      ssExemptShare: rc.ssExemptShare,
      status: rc.status,
      ages: rc.ages,
      pensionKind: rc.pensionKind,
      // Wages reach this path only for a model-computed state profile (working years in a
      // curated state stay on the flat wage-rate path below); curated profiles ignore them.
      wages,
      pension: pens,
      deferredWithdrawal,
      // Rental income is ordinary income to the state or country of residence too.
      otherOrdinary: rent,
      // Realized gains: counted by a model-computed state profile only (as other income).
      capitalGains,
    });
    return fedResult.federalTax + residenceTax;
  }
  // Flat path: use flatStateRate if provided (working-year wage face), else fall back to i.taxRate.
  return calculateFederalTaxYear({
    status: statusOverride || i.status,
    ageA: aA,
    ageB: aB,
    wages,
    pension: pens,
    rental: rent,
    socialSecurity: ss,
    grossWithdrawal,
    tradFrac,
    capitalGains,
    year,
    inflation: i.inflation,
    stateRate: flatStateRate ?? i.taxRate,
  }).tax;
};

const solveWithdrawal = (i, aA, aB, wages, pens, rent, ss, need, bal, statusOverride, year, profile, flatStateRate = null, tradFracForDraw = null, residence = 0, gainsForDraw = null) => {
  const income = wages + pens + rent + ss;
  // Build the residence context once; every step of the search below reuses it.
  if (profile) residence = residenceCtx(i, aA, aB, statusOverride || i.status, residence);
  const taxNoWithdrawal = taxForYear(i, aA, aB, wages, pens, rent, ss, 0, statusOverride, year, profile, flatStateRate, tradFracForDraw, residence, gainsForDraw);
  if (income - taxNoWithdrawal >= need) return { withdrawal: 0, tax: taxNoWithdrawal };
  let lo = 0;
  let hi = Math.max(0, bal);
  const covers = (withdrawal) =>
    income + withdrawal - taxForYear(i, aA, aB, wages, pens, rent, ss, withdrawal, statusOverride, year, profile, flatStateRate, tradFracForDraw, residence, gainsForDraw) >= need;
  const taxAtHi = taxForYear(i, aA, aB, wages, pens, rent, ss, hi, statusOverride, year, profile, flatStateRate, tradFracForDraw, residence, gainsForDraw);
  if (income + hi - taxAtHi < need) return { withdrawal: hi, tax: taxAtHi };
  for (let n = 0; n < 32; n++) {
    const mid = (lo + hi) / 2;
    if (covers(mid)) hi = mid;
    else lo = mid;
  }
  return { withdrawal: hi, tax: taxForYear(i, aA, aB, wages, pens, rent, ss, hi, statusOverride, year, profile, flatStateRate, tradFracForDraw, residence, gainsForDraw) };
};

export function spendingNeed(i, ageA, ageB, liveSav = 0, isSurvivor = false, survivorAge = null, ctx = {}) {
  const parts = spendingComponents(i, ageA, ageB, { isSurvivor, survivorAge, ...ctx });
  return composeNeed(parts, liveSav);
}

// Internal helper: computes spendingNeed with an explicit guardrail multiplier.
function spendingNeedWithMult(i, ageA, ageB, isSurvivor, survAge, baseCtx, spendMult) {
  const parts = spendingComponents(i, ageA, ageB, { isSurvivor, survivorAge: survAge, ...baseCtx, spendMult });
  return composeNeed(parts, 0);
}

export function simulate(i, ssOpt) {
  const haircut = ssOpt.haircut == null ? 1 : ssOpt.haircut;
  const cutYear = ssOpt.cutYear == null ? 9999 : ssOpt.cutYear;
  const {
    ssA: ssAfull, ssB: ssBfull, ownA: ssAown, ownB: ssBown, spousalStartAgeA, spousalStartAgeB, pension: pensFull,
  } = benefits(i);
  const horizon = Number(i.horizonAge) || 95;
  const end = Math.max(0, Math.max(horizon - i.ageA, horizon - i.ageB));
  // Wave 3 D1: three real sub-balances {taxable, deferred, roth}, drawn in a tax-smart
  // withdrawal order (default taxable→deferred→roth). RMDs act on the deferred bucket only.
  // The deferred bucket is still the IRS "prior year-end" RMD base. `bal` is a derived
  // mirror (sum of buckets) refreshed after every mutation so depletion/rows read it.
  const balOf = (b) => b.taxable + b.deferred + b.roth;
  const order = i.withdrawalOrder || DEFAULT_WITHDRAWAL_ORDER;
  let buckets = i.initialBuckets ? { ...i.initialBuckets } : seedBuckets(Number(i.savings) || 0, i.bucketSplit);
  let bal = balOf(buckets);
  let defBal;
  // Required withdrawals are figured per person. shareA is person A's part of the pre-tax pool.
  const pretaxShareA = pretaxShareOfA(i);
  // Cost basis of the taxable account: the part that is the owner's own money and is not taxed
  // again. Growth above it is a capital gain when withdrawn. Inputs that carry no basis share
  // (unit callers) are treated as all basis, i.e. no gains.
  const basisShare = i.taxableBasisShare == null || i.taxableBasisShare === "" ? 1 : Math.min(1, Math.max(0, Number(i.taxableBasisShare) || 0));
  let taxableBasis = buckets.taxable * basisShare;
  const gainRatioNow = () => (buckets.taxable > 0 ? Math.max(0, 1 - taxableBasis / buckets.taxable) : 0);
  let depAge = null;
  let fullyRetAge = null;
  let balAtFullRet = null;
  const rows = [];

  // Task 6 (Wave 3): Guyton-Klinger guardrail carry-forward.
  // spendMult starts at 1; when strategy is "guardrails" it steps each year based
  // on the prior-year withdrawal rate vs the SWR bands. When "fixed" (default),
  // spendMult stays 1 and nothing changes — byte-identical to pre-Task-6 behaviour.
  const guardrailsOn = i.spendingStrategy === "guardrails";
  const guardrailBands = (guardrailsOn && i.guardrails) ? i.guardrails : GUARDRAIL_DEFAULTS;
  let spendMult = 1;
  let prevWd = 0;   // prior-year gross withdrawal (for rate computation)
  let prevBal = bal; // prior-year start-of-year balance

  // Life-expectancy model: derive each spouse's death year, who survives, and the
  // first/last death. The plan stops at the last death (capped by the horizon).
  const lifeOn = !!(i.life && i.life.on);
  const dYearA = lifeOn ? TAX_YEAR + (Number(i.life.deathAgeA) - i.ageA) : Infinity;
  const dYearB = lifeOn ? TAX_YEAR + (Number(i.life.deathAgeB) - i.ageB) : Infinity;
  const firstDeathCal = Math.min(dYearA, dYearB);
  const survivorIsA = dYearA >= dYearB; // A outlives (or ties) B
  const lifePensionPct = lifeOn ? Number(i.life.pensionPct ?? 0) : 0;

  // Both the joint-and-survivor election below and the pre-retirement death benefit
  // that follows it are DRS-specific mechanics (WA DRS's published age-difference
  // option factors and the RCW 41.32.895 statutory annuity). FERS uses a flat
  // 10%/5% survivor-cost mechanic instead (see docs/research/pension-systems-data.md
  // §2), and a generic pension's survivor terms are whatever the user's own plan
  // says — neither is modeled here, so both stay gated to pensionType "drs" rather
  // than misapplying DRS's actuarial table to a different plan's benefit.
  const pensionTypeForSurvivor = i.pensionType || DEFAULT_PENSION_TYPE;
  const isDrsPension = pensionTypeForSurvivor === "drs";

  // DRS joint-and-survivor pricing. Electing a survivor percentage is not free:
  // the member's benefit is permanently reduced by the published option factor
  // (member − beneficiary age difference; the member is spouse B). If the
  // beneficiary (A) dies first, DRS restores the single-life amount ("pop-up").
  const survElectPct = lifeOn ? lifePensionPct : Number(i.survivor?.pensionPct ?? 0);
  const jsElected = isDrsPension && !!i.pensionOn && survElectPct > 0 && (lifeOn || !!(i.survivor && i.survivor.on));
  const jsFactor = jsElected ? survivorOptionFactor(survElectPct, i.ageB - i.ageA) : 1;

  // RCW 41.32.895-style pre-retirement death benefit: if the vested member (B)
  // dies before her pension starts and the spouse survives her, the spouse is
  // entitled to a LIFETIME annuity — the earned benefit reduced as a 100%
  // joint-survivor election, early-retirement-reduced if she wasn't yet
  // eligible (deferred to her would-be 65 for an unreduced benefit when the
  // early-eligibility guards fail). Planning-grade; not gated on the elected
  // survivor percentage because the statute grants it regardless. DRS-only —
  // see isDrsPension above.
  let preRetSurv = null;
  if (isDrsPension && lifeOn && i.pensionOn && dYearB < dYearA && Number(i.life.deathAgeB) < i.pensionAge) {
    const vested = i.pYears >= (i.plan === 3 ? 10 : 5);
    if (vested) {
      const deathAgeB = Number(i.life.deathAgeB);
      const earlyStartAge = Math.max(55, deathAgeB);
      const erfEarly = pensionERF(earlyStartAge, i.pYears, i.plan);
      const startAgeB = erfEarly > 0 ? earlyStartAge : 65;
      const erfAtStart = erfEarly > 0 ? erfEarly : 1;
      const mult = drsMultiplier(i.plan);
      preRetSurv = {
        startAgeB,
        startCal: TAX_YEAR + (startAgeB - i.ageB),
        annual: mult * i.pYears * (resolveAfc(i) / 12) * erfAtStart * 12 * survivorOptionFactor(100, i.ageB - i.ageA),
      };
    }
  }
  const endEff = lifeOn
    ? Math.min(end, Math.max(0, Math.max(dYearA, dYearB) - TAX_YEAR))
    : end;

  const retireAgeA = Math.max(i.stopA, i.stopB + (i.ageA - i.ageB));

  // What the pension buys after it starts. Each plan's cost-of-living rule comes from the
  // registry; a pension that rises by less than prices shrinks in today's dollars each year.
  // The clock starts at the first payment, or today for a pension already being paid.
  // i.calstrsFloorOn === false shows a CalSTRS pension without the 85% purchasing-power
  // payments, which CalSTRS does not guarantee. Absent or true keeps them (the default).
  const colaRule = pensionColaRule(i.pensionType, { unguaranteedFloor: i.calstrsFloorOn !== false });
  const pensionStartAgeB = Math.max(Number(i.pensionAge) || 0, i.ageB);
  const pensionColaFactor = (rule, yearsPaid, ageAtStart, yearsUntilStart, startBenefit) => pensionRealFactor(rule, {
    yearsPaid, ageAtStart, inflation: i.inflation, userCola: i.genericCola, startBenefit, yearsUntilStart,
  });

  for (let y = 0; y <= endEff; y++) {
    const aA = i.ageA + y;
    const aB = i.ageB + y;
    const cal = TAX_YEAR + y;
    const workA = aA < i.stopA;
    const workB = aB < i.stopB;
    const salA = workA ? i.incomeA : 0;
    const salB = workB ? i.incomeB : 0;
    const wages = salA + salB;
    // Pop-up: beneficiary (A) died first while the member (B) lives — restore single life.
    const jsPopUp = lifeOn && cal >= dYearA && cal < dYearB;
    const pensColaFac = i.pensionOn && aB >= i.pensionAge
      ? pensionColaFactor(colaRule, aB - pensionStartAgeB, pensionStartAgeB, pensionStartAgeB - i.ageB, pensFull)
      : 1;
    const pens = preRetSurv && cal >= dYearB
      ? (cal >= preRetSurv.startCal
        ? preRetSurv.annual * pensionColaFactor(colaRule, cal - preRetSurv.startCal, preRetSurv.startAgeB, preRetSurv.startCal - TAX_YEAR, preRetSurv.annual)
        : 0)
      : (i.pensionOn && aB >= i.pensionAge ? pensFull * (jsPopUp ? 1 : jsFactor) * pensColaFac : 0);
    const ssFac = cal >= cutYear ? haircut : 1;
    // Own benefit from the person's own claim age; the spousal amount (if larger) only once
    // the other spouse has filed too.
    const ssAy = aA >= i.claimA ? (aA >= spousalStartAgeA ? ssAfull : ssAown) * ssFac : 0;
    const ssBy = aB >= i.claimB ? (aB >= spousalStartAgeB ? ssBfull : ssBown) * ssFac : 0;
    const isSurvivor = lifeOn
      ? cal >= firstDeathCal
      : !!(i.survivor && i.survivor.on && cal >= Number(i.survivor.year));
    let ssAyEff = ssAy;
    let ssByEff = ssBy;
    if (isSurvivor) {
      const larger = Math.max(ssAy, ssBy);
      ssAyEff = larger;
      ssByEff = 0;
    }
    const yearStatus = isSurvivor ? "single" : i.status;
    // DRS survivor annuity: the pension steps down to the elected percentage only
    // once the pension-holder (spouse B) has died. If B is the survivor it stays
    // whole. Legacy survivor model lacks an identity, so it reduces from the death
    // year as before.
    const pensHolderDead = lifeOn ? cal >= dYearB : isSurvivor;
    const survPensionPct = lifeOn ? lifePensionPct : Number(i.survivor?.pensionPct ?? 0);
    // isDrsPension-gated, same as jsElected/preRetSurv above: a non-DRS pension has no
    // survivor-reduction mechanic modeled here, so it must NOT step down on the holder's
    // death (the FERS/CalSTRS/etc. UI copy says exactly this).
    const pensEff = preRetSurv && cal >= dYearB
      ? pens
      : (isDrsPension && pensHolderDead ? pens * (survPensionPct / 100) : pens);
    let rent = 0;
    let sellLump = 0;
    // Task 5 (Wave 2): track the first active "live" entry so we can build an
    // inheritedOwnOverride below. Only the first active entry is used (one home at a time).
    let inheritedOwnOverride = null;
    for (const p of (i.inher || [])) {
      if (p.type === "rent" && cal >= p.year) rent += p.rent;
      if (p.type === "live" && cal > p.year && inheritedOwnOverride === null) {
        // Year+1 convention: skip the relocation/transition year (same as the old liveSav logic).
        // Build an owned-tenure override using the inherited home's value and the household's
        // insurance/maintenance rates. Property-tax rate comes from activePropertyTaxRate,
        // which is already 0 for international properties (Austria) per Task 4 / plan.js.
        // The old flat liveSav credit is REMOVED here — the override replaces it with an
        // explicit owned carrying cost, preventing double-counting.
        inheritedOwnOverride = {
          tenure: "own",
          homeValue: p.homeValue || 0,
          insuranceAnnual: i.housing?.insuranceAnnual || 0,
          maintenancePct: p.ownRate || (i.housing?.maintenancePct || 0),
          place: p.place,
        };
      }
      if (p.type === "sell" && cal === p.year) sellLump += p.sell;
    }
    // Per-year jurisdiction: compute once per year; used for housing property-tax rate
    // and for the tax face (working-year wage rate vs. retirement typed profile).
    // I2 (known limitation, deferred to Task 10 docs): the cost-of-living BASKET does not
    // switch work↔retire here — workLoc is a US tax-state code, not a LOCATIONS basket entry,
    // so a clean work-location basket isn't modeled. Working-years cost basis stays as-is.
    const jur = activeJurisdiction(i, cal);

    // Resolve the effective housing inputs for this year (Task 8).
    // The inline block has been extracted to resolveDwelling() in housing.js (Wave 2.5 Task 2).
    // ctx carries the two loop-locals that are also used outside the dwelling block
    // (inheritedOwnOverride from the inher loop; propertyTaxRate from activeJurisdiction).
    const dw = resolveDwelling(i, cal, { inheritedOwnOverride, propertyTaxRate: jur.propertyTaxRate });
    const effectiveHousing = dw.housing;
    sellLump += dw.sellLump;
    const keepRentalIncome = dw.keepRentalIncome;
    const keepMortgageCost = dw.keepMortgageCost;

    // Task 8 "keep" transition: the kept work home is a rental. Its gross rental income
    // joins the rental path (taxed as rental, same as inherited-rental income); its
    // continuing mortgage P&I is an extra spending obligation (landlord cost).
    rent += keepRentalIncome;
    const extraSpend =
      travelSpendForYear(i.travel, cal)
      + oneTimeSpendForYear(i.events, cal, { includeEmergent: ssOpt.includeEmergent ?? false })
      + ltcSpendForYear(i.ltc, aA, i.ltcAnnual) * healthCostFactor(i, cal)
      + keepMortgageCost;
    const survAge = lifeOn && isSurvivor ? (survivorIsA ? aA : aB) : null;
    // Wave 2 (Task 4): thread inflation + activePropertyTaxRate so housingCostForYear
    // inside spendingComponents can deflate mortgage P&I and compute property tax.
    // i.inflation is a real engine input that deflates nominal P&I only — it does
    // not compound rent, insurance, maintenance, or any other spending line.
    //
    // Task 5: when a live-in inheritance is active, override with inheritedOwnOverride.
    // Task 8: use the jurisdiction's propertyTaxRate (work state in working years,
    // retire state from relocationYear on). Inherited-owned overrides keep rate=0
    // (PROP.ownRate already bundles all carrying costs).
    const overrideActive = dw.overrideActive;
    const iEffective = (effectiveHousing !== i.housing) ? { ...i, housing: effectiveHousing } : i;
    // I1 fix: PROP.ownRate already bundles property tax + insurance + maintenance into
    // maintenancePct, so don't apply the state property-tax rate again to an inherited
    // owned home — that would double-count property tax. The inherited owned carrying cost
    // is therefore ownRate × homeValue exactly, for both international and US homes.
    const effPropertyTaxRate = overrideActive ? 0 : jur.propertyTaxRate;
    // Task 6: step the guardrail multiplier using the prior year's withdrawal rate,
    // then pass it into spendingNeed so it scales nonHousingBase only.
    // Only step when there was an actual withdrawal (prevWd > 0): a zero-withdrawal
    // year (guaranteed income covers the need) has no rate signal — hold the multiplier.
    // This prevents spurious "raise" triggers during working years and surplus years.
    if (guardrailsOn && y > 0 && prevWd > 0 && prevBal > 0) {
      const wr = prevWd / prevBal;
      ({ multiplier: spendMult } = nextSpendingMultiplier({
        multiplier: spendMult,
        withdrawalRate: wr,
        baseRate: i.swr,
        bands: guardrailBands,
      }));
    }
    const spendCtx = {
      retireAgeA,
      cal,
      inflation: i.inflation,
      propertyTaxRate: effPropertyTaxRate,
      // Task 8 (v3 §4): the pre-65 ACA healthcare bridge applies ONLY to a person who is
      // NOT working — while employed they carry employer insurance. Thread each spouse's
      // working flag so spendingComponents can gate the bridge per person instead of by age
      // alone (which wrongly fired the bridge during still-employed pre-65 years).
      workingA: workA,
      workingB: workB,
      // Task 6: pass the carried multiplier; seams applies it to nonHousingBase only.
      // When guardrailsOn is false, spendMult === 1 → no-op, byte-identical output.
      spendMult,
    };
    const need = spendingNeedWithMult(iEffective, aA, aB, isSurvivor, survAge, spendCtx, spendMult)
      + extraSpend;
    // Wave 3 Task 5: build the return-model context for glidepath / byBucket.
    // yearsToRetire: years remaining until the last spouse stops working (clamped ≥ 0).
    // totalAccumYears: total working years from simulation start to full retirement.
    // buckets: current bucket balances BEFORE this year's growth (pre-growth basis for byBucket).
    const yearsToRetireNow = Math.max(0, retireAgeA - aA);
    const totalAccumYears = Math.max(0, retireAgeA - i.ageA);
    const returnCtx = { yearsToRetire: yearsToRetireNow, totalAccumYears, buckets: { ...buckets } };
    const yr = yearReturn(i, y, ssOpt, returnCtx);
    // The deferred pool's prior year-end value is the IRS base for this year's RMD,
    // captured BEFORE growth (Wave 3 D1: this is buckets.deferred).
    const defBalStart = buckets.deferred;
    const growth = bal * yr; // investment growth this year (excludes the sale lump)
    // Grow each bucket by the year return; sale proceeds land in taxable (sale proceeds
    // are taxable savings, not deferred).
    buckets.taxable = buckets.taxable * (1 + yr) + sellLump;
    taxableBasis += sellLump; // sale proceeds arrive as cash: all of it is basis
    buckets.deferred = buckets.deferred * (1 + yr);
    buckets.roth = buckets.roth * (1 + yr);

    // Compute the authoritative per-bucket split on the rrf-scaled streams BEFORE applying
    // the affordability cap. In Simple mode the plan just carries `i.contrib` (the
    // plannedContrib already applied realRaiseFactor via plannedContribution). In Detailed
    // mode the streams have been rrf-scaled inside plannedContribution's scaled copy;
    // we need the same scaled copy here so bucket totals are consistent.
    // rrf: real raises. savingsGrowthFactor: 1 when savings keep pace with prices (the default),
    // shrinking when the user saves the same number of dollars every year.
    const rrf = realRaiseFactor(i.realRaise ?? 0, y) * savingsGrowthFactor(i, y);
    // Simple mode: savings follow the pay that funds them (each working spouse's share of
    // household pay), so they stop when that person stops working.
    const scaledI = (i.contribMode ?? "simple") === "detailed"
      ? { ...i, contribStreams: (i.contribStreams || []).map((s) => ({ ...s, amount: (Number(s.amount) || 0) * rrf })) }
      : { ...i, contrib: (Number(i.contrib) || 0) * simpleSavingsShare(i, workA, workB) * rrf };
    // magi: this year's income before any withdrawal, used for the Roth IRA income test.
    const plannedSplit = contributionPlan(scaledI, { ageA: aA, ageB: aB, year: cal, magi: wages + pensEff + rent, status: yearStatus });
    const plannedContrib = plannedSplit.total;
    // yearProfile: typed profile for retirement years; null for working years (flat path).
    // Working-year state tax uses the work-state wageRate (0 for WA) via flatStateRate.
    // This fixes a pre-Task-8 bug where i.taxRate (the retire location's addlTaxRate,
    // e.g. 0.05 for Austria) was incorrectly applied to working years spent in WA.
    // A model-computed state profile covers wages too, so it is used in working years as well.
    const yearProfile = (jur.isRetirement || jur.profile?.basis === "model") ? jur.profile : null;
    // Working years: use the work-state wageRate as the flat stateRate; retirement years
    // with a typed profile use stateRate:0 + residenceTaxForYear (yearProfile path above).
    // Retirement years with null profile (manual override / no INTL entry) keep i.taxRate.
    const flatStateRate = jur.isRetirement ? null : (jur.profile?.wageRate ?? 0);
    // Who receives this year's Social Security, for places that exempt benefits by age.
    // In a survivor year the one remaining check goes to the survivor (the younger spouse's
    // age is used when the legacy survivor model does not say who that is).
    const ssPeople = isSurvivor
      ? [{ age: survAge ?? Math.min(aA, aB), amount: ssAyEff + ssByEff }]
      : [{ age: aA, amount: ssAyEff }, { age: aB, amount: ssByEff }];
    const ssExemptShare = ssExemptShareFor(yearProfile, ssPeople);
    // The people in this year's tax household, for a model-computed state table.
    const resAges = isSurvivor ? [survAge ?? Math.min(aA, aB)] : (yearStatus === "single" ? [aA] : [aA, aB]);
    const residence = { ssExemptShare, ages: resAges };
    const taxBeforeWithdrawal = taxForYear(i, aA, aB, wages, pensEff, rent, ssAyEff + ssByEff, 0, yearStatus, cal, yearProfile, flatStateRate, null, residence);
    const afterTaxBeforeWithdrawal = wages + pensEff + rent + ssAyEff + ssByEff - taxBeforeWithdrawal;
    const contrib = Math.min(plannedContrib, Math.max(0, afterTaxBeforeWithdrawal - need));
    // Scale byBucket proportionally when the affordability cap reduces contrib below the
    // planned total. This keeps buckets summing to the actual deposited amount (not the
    // planned total) and avoids a redundant second contributionPlan call with wrong inputs.
    // Simple mode: byBucket.deferred ≈ contrib * tradFrac (behavior-identical when realRaise:0).
    // Task 3 will consume the full byBucket for multi-bucket deposits.
    const capFrac = plannedContrib > 0 ? contrib / plannedContrib : 0;
    const contribByBucket = {
      deferred: plannedSplit.byBucket.deferred * capFrac,
      taxable:  plannedSplit.byBucket.taxable  * capFrac,
      roth:     plannedSplit.byBucket.roth     * capFrac,
    };
    // Wave 3 D1: deposit each bucket's share (employer match already folded into
    // deferred by Task 1). `bal`/`defBal` mirrors refresh from the buckets afterward.
    buckets.taxable += contribByBucket.taxable;
    taxableBasis += contribByBucket.taxable;
    buckets.deferred += contribByBucket.deferred;
    buckets.roth += contribByBucket.roth;
    bal = balOf(buckets);

    // Each person's required withdrawal comes from their own share and their own age. Once one
    // spouse has died (life-expectancy model) the survivor holds the whole pool.
    const aDead = lifeOn && cal >= dYearA;
    const bDead = lifeOn && cal >= dYearB;
    const shareAy = bDead && !aDead ? 1 : (aDead && !bDead ? 0 : pretaxShareA);
    const rmd = householdRequiredMinimum(defBalStart, [
      { age: aA, birthYear: TAX_YEAR - i.ageA, share: shareAy },
      { age: aB, birthYear: TAX_YEAR - i.ageB, share: i.status === "single" ? 0 : 1 - shareAy },
    ]);

    // Wave 3 D1: the per-draw ordinary share is order-dependent — the deferred PORTION of
    // the draw (under the active withdrawal order) is the only ordinary income. Roth and
    // taxable principal are not ordinary. The solver computes its tax with this same split.
    // The solver asks for both shares of the same draw on every step, so the split is worked
    // out once per draw amount (the buckets do not change while the solver runs).
    let splitD = null;
    let splitOfD = null;
    const splitFor = (D) => {
      if (D !== splitD) { splitD = D; splitOfD = splitWithdrawal(D, buckets, order); }
      return splitOfD;
    };
    const tradFracForDraw = (D) => splitFor(D).ordinaryShare;
    // The growth part of whatever comes out of the taxable account is a long-term capital gain.
    const gainRatio = gainRatioNow();
    const gainsForDraw = (D) => splitFor(D).taxable * gainRatio;
    let { withdrawal: wd, tax } = solveWithdrawal(i, aA, aB, wages, pensEff, rent, ssAyEff + ssByEff, need, bal, yearStatus, cal, yearProfile, flatStateRate, tradFracForDraw, residence, gainsForDraw);
    // The tax attributable to guaranteed income + the need-based draw, BEFORE any RMD
    // floor tops it up. A forced RMD's incremental tax (below) is paid out of the RMD's
    // own proceeds — not out of guaranteed income — so this is the true cash-flow tax
    // the household's other income needs to cover. Row consumers (monthlyBreakdown) use
    // this instead of the final `tax` to avoid double-charging a self-funded RMD tax bill.
    const taxExRmd = tax;
    // Split the solved spending draw across buckets in order and decrement each.
    const wdSplit = splitWithdrawal(wd, buckets, order);
    const capGains = wdSplit.taxable * gainRatio;
    taxableBasis = Math.max(0, taxableBasis - wdSplit.taxable * (1 - gainRatio));
    buckets.taxable -= wdSplit.taxable;
    buckets.deferred -= wdSplit.deferred;
    buckets.roth -= wdSplit.roth;
    bal = balOf(buckets);
    // RMD floor: a required distribution can only raise the year's draw. Any forced
    // amount beyond the need-based deferred draw is fully taxable ordinary income; the
    // after-tax surplus is reinvested into the taxable bucket. The need-based deferred
    // draw is the deferred PORTION of the spending draw under the active order.
    const needDeferredDraw = wdSplit.deferred;
    let forcedRmd = 0;
    let rmdReinvest = 0; // after-tax remainder of the forced RMD, recycled into taxable
    if (rmd > needDeferredDraw) {
      // Mirror the pre-Wave-3 cap exactly: deferred-pre-spending = buckets.deferred (now
      // post-spending) + needDeferredDraw; total = current `bal` (post-spending draw).
      forcedRmd = Math.min(Math.min(rmd, buckets.deferred + needDeferredDraw), Math.max(0, bal)) - needDeferredDraw;
      if (forcedRmd < 0) forcedRmd = 0;
      if (forcedRmd > 0) {
        // The forced amount is fully-taxable ordinary income. Recompute the year's tax
        // with it added (tradFrac 1 on the deferred draw), so the only extra tax is the
        // RMD's incremental burden. The after-tax remainder is reinvested into the
        // taxable bucket; the gross leaves the (tax-deferred) portfolio.
        const taxOld = tax;
        const rmdGrossWithdrawal = needDeferredDraw + forcedRmd;
        if (yearProfile) {
          // Typed path: federal (stateRate:0) + residence layer. tradFrac:1 because the
          // entire RMD draw is from the deferred pool (fully ordinary income).
          const rmdFedResult = calculateFederalTaxYear({
            status: yearStatus,
            ageA: aA,
            ageB: aB,
            wages,
            pension: pensEff,
            rental: rent,
            socialSecurity: ssAyEff + ssByEff,
            grossWithdrawal: rmdGrossWithdrawal,
            tradFrac: 1,
            capitalGains: capGains,
            year: cal,
            inflation: i.inflation,
            stateRate: 0,
          });
          const rmdResidenceTax = residenceTaxForYear(yearProfile, {
            isRetirement: true,
            ss: ssAyEff + ssByEff,
            ssTaxablePortion: rmdFedResult.taxableSocialSecurity,
            ...residenceCtx(i, aA, aB, yearStatus, residence),
            wages,
            pension: pensEff,
            deferredWithdrawal: rmdGrossWithdrawal, // tradFrac:1 → full draw is deferred
            otherOrdinary: rent,
            capitalGains: capGains,
          });
          tax = rmdFedResult.federalTax + rmdResidenceTax;
        } else {
          // Flat path: use flatStateRate for working years, i.taxRate for retirement flat path.
          const rmdStateRate = jur.isRetirement ? i.taxRate : (jur.profile?.wageRate ?? 0);
          tax = calculateFederalTaxYear({
            status: yearStatus,
            ageA: aA,
            ageB: aB,
            wages,
            pension: pensEff,
            rental: rent,
            socialSecurity: ssAyEff + ssByEff,
            grossWithdrawal: rmdGrossWithdrawal,
            tradFrac: 1,
            capitalGains: capGains,
            year: cal,
            inflation: i.inflation,
            stateRate: rmdStateRate,
          }).tax;
        }
        const afterTaxForced = Math.max(0, forcedRmd - Math.max(0, tax - taxOld));
        // Wave 3 D1: the forced gross leaves the deferred bucket; the after-tax remainder
        // is reinvested into the taxable bucket (the gross leaves the tax-deferred pool).
        buckets.deferred = Math.max(0, buckets.deferred - forcedRmd);
        buckets.taxable += afterTaxForced;
        taxableBasis += afterTaxForced;
        rmdReinvest = afterTaxForced;
      }
    }
    defBal = Math.max(0, buckets.deferred);
    const wdTotal = wd + forcedRmd;
    // Wave 3 D2: general surplus reinvest — any RETIREMENT year where guaranteed after-tax
    // income (pension + SS + rental) already covers the need (no portfolio draw needed),
    // reinvest the surplus into the taxable bucket. Working years are excluded: wages are
    // not guaranteed lifetime income and the contrib path already handles that surplus.
    // Distinct from the RMD forced-surplus path above (forced-draw case); this is the
    // no-withdrawal, fully-retired surplus case.
    let reinvest = 0;
    if (wd === 0 && !workA && !workB) {
      const surplus = afterTaxBeforeWithdrawal - need;
      if (surplus > 0) { buckets.taxable += surplus; taxableBasis += surplus; reinvest = surplus; }
    }
    bal = balOf(buckets);
    if (bal < 1) { buckets = { taxable: 0, deferred: 0, roth: 0 }; bal = 0; defBal = 0; taxableBasis = 0; }
    if (!workA && !workB && fullyRetAge === null) {
      fullyRetAge = aA;
      balAtFullRet = bal;
    }
    const afterTaxCash = wages + pensEff + rent + ssAyEff + ssByEff + wdTotal - tax;
    if (bal <= 0 && depAge === null && afterTaxCash < need) depAge = aA;
    // Task 9: compute housing breakdown parts for the row so monthlyBreakdown can itemize them.
    // housingCostForYear is already called inside spendingComponents via seams; we call it once
    // more here with the same effective inputs to surface the parts on the row. This is a pure
    // derivation (same inputs → same result) and adds no simulation state.
    const housingBreakdown = housingCostForYear(effectiveHousing, cal, i.inflation, effPropertyTaxRate);
    // For renters: housingRentOrPI is the annual rent (housingBreakdown.other includes rent).
    // For mortgage: housingRentOrPI is the deflated P&I (housingBreakdown.pi).
    // For owned outright: pi=0, other=insurance+maintenance, so housingRentOrPI=0.
    const housingRentOrPI = effectiveHousing?.tenure === "rent"
      ? (Number(effectiveHousing.rent) || 0) * 12
      : housingBreakdown.pi;
    const prevHousingRentOrPI = rows.length > 0 ? (rows[rows.length - 1].housingRentOrPI ?? 0) : null;
    const mortgagePaidOff = effectiveHousing?.tenure === "mortgage"
      && housingRentOrPI === 0
      && prevHousingRentOrPI != null && prevHousingRentOrPI > 0;
    // Task 9 follow-up: the dwelling can be a rented apartment, an owned/mortgaged
    // home, or (from an active "live" inheritance) an inherited owned property in a
    // DIFFERENT place than the household's chosen retirement location — expose the
    // tenure actually resolved for this year, plus the place it's tied to, so the
    // chart labels the housing cost correctly instead of assuming a fixed config.
    const housingTenure = effectiveHousing?.tenure ?? "rent";
    const housingPlace = inheritedOwnOverride
      ? inheritedOwnOverride.place
      : (cal < (Number(i.relocationYear) || 0) ? (i.workLoc || null) : (i.retireLoc || null));
    rows.push({
      aA, aB, cal, salA, salB, rent, pens: pensEff, ssA: ssAyEff, ssB: ssByEff, survivor: isSurvivor,
      wd: Math.round(wdTotal), wdSpend: Math.round(wd), reinvest: Math.round(reinvest), bal: Math.round(bal), need: Math.round(need),
      extraSpend: Math.round(extraSpend),
      tax: Math.round(tax), taxExRmd: Math.round(taxExRmd), contrib: Math.round(contrib), sellLump: Math.round(sellLump),
      rmd: Math.round(rmd), forcedRmd: Math.round(forcedRmd), rmdReinvest: Math.round(rmdReinvest), defBal: Math.round(defBal),
      // Wave 3 D1: explicit per-bucket composition so steadyState + the chart can read
      // the same buckets the rows drew from (SINGLE-TAX-SOURCE). defBal === deferredBal.
      taxableBal: Math.round(buckets.taxable),
      deferredBal: Math.round(buckets.deferred),
      rothBal: Math.round(buckets.roth),
      growth: Math.round(growth),
      // Capital gains realized by this year's draw on the taxable account, and the share of
      // what is left there that is still untaxed growth (the headline uses the same share).
      capGains: Math.round(capGains),
      taxableGainRatio: gainRatioNow(),
      // Housing breakdown (Task 9): annual total + non-overlapping parts for itemized view.
      housing: Math.round(housingBreakdown.total),
      housingRentOrPI: Math.round(housingRentOrPI),
      housingPropertyTax: Math.round(housingBreakdown.propertyTax),
      mortgagePaidOff,
      housingTenure,
      housingPlace,
      // Task 6: expose the carried multiplier on the row for MC realized-spending capture.
      spendMult,
      // What the pension buys this year relative to its first year (1 = kept pace with prices).
      pensionCola: pensColaFac,
      // Share of this year's Social Security exempt from the residence's tax by age.
      ssExemptShare,
      // The ages of the people in this year's tax household (for model-computed state tables).
      resAges,
    });
    // Task 6: record this year's gross withdrawal and the balance it was drawn against,
    // for next year's guardrail withdrawal-rate (wr = prevWd / prevBal). `bal` here is the
    // END-of-year balance (after the draw), so `bal + wdTotal` reconstructs the PRE-draw
    // balance — the portfolio value the withdrawal actually came out of.
    prevWd = wdTotal;
    prevBal = bal + wdTotal; // pre-draw balance = end-of-year bal + what was withdrawn
  }

  return { rows, depAge, fullyRetAge: fullyRetAge ?? i.ageA, balAtFullRet: balAtFullRet ?? bal };
}

export function steadyStartAgeA(i) {
  const bClaimAsAgeA = i.claimB + (i.ageA - i.ageB);
  const pensionAsAgeA = i.pensionOn ? i.pensionAge + (i.ageA - i.ageB) : i.stopA;
  return Math.max(i.stopA, i.stopB + (i.ageA - i.ageB), i.claimA, bClaimAsAgeA, pensionAsAgeA);
}

export function steadyState(i, sim) {
  const b = benefits(i);
  const startAgeA = steadyStartAgeA(i);
  const startCal = TAX_YEAR + (startAgeA - i.ageA);
  const row = sim.rows.find((r) => r.aA >= startAgeA) ?? sim.rows[sim.rows.length - 1];
  let sellAfter = 0;
  let rentInc = 0;
  for (const p of i.inher) {
    // Discount a future sale's proceeds back to the steady-state year so the SWR
    // base isn't inflated by money not yet received.
    if (p.type === "sell" && p.year > row.cal) sellAfter += p.sell / Math.pow(1 + netOfFee(i, Number(i.realReturn) || 0), p.year - row.cal);
    if (p.type === "rent" && p.year <= row.cal) rentInc += p.rent;
    // Task 5 (Wave 2): "live" entries no longer produce a flat liveSav credit.
    // The inherited home is modelled as an owned tenure override in simulate(),
    // so its carrying cost is already baked into row.need. No accumulation here.
  }
  const FV = row.bal + sellAfter;
  const wd = FV * i.swr;
  // The simulated row already has the SS haircut and any survivor step-up
  // applied (the smaller check is zeroed in survivor years), so read SS straight
  // from it rather than recomputing from benefits() — single source of truth.
  const ssA = row.ssA;
  const ssB = row.ssB;
  const ssHouse = ssA + ssB;
  // Pension from the row already reflects any survivor-annuity reduction.
  const pension = row.pens;
  const guaranteed = ssHouse + pension;
  const recurring = guaranteed + rentInc;
  const gross = recurring + wd;
  const ageA = row.aA;
  const ageB = row.aB;
  // The chosen row already carries the survivor flag from the simulation; in a
  // survivor year the household files single, so the headline tax must match.
  const yearStatus = row.survivor ? "single" : i.status;
  // SINGLE-TAX-SOURCE invariant: the headline must use the SAME tax computation as the
  // simulation rows. The steady-state row is always a retirement year (cal >= relocationYear
  // for any reasonable plan), so use activeJurisdiction at row.cal for the profile.
  // When null (manual override / no INTL entry), keep the flat i.taxRate path (unchanged).
  const retireProf = activeJurisdiction(i, row.cal).profile;
  // SINGLE-TAX-SOURCE (Wave 3 D1): the headline withdrawal draws from the SAME buckets in
  // the SAME order as the simulated row, so its ordinary share is order-dependent — not the
  // legacy flat i.tradFrac. Read the row's per-bucket composition and split the headline draw.
  const order = i.withdrawalOrder || DEFAULT_WITHDRAWAL_ORDER;
  const wdSplit = splitWithdrawal(
    wd,
    { taxable: row.taxableBal ?? 0, deferred: row.deferredBal ?? 0, roth: row.rothBal ?? 0 },
    order,
  );
  const wdTradFrac = wdSplit.ordinaryShare;
  // The growth share of the taxable account at that point decides the headline's capital gains.
  const wdGains = wdSplit.taxable * (row.taxableGainRatio ?? 0);
  // Compose federal-only details + the typed residence layer into a tax-details-shaped
  // object whose .tax is federalTax + residence tax (mirrors taxForYear in the rows).
  const composeTyped = (fedResult, deferredWithdrawal, rental = 0, gains = 0) => {
    const residenceTax = residenceTaxForYear(retireProf, {
      isRetirement: true,
      ss: ssHouse,
      ssTaxablePortion: fedResult.taxableSocialSecurity,
      ...residenceCtx(i, ageA, ageB, yearStatus, { ssExemptShare: row.ssExemptShare ?? 0, ages: row.resAges }),
      pension,
      deferredWithdrawal,
      otherOrdinary: rental,
      capitalGains: gains,
    });
    return { ...fedResult, stateTax: residenceTax, tax: fedResult.federalTax + residenceTax };
  };
  const taxDetails = retireProf
    ? composeTyped(
        calculateFederalTaxYear({
          status: yearStatus, ageA, ageB, pension, rental: rentInc, socialSecurity: ssHouse,
          grossWithdrawal: wd, tradFrac: wdTradFrac, capitalGains: wdGains, year: row.cal, inflation: i.inflation, stateRate: 0,
        }),
        wd * wdTradFrac,
        rentInc,
        wdGains,
      )
    : calculateFederalTaxYear({
        status: yearStatus, ageA, ageB, pension, rental: rentInc, socialSecurity: ssHouse,
        grossWithdrawal: wd, tradFrac: wdTradFrac, capitalGains: wdGains, year: row.cal, inflation: i.inflation, stateRate: i.taxRate,
      });
  const guaranteedTaxDetails = retireProf
    ? composeTyped(
        calculateFederalTaxYear({
          status: yearStatus, ageA, ageB, pension, rental: 0, socialSecurity: ssHouse,
          grossWithdrawal: 0, tradFrac: i.tradFrac, year: row.cal, inflation: i.inflation, stateRate: 0,
        }),
        0, // no withdrawal in the guaranteed-only base
      )
    : calculateFederalTaxYear({
        status: yearStatus, ageA, ageB, pension, rental: 0, socialSecurity: ssHouse,
        grossWithdrawal: 0, tradFrac: i.tradFrac, year: row.cal, inflation: i.inflation, stateRate: i.taxRate,
      });
  const targetNeed = row.need; // sourced from the simulated row so events/healthcare flow through
  const net = gross - taxDetails.tax;
  return {
    FV, wd, ssA, ssB, pension,
    // The pension in its first year, before any loss of buying power (pension is the amount
    // in the steady-state year, which a plan without a full COLA has already eroded).
    pensionAtStart: row.pensionCola > 0 ? pension / row.pensionCola : pension,
    erf: i.pensionOn ? b.erf : null, pensionNote: b.pensionNote,
    ssHouse, guaranteed, recurring, rentInc, liveSav: 0, gross,
    net,
    sustainableCapacity: net,
    modeledSpend: targetNeed,
    surplus: Math.max(0, net - targetNeed),
    guaranteedNet: guaranteed - guaranteedTaxDetails.tax,
    tax: taxDetails.tax,
    taxDetails,
    // Who the residence (state or country) tax was figured for in this year; lets the
    // report quote the same figure without recomputing it.
    residence: residenceCtx(i, ageA, ageB, yearStatus, { ssExemptShare: row.ssExemptShare ?? 0, ages: row.resAges }),
    target: i.incomeHH * i.targetPct,
    targetNeed,
    startAgeA,
    startAgeB: ageB,
    startCal: Math.round(startCal),
  };
}
