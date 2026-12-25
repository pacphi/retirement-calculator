import {
  DRS_ERF_30_PLUS, DRS_ERF_UNDER_30, DRS_SURVIVOR_FACTORS,
  FERS_MRA, FERS_STANDARD_MULTIPLIER, FERS_ENHANCED_MULTIPLIER,
  CALSTRS_AGE_FACTOR_2AT60, CALSTRS_AGE_FACTOR_2AT62, CALSTRS_CAREER_FACTOR_BONUS, CALSTRS_CAP,
  CALPERS_AGE_FACTOR_CLASSIC_2AT55, CALPERS_AGE_FACTOR_PEPRA_2AT62,
  TX_TRS_MULTIPLIER, TX_TRS_UNREDUCED_AGE, TX_TRS_NORMAL_AGE, TX_TRS_RULE_OF_80,
  TX_TRS_RULE_OF_80_REDUCTION_PER_YEAR, TX_TRS_EARLY_AGE_TABLE,
  TX_TRS_MIN_EARLY_AGE, TX_TRS_MIN_YEARS, TX_TRS_LONG_SERVICE_YEARS,
  NYSTRS_TIER6, NYSTRS_MIN_AGE, NYSTRS_MIN_YEARS, NYSTRS_UNREDUCED_AGE,
  NYSTRS_LONG_SERVICE_UNREDUCED_AGE, NYSTRS_LONG_SERVICE_YEARS, NYSTRS_EARLY_REDUCTION_PER_YEAR,
  OHIO_STRS_MULTIPLIER, OHIO_STRS_UNREDUCED_AGE, OHIO_STRS_UNREDUCED_MIN_YEARS,
  ohioStrsLongServiceYears,
  MILITARY_MIN_YEARS, MILITARY_HIGH3_BASE, MILITARY_HIGH3_PER_YEAR, MILITARY_BRS_MULTIPLIER,
  PENSION_COLA,
} from "../pensionData.js";
import { CALPERS_MIN_YEARS, FERS_ENHANCED_FROM, FERS_MRA_YEARS, FERS_UNREDUCED_PATHS } from "./ruleConstants.js";
import { DEFAULT_PENSION_TYPE } from "../retirementData.js";

export const pensionERF = (ageRaw, years, plan = 2) => {
  const age = Math.floor(ageRaw); // DRS uses integer calendar ages; floor guard + lookup consistently
  if (age >= 65) return 1;
  if (age < 55) return 0;
  if (years >= 30) return DRS_ERF_30_PLUS[age] ?? 0;
  const minEarlyYears = plan === 3 ? 10 : 20;
  if (years < minEarlyYears) return 0;
  return DRS_ERF_UNDER_30[age] ?? 0;
};

/**
 * DRS joint-and-survivor option factor — the permanent reduction to the member's
 * benefit for electing survivor coverage (Options 2/3/4). Exact published factors
 * at the 100% / 66.67% / 50% options for the member−beneficiary age difference
 * (clamped to the published −20…+40 range); a non-standard elected percentage is
 * interpolated between the neighboring published options (and toward 1.0 below
 * 50%, though DRS itself only offers 50/66.67/100).
 *
 * @param {number} electedPct - survivor share elected (0–100; 0 = single life)
 * @param {number} ageDiffRaw - member age minus beneficiary age (negative = beneficiary older)
 * @returns {number} factor in (0, 1]
 */
export const survivorOptionFactor = (electedPct, ageDiffRaw) => {
  const pct = Number(electedPct) || 0;
  if (pct <= 0) return 1;
  const { minDiff, maxDiff, j100, j66, j50 } = DRS_SURVIVOR_FACTORS;
  const d = Math.min(maxDiff, Math.max(minDiff, Math.round(Number(ageDiffRaw) || 0)));
  const i = d - minDiff;
  if (pct >= 100) return j100[i];
  if (pct >= 66.67) return j66[i] + (j100[i] - j66[i]) * (pct - 66.67) / (100 - 66.67);
  if (pct >= 50) return j50[i] + (j66[i] - j50[i]) * (pct - 50) / (66.67 - 50);
  return 1 + (j50[i] - 1) * (pct / 50);
};

