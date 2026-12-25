import { BEND, DEFAULT_PENSION_TYPE, PIA_FACTORS, SS_CAP, SS_FULL_RETIREMENT_AGE, SS_JOB_COVERED_BY_DEFAULT } from "../retirementData.js";
import { PENSION_SS_COVERED } from "../pensionData.js";
import {
  SS_DELAYED_CREDIT_MAX_MONTHS, SS_DELAYED_CREDIT_PCT_PER_MONTH, SS_EARLIEST_CLAIM_AGE, SS_EARLY_FIRST_MONTHS, SS_EARLY_PCT_PER_MONTH_BEYOND,
  SS_SPOUSE_EARLY_PCT_PER_MONTH, SS_SPOUSE_SHARE, SS_WORKER_EARLY_PCT_PER_MONTH,
} from "./ruleConstants.js";

const FRA = SS_FULL_RETIREMENT_AGE;

export const piaFromIncome = (income) => {
  const aime = Math.min(Math.max(0, Number(income) || 0), SS_CAP) / 12;
  return PIA_FACTORS[0] * Math.min(aime, BEND[0])
    + PIA_FACTORS[1] * Math.max(0, Math.min(aime, BEND[1]) - BEND[0])
    + PIA_FACTORS[2] * Math.max(0, aime - BEND[1]);
};

// A short SS-covered career drags the real 35-year AIME below current income.
// This is the honest fallback for the income estimate: scale the full-career PIA
// (annualized) by coveredYears/35, capped at 35. Statement values are still best.
export const proratedFraEstimate = (income, coveredYears) =>
  piaFromIncome(income) * 12 * (Math.min(Math.max(0, Number(coveredYears) || 0), 35) / 35);

export const ownBenefitAtClaimMonthly = (pia, claimAgeRaw) => {
  const claimAge = Math.max(SS_EARLIEST_CLAIM_AGE, claimAgeRaw); // SSA minimum claim age
  if (claimAge < FRA) {
    const months = (FRA - claimAge) * 12;
    const reduction = months <= SS_EARLY_FIRST_MONTHS
      ? months * SS_WORKER_EARLY_PCT_PER_MONTH / 100
      : (SS_EARLY_FIRST_MONTHS * SS_WORKER_EARLY_PCT_PER_MONTH + (months - SS_EARLY_FIRST_MONTHS) * SS_EARLY_PCT_PER_MONTH_BEYOND) / 100;
    return pia * (1 - reduction);
  }
  if (claimAge > FRA) {
    // Delayed retirement credits accrue at 8%/yr (2/3% per month) but stop at age 70,
    // so the credit is capped at 36 months past FRA.
    const months = Math.min((claimAge - FRA) * 12, SS_DELAYED_CREDIT_MAX_MONTHS);
    return pia * (1 + months * SS_DELAYED_CREDIT_PCT_PER_MONTH / 100);
  }
  return pia;
};

export const spousalBenefitAtClaimMonthly = (workerPia, claimAgeRaw) => {
  const claimAge = Math.max(SS_EARLIEST_CLAIM_AGE, claimAgeRaw); // SSA minimum claim age
  const fullSpousal = SS_SPOUSE_SHARE * workerPia;
  if (claimAge >= FRA) return fullSpousal;
  const months = (FRA - claimAge) * 12;
  const reduction = months <= SS_EARLY_FIRST_MONTHS
    ? months * SS_SPOUSE_EARLY_PCT_PER_MONTH / 100
    : (SS_EARLY_FIRST_MONTHS * SS_SPOUSE_EARLY_PCT_PER_MONTH + (months - SS_EARLY_FIRST_MONTHS) * SS_EARLY_PCT_PER_MONTH_BEYOND) / 100;
  return fullSpousal * (1 - reduction);
};

/**
 * Does this person's job pay into Social Security?
 *
 * Some public pensions replace Social Security: the job pays no Social Security tax and earns
 * no benefit. The user's own answer (i.ssCoveredA / i.ssCoveredB, true or false) always wins.
 * With no answer, the pension-holder (spouse B) starts from their plan's flag in the registry;
 * everyone else starts from the labeled default.
 * @param {object} i plan inputs
 * @param {"A"|"B"} who
 */
export function ssJobCovered(i, who) {
  const answer = who === "A" ? i.ssCoveredA : i.ssCoveredB;
  if (answer === true || answer === false) return answer;
  if (who === "B" && i.pensionOn) {
    const flag = PENSION_SS_COVERED[i.pensionType || DEFAULT_PENSION_TYPE];
    if (flag === true || flag === false) return flag;
  }
  return SS_JOB_COVERED_BY_DEFAULT;
}

/**
 * The income-based benefit estimate at full retirement age (monthly), or 0 when the job does
 * not pay into Social Security. A person in that position may still have a benefit from other
 * work, which is why the app asks them for the figure on their SSA statement instead.
 */
export const piaEstimate = (i, who) =>
  ssJobCovered(i, who) ? piaFromIncome(who === "A" ? i.incomeA : i.incomeB) : 0;