export const drsEligibilityNote = (age, years, plan = 2) => {
  if (plan === 2 && years < 5) return "Plan 2 generally needs 5 years of service to vest.";
  if (plan === 3 && years < 10) return "Plan 3 generally needs 10 years to vest, with limited exceptions.";
  if (age < 55) return "DRS retirement cannot start before age 55 in this simplified model.";
  if (age < 65 && years < (plan === 3 ? 10 : 20)) {
    return plan === 3
      ? "Plan 3 early retirement needs at least 10 years of service."
      : "Plan 2 early retirement before 65 needs at least 20 years of service.";
  }
  return "";
};

// AFC is the DRS member's (spouse / person B) average final compensation. When the
// user hasn't entered one, fall back to the spouse's current income: the model holds
// wages flat in real terms, so today's salary is the planning proxy for final-average
// pay. An explicit numeric entry always overrides the seed.
export const afcIsAuto = (i) => i.afc === null || i.afc === undefined || i.afc === "";
export const resolveAfc = (i) =>
  afcIsAuto(i) ? Number(i.incomeB) || 0 : Number(i.afc) || 0;

// Generic defined-benefit fallback (docs/research/pension-systems-data.md §1) — for any employer
// pension not specifically modeled. The benefit is entered in today's dollars; what happens to
// its buying power afterwards follows the yearly increase the user enters (`genericCola`, in
// percent), applied by pensionRealFactor below. An increase equal to inflation keeps it flat.
export const genericPensionAnnual = (monthlyBenefit) => (Number(monthlyBenefit) || 0) * 12;

// FERS (Federal Employees Retirement System) accrual. Source: docs/research/pension-systems-data.md §2.
export const fersMultiplier = (age, years) =>
  age >= FERS_ENHANCED_FROM.age && years >= FERS_ENHANCED_FROM.years ? FERS_ENHANCED_MULTIPLIER : FERS_STANDARD_MULTIPLIER;

// Immediate-retirement eligibility paths (OPM: FERS Eligibility) — MRA+30, 60+20, or 62+5.
// The MRA+10 reduced-immediate path is not modeled as a separate option (see the FERS_MRA
// comment in retirementData.js); a member who would qualify only under MRA+10 is treated as
// ineligible here rather than approximated with a fabricated reduction.
export const fersEligible = (age, years) => {
  if (FERS_UNREDUCED_PATHS.some((p) => age >= p.age && years >= p.years)) return true;
  if (age >= FERS_MRA && years >= FERS_MRA_YEARS) return true;
  return false;
};

export const fersEligibilityNote = (age, years) =>
  fersEligible(age, years)
    ? ""
    : `FERS immediate retirement in this simplified model needs age ${FERS_UNREDUCED_PATHS.map((p) => `${p.age}+ with ${p.years}+ years`).join(", ")}, or ${FERS_MRA}+ with ${FERS_MRA_YEARS}+ years of service (the reduced MRA+10 path isn't modeled).`;

export const fersPensionAnnual = (age, years, high3Salary) =>
  fersEligible(age, years) ? fersMultiplier(age, years) * years * (Number(high3Salary) || 0) : 0;

// --- CalSTRS. Source: docs/research/pension-systems-data.md §3. -----------------------------

const lookupAgeFactor = (table, ageRaw) => {
  const age = Math.floor(Number(ageRaw) || 0);
  const ages = Object.keys(table).map(Number);
  if (!ages.length) return 0;
  const minAge = Math.min(...ages);
  const maxAge = Math.max(...ages);
  if (age < minAge) return 0;
  return table[Math.min(age, maxAge)] ?? 0;
};

export const calstrsAgeFactor = (age, tier = "2at60") =>
  lookupAgeFactor(tier === "2at62" ? CALSTRS_AGE_FACTOR_2AT62 : CALSTRS_AGE_FACTOR_2AT60, age);

// The age-factor table alone isn't the full eligibility rule: the "2at60" tier's 50-54 age
// band is only reachable with 30+ years of service (the 5-year vesting minimum doesn't unlock
// it until age 55) -- calstrsAgeFactor's table lookup alone doesn't know that, so it would
// wrongly return a nonzero factor for e.g. age 52 with only 5 years. calstrsEligible is the
// single source of truth both calstrsPensionAnnual and calstrsEligibilityNote defer to.
export const calstrsEligible = (age, years, tier = "2at60") => {
  if (calstrsAgeFactor(age, tier) <= 0) return false;
  const a = Math.floor(Number(age) || 0), y = Number(years) || 0;
  if (tier === "2at60" && a < 55) return y >= 30;
  return y >= 5; // standard 5-year vesting minimum
};

// Survivor election is NOT modeled for CalSTRS: reductions are actuarial by member/beneficiary
// age with no published flat-factor table (docs/research/pension-systems-data.md §3, "Not found").
export const calstrsPensionAnnual = (age, years, finalComp, tier = "2at60") => {
  if (!calstrsEligible(age, years, tier)) return 0;
  const factor = calstrsAgeFactor(age, tier);
  const careerBonus = tier === "2at60" && (Number(years) || 0) >= 30 ? CALSTRS_CAREER_FACTOR_BONUS : 0;
  const effectiveFactor = Math.min(factor + careerBonus, CALSTRS_CAP);
  return effectiveFactor * (Number(years) || 0) * (Number(finalComp) || 0);
};

export const calstrsEligibilityNote = (age, years, tier = "2at60") => {
  if (calstrsEligible(age, years, tier)) return "";
  return tier === "2at60"
    ? "CalSTRS 2% at 60 retirement starts at age 50 with 30+ years of service, or age 55 with 5+ years."
    : "CalSTRS 2% at 62 (PEPRA) retirement starts at age 55 with 5+ years of service.";
};

// --- CalPERS. Source: docs/research/pension-systems-data.md §4. No single canonical formula --
// exists (flagged explicitly in the research brief) -- these are two REPRESENTATIVE tiers, not
// "the" CalPERS formula. Survivor options are actuarial by age, like CalSTRS -- not modeled.

export const calpersAgeFactor = (age, tier = "classic2at55") =>
  lookupAgeFactor(tier === "pepra2at62" ? CALPERS_AGE_FACTOR_PEPRA_2AT62 : CALPERS_AGE_FACTOR_CLASSIC_2AT55, age);


// calpersAgeFactor's table lookup alone doesn't enforce the 5-year vesting minimum both
// eligibility notes below advertise -- calpersEligible is the single source of truth both
// calpersPensionAnnual and calpersEligibilityNote defer to.
export const calpersEligible = (age, years, tier = "classic2at55") =>
  calpersAgeFactor(age, tier) > 0 && (Number(years) || 0) >= CALPERS_MIN_YEARS;

export const calpersPensionAnnual = (age, years, finalComp, tier = "classic2at55") =>
  calpersEligible(age, years, tier) ? calpersAgeFactor(age, tier) * (Number(years) || 0) * (Number(finalComp) || 0) : 0;

export const calpersEligibilityNote = (age, years, tier = "classic2at55") => {
  if (calpersEligible(age, years, tier)) return "";
  return tier === "pepra2at62"
    ? "This representative CalPERS PEPRA tier (2% at 62) starts at age 52 with 5+ years of service."
    : "This representative CalPERS Classic tier (2% at 55) starts at age 50 with 5+ years of service.";
};

// --- Texas TRS, Tier 5 (joined on or after September 1, 2014). Each rule below was read in
// TRS's own material; see data/params/pensions/tx-trs.yaml for where. --------------------------

export const txTrsRuleOf80Met = (age, years) => (Number(age) || 0) + (Number(years) || 0) >= TX_TRS_RULE_OF_80;

export const txTrsEligible = (age, years) => {
  const a = Number(age) || 0, y = Number(years) || 0;
  if (y < TX_TRS_MIN_YEARS) return false;
  if (a >= TX_TRS_UNREDUCED_AGE) return true; // normal age: 65 with five years
  if (txTrsRuleOf80Met(a, y)) return true; // normal at 62+, early (cut 5% a year) under 62
  if (a >= TX_TRS_MIN_EARLY_AGE) return true; // early, by TRS's table
  if (y >= TX_TRS_LONG_SERVICE_YEARS) return true; // early with 30+ years, cut 5% a year under 62
  return false;
};

// TRS's early-age table gives a percentage for each whole age from 55 to 64 and steps up in
// equal monthly amounts to the next age (100% at 65). Whole ages come straight from the table.
const txTrsEarlyAgeShare = (age) => {
  const whole = Math.floor(age);
  const lower = TX_TRS_EARLY_AGE_TABLE[whole];
  if (lower == null) return 0;
  const upper = TX_TRS_EARLY_AGE_TABLE[whole + 1] ?? 1;
  const months = Math.floor((age - whole) * 12 + 1e-9);
  return lower + (upper - lower) * (months / 12);
};

/**
 * Share of the standard Texas TRS pension paid at a given age and service (Tier 5):
 *   - 1 at 65, or at 62 or older with the Rule of 80;
 *   - Rule of 80 under 62, or 30+ years without the Rule of 80: 5% off for each year under 62
 *     (whole years of age; TRS's own 30-year table is not read month by month here);
 *   - otherwise, 55 to 64 with five years: TRS's early-age table (47% at 55 ... 93% at 64).
 * Returns 0 when no path applies.
 */
export const txTrsReductionFactor = (age, years) => {
  const a = Number(age) || 0, y = Number(years) || 0;
  if (a >= TX_TRS_UNREDUCED_AGE) return 1;
  const ruleOf80 = txTrsRuleOf80Met(a, y);
  if (ruleOf80 && a >= TX_TRS_NORMAL_AGE) return 1;
  if (ruleOf80 || y >= TX_TRS_LONG_SERVICE_YEARS) {
    const yearsUnder = Math.max(0, TX_TRS_NORMAL_AGE - Math.floor(a));
    return Math.max(0, 1 - yearsUnder * TX_TRS_RULE_OF_80_REDUCTION_PER_YEAR);
  }
  if (a >= TX_TRS_MIN_EARLY_AGE) return txTrsEarlyAgeShare(a);
  return 0;
};

export const txTrsPensionAnnual = (age, years, avgSalary5) =>
  txTrsEligible(age, years)
    ? TX_TRS_MULTIPLIER * (Number(years) || 0) * (Number(avgSalary5) || 0) * txTrsReductionFactor(age, years)
    : 0;

export const txTrsEligibilityNote = (age, years) => {
  if (!txTrsEligible(age, years)) {
    return `Texas TRS retirement needs ${TX_TRS_MIN_YEARS} or more years of service and one of: age ${TX_TRS_UNREDUCED_AGE}; age plus service of ${TX_TRS_RULE_OF_80} or more; age ${TX_TRS_MIN_EARLY_AGE} or older; or ${TX_TRS_LONG_SERVICE_YEARS} or more years of service.`;
  }
  const f = txTrsReductionFactor(age, years);
  if (f >= 1) return "";
  const a = Number(age) || 0, y = Number(years) || 0;
  return txTrsRuleOf80Met(a, y) || y >= TX_TRS_LONG_SERVICE_YEARS
    ? `Early retirement: TRS cuts the pension ${Math.round(TX_TRS_RULE_OF_80_REDUCTION_PER_YEAR * 100)}% for each year under ${TX_TRS_NORMAL_AGE}. This pension is paid at ${Math.round(f * 100)}%.`
    : `Early retirement without the Rule of 80: TRS's own table pays ${Math.round(f * 100)}% of the standard pension at this age.`;
};

// --- NYSTRS Tier 6. Source: docs/research/pension-systems-data.md §6. -----------------------

export const nystrsPensionFactor = (years) => {
  const y = Number(years) || 0;
  if (y < 20) return y * NYSTRS_TIER6.under20;
  if (y === 20) return 20 * NYSTRS_TIER6.at20;
  return NYSTRS_TIER6.over20Base + (y - 20) * NYSTRS_TIER6.over20PerYear;
};

// Early retirement: the pension is reduced 6.5% for each year before the unreduced age (63),
// prorated by month. Unreduced at 63, or at 58 with 30+ years of service.
// 55 -> 48%, 61 -> 87%. A 30-year member who retires before 58 is still measured from 63 here;
// that case was not confirmed at the source (see data/params/pensions/nystrs.yaml).
export const nystrsEarlyRetirementFactor = (ageRaw, years) => {
  const age = Number(ageRaw) || 0;
  if (age >= NYSTRS_UNREDUCED_AGE) return 1;
  if ((Number(years) || 0) >= NYSTRS_LONG_SERVICE_YEARS && age >= NYSTRS_LONG_SERVICE_UNREDUCED_AGE) return 1;
  const monthsEarly = Math.round((NYSTRS_UNREDUCED_AGE - age) * 12);
  return Math.max(0, 1 - NYSTRS_EARLY_REDUCTION_PER_YEAR * (monthsEarly / 12));
};

export const nystrsEligible = (age, years) => (Number(age) || 0) >= NYSTRS_MIN_AGE && (Number(years) || 0) >= NYSTRS_MIN_YEARS;

export const nystrsPensionAnnual = (age, years, fas) =>
  nystrsEligible(age, years)
    ? nystrsPensionFactor(years) * (Number(fas) || 0) * nystrsEarlyRetirementFactor(age, years)
    : 0;

export const nystrsEligibilityNote = (age, years) =>
  nystrsEligible(age, years)
    ? ""
    : `NYSTRS Tier 6 retirement needs age ${NYSTRS_MIN_AGE}+ with ${NYSTRS_MIN_YEARS}+ years of service.`;

// --- STRS Ohio. Unreduced path ONLY -- the reduced path is actuarial with no published
// table, so it is deliberately not modeled here rather than guessed. The service needed for
// an unreduced pension at any age follows a dated schedule (see pensionData.js); `startYear`
// is the calendar year the pension starts (default: the base year).

export const ohioStrsUnreducedEligible = (age, years, startYear) => {
  const a = Number(age) || 0, y = Number(years) || 0;
  return (a >= OHIO_STRS_UNREDUCED_AGE && y >= OHIO_STRS_UNREDUCED_MIN_YEARS) || y >= ohioStrsLongServiceYears(startYear);
};

export const ohioStrsPensionAnnual = (age, years, fas5, startYear) =>
  ohioStrsUnreducedEligible(age, years, startYear) ? OHIO_STRS_MULTIPLIER * (Number(years) || 0) * (Number(fas5) || 0) : 0;

export const ohioStrsEligibilityNote = (age, years, startYear) =>
  ohioStrsUnreducedEligible(age, years, startYear)
    ? ""
    : `STRS Ohio: this app only works out the unreduced pension. That needs age ${OHIO_STRS_UNREDUCED_AGE} with ${OHIO_STRS_UNREDUCED_MIN_YEARS} or more years, or ${ohioStrsLongServiceYears(startYear)} or more years at any age for a pension starting ${startYear ? `in ${startYear}` : "this year"}. A reduced early pension exists, but STRS Ohio works it out person by person and publishes no table, so it is not guessed here. Use the plan's own estimator, then enter the result as an "Other / generic" pension.`;

// --- Military (Legacy High-3 / BRS). Source: docs/research/pension-systems-data.md §8. Hard
// 20-year cliff under EITHER system -- no partial vesting below 20 years, unlike every other
// pension modeled in this file.

export const militaryEligible = (years) => (Number(years) || 0) >= MILITARY_MIN_YEARS;

export const militaryPensionAnnual = (years, high3Pay, planType = "highThree") => {
  if (!militaryEligible(years)) return 0;
  const y = Number(years) || 0, pay = Number(high3Pay) || 0;
  if (planType === "brs") return MILITARY_BRS_MULTIPLIER * y * pay;
  return (MILITARY_HIGH3_BASE + MILITARY_HIGH3_PER_YEAR * (y - MILITARY_MIN_YEARS)) * pay;
};

export const militaryEligibilityNote = (years) =>
  militaryEligible(years)
    ? ""
    : `Military retired pay requires ${MILITARY_MIN_YEARS}+ years of service under either Legacy High-3 or the Blended Retirement System -- there is no partial pension below that cliff (a BRS member still keeps their vested TSP balance).`;

// --- Cost-of-living adjustments: what a pension buys after it starts ---------------------------
//
// The engine works in today's dollars. A pension that rises exactly with prices stays flat in
// that view; one that rises by less shrinks. Each plan's rule lives in the registry
// (PENSION_COLA in pensionData.js). With one inflation rate for every year, each rule reduces
// to a simple formula.

const clampRate = (x, floor, cap) => Math.min(cap ?? Infinity, Math.max(floor ?? -Infinity, x));

/**
 * The COLA rule for a pensionType (absent or unknown type -> the WA DRS default).
 *
 * Some rules include a protection the plan does not guarantee (today only CalSTRS's 85%
 * purchasing-power payments). `opts.unguaranteedFloor: false` returns the rule without it, so
 * the plan can be shown with only what is promised. The default keeps it on.
 */
export const pensionColaRule = (pensionType, { unguaranteedFloor = true } = {}) => {
  const rule = PENSION_COLA[pensionType || DEFAULT_PENSION_TYPE] ?? PENSION_COLA[DEFAULT_PENSION_TYPE];
  if (!unguaranteedFloor && rule.purchasingPowerFloor != null) return { ...rule, purchasingPowerFloor: null };
  return rule;
};

/** Does this pension's rule carry a purchasing-power floor the plan does not guarantee? */
export const pensionHasUnguaranteedFloor = (pensionType) =>
  (PENSION_COLA[pensionType || DEFAULT_PENSION_TYPE] ?? {}).purchasingPowerFloor != null;

/**
 * The yearly adjustment, as a decimal, that a rule pays when prices rise by `inflation`.
 * For "compound" and "simple" rules: a fixed rate if the rule has one, else a share of
 * inflation, held between the rule's floor and cap. For "fers": the three tiers.
 */
export function colaYearlyRate(rule, inflation) {
  const pi = Math.max(0, Number(inflation) || 0);
  if (!rule) return pi;
  switch (rule.type) {
    case "none": return 0;
    case "fers":
      if (pi <= rule.fullUpTo) return pi;
      if (pi <= rule.flatUpTo) return rule.flatRate;
      return pi - rule.reduction;
    case "compound":
    case "simple":
      return clampRate(rule.fixedRate ?? pi * (rule.share ?? 1), rule.floor, rule.cap);
    default: return pi; // "full"
  }
}

/**
 * What a pension buys, as a multiple of what it bought in its first year, `yearsPaid` whole
 * years after it starts.
 *
 * @param {object} rule a PENSION_COLA entry
 * @param {object} ctx
 * @param {number} ctx.yearsPaid        whole years since the first payment (0 in the first year)
 * @param {number} ctx.ageAtStart       the pension-holder's age in the first year of payments
 * @param {number} ctx.inflation        the plan's inflation rate (0 or missing -> no change in prices)
 * @param {number|null} [ctx.userCola]  "user" rules: the yearly increase the user typed, in percent;
 *                                      null/blank keeps pace with prices (the pre-COLA behavior)
 * @param {number} [ctx.startBenefit]   yearly benefit in today's dollars (needed for a baseLimit)
 * @param {number} [ctx.yearsUntilStart] years from the base year to the first payment (baseLimit)
 * @returns {number} 1 = same buying power as in the first year
 */
export function pensionRealFactor(rule, { yearsPaid, ageAtStart, inflation, userCola = null, startBenefit = 0, yearsUntilStart = 0 } = {}) {
  const t = Math.max(0, Math.floor(Number(yearsPaid) || 0));
  if (!rule || rule.type === "full" || t === 0) return 1;
  const pi = Math.max(0, Number(inflation) || 0);
  const prices = Math.pow(1 + pi, t); // how much prices have risen since the first payment
  switch (rule.type) {
    case "none":
      return 1 / prices;
    case "user": {
      if (userCola == null || userCola === "") return 1;
      const g = (Number(userCola) || 0) / 100;
      return Math.pow(1 + g, t) / prices;
    }
    case "fers": {
      // No COLA before `startAge`; the first one shows up the year after reaching it.
      const n = Math.max(0, Math.min(t, (Number(ageAtStart) || 0) + t - rule.startAge));
      return Math.pow(1 + colaYearlyRate(rule, pi), n) / prices;
    }
    case "compound": {
      const n = Math.max(0, t - (rule.firstYear ?? 1) + 1);
      return Math.pow(1 + colaYearlyRate(rule, pi), n) / prices;
    }
    case "simple": {
      const first = rule.firstYear ?? 1;
      const age0 = Number(ageAtStart) || 0;
      let n = 0;
      for (let k = first; k <= t; k++) {
        const ok = !rule.eligibility
          || rule.eligibility.some((e) => age0 + k >= (e.minAge ?? 0) && k >= (e.minYearsRetired ?? 0));
        if (ok) n++;
      }
      // A `baseLimit` is a fixed dollar amount of the starting benefit, in the dollars of the
      // year the pension starts. Only that part of the benefit earns the adjustment.
      let baseShare = 1;
      if (rule.baseLimit != null && startBenefit > 0) {
        const startBenefitThen = startBenefit * Math.pow(1 + pi, Math.max(0, Number(yearsUntilStart) || 0));
        baseShare = Math.min(1, rule.baseLimit / startBenefitThen);
      }
      const real = (1 + colaYearlyRate(rule, pi) * n * baseShare) / prices;
      return rule.purchasingPowerFloor != null ? Math.max(real, rule.purchasingPowerFloor) : real;
    }
    default:
      return 1;
  }
}
