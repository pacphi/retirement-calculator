import {
  FED,
  PROV,
  SENIOR_ADDON_MARRIED_PER_PERSON,
  SENIOR_ADDON_SINGLE,
  SENIOR_BONUS,
  SENIOR_BONUS_PHASEOUT,
  SENIOR_BONUS_SUNSET,
  STD,
  SENIOR_BONUS_PHASEOUT_RATE,
} from "../retirementData.js";
import { TAX_YEAR } from "../retirementData.js";
import { paramMeta, realIndexFactor } from "../data/registry.js";
import { residenceTaxForYear } from "./residenceTax.js";

// Registry ids behind each dollar figure. tax.js reads HOW each one moves with inflation from
// its registry record (`indexation`), so nothing here hard-codes which lines erode.
const IDS = {
  brackets: { single: "us.fed.income_tax.brackets.single", married: "us.fed.income_tax.brackets.married" },
  std: { single: "us.fed.std_deduction.single", married: "us.fed.std_deduction.married" },
  seniorAddon: { single: "us.fed.std_deduction.senior_addon.single", married: "us.fed.std_deduction.senior_addon.married_per_person" },
  seniorBonus: "us.fed.senior_bonus.amount",
  seniorBonusStart: { single: "us.fed.senior_bonus.phaseout_start.single", married: "us.fed.senior_bonus.phaseout_start.married" },
  ssLines: { single: "us.fed.ss_benefit_tax.thresholds.single", married: "us.fed.ss_benefit_tax.thresholds.married" },
};

/**
 * The engine works in today's dollars. A figure the law adjusts for inflation stays flat in
 * that view; a figure fixed in nominal dollars (the Social Security tax lines, the temporary
 * senior deduction and its phase-out start) buys less each year, so it shrinks.
 *
 * `real` carries the modeled year and the plan's inflation rate. With no year or no inflation
 * (headline callers, unit tests of the base-year rules) every factor is 1.
 * @param {string} id registry parameter id
 * @param {{ year?: number|null, inflation?: number|null }|null} real
 */
export const realFactorFor = (id, real) => {
  if (!real || real.year == null || !real.inflation) return 1;
  return realIndexFactor(paramMeta(id).indexation, real.year - TAX_YEAR, { inflation: real.inflation });
};

export const fedTax = (taxableIncome, status, real = null) => {
  const brackets = FED[status];
  const f = realFactorFor(IDS.brackets[status], real);
  let tax = 0;
  for (let i = 0; i < brackets.length; i++) {
    const lo = brackets[i][0] * f;
    const hi = i < brackets.length - 1 ? brackets[i + 1][0] * f : Infinity;
    if (taxableIncome > lo) tax += (Math.min(taxableIncome, hi) - lo) * brackets[i][1];
  }
  return tax;
};

export const taxableSS = (otherIncome, socialSecurity, status, real = null) => {
  const provisional = otherIncome + 0.5 * socialSecurity;
  // These two lines were set in 1984 and 1994 and have never been indexed.
  const f = realFactorFor(IDS.ssLines[status], real);
  const t1 = PROV[status][0] * f;
  const t2 = PROV[status][1] * f;
  if (provisional <= t1) return 0;
  if (provisional <= t2) return Math.min(0.5 * socialSecurity, 0.5 * (provisional - t1));
  return Math.min(
    0.85 * socialSecurity,
    0.85 * (provisional - t2) + Math.min(0.5 * socialSecurity, 0.5 * (t2 - t1)),
  );
};

export const seniorEligibleCount = (status, ageA, ageB) => {
  if (status === "single") return ageA >= 65 ? 1 : 0;
  return (ageA >= 65 ? 1 : 0) + (ageB >= 65 ? 1 : 0);
};

export const standardDeduction = ({ status, ageA, ageB, agi, year, inflation = null }) => {
  const real = { year, inflation };
  const eligible = seniorEligibleCount(status, ageA, ageB);
  const seniorAddon = (status === "single"
    ? (eligible ? SENIOR_ADDON_SINGLE : 0)
    : eligible * SENIOR_ADDON_MARRIED_PER_PERSON) * realFactorFor(IDS.seniorAddon[status], real);
  // The $6,000 senior bonus is a temporary 2025–2028 provision; it lapses after that.
  const bonusActive = year == null || year <= SENIOR_BONUS_SUNSET;
  // The law reduces EACH eligible person's deduction by 6% of income over the start, so a
  // couple who are both 65+ lose it twice as fast as one person does: $12,000 at $150,000,
  // $6,000 at $200,000, nothing at $250,000.
  const perPersonFull = SENIOR_BONUS * realFactorFor(IDS.seniorBonus, real);
  const phaseStart = SENIOR_BONUS_PHASEOUT[status] * realFactorFor(IDS.seniorBonusStart[status], real);
  const perPerson = Math.max(0, perPersonFull - Math.max(0, agi - phaseStart) * SENIOR_BONUS_PHASEOUT_RATE);
  const seniorBonus = bonusActive ? eligible * perPerson : 0;
  return STD[status] * realFactorFor(IDS.std[status], real) + seniorAddon + seniorBonus;
};

export const calculateFederalTaxYear = ({
  status,
  ageA,
  ageB,
  wages = 0,
  pension = 0,
  rental = 0,
  grossWithdrawal = 0,
  tradFrac = 0.7,
  socialSecurity = 0,
  year,
  // The plan's inflation rate. With `year`, it shrinks the fixed-dollar lines of the tax code
  // (see realFactorFor). Omit it to apply today's lines unchanged.
  inflation = null,
  stateRate = 0,
}) => {
  const real = { year, inflation };
  const ordinary = wages + pension + rental + grossWithdrawal * tradFrac;
  const taxableSocialSecurity = taxableSS(ordinary, socialSecurity, status, real);
  const agi = ordinary + taxableSocialSecurity;
  const deduction = standardDeduction({ status, ageA, ageB, agi, year, inflation });
  const taxableIncome = Math.max(0, agi - deduction);
  const federalTax = fedTax(taxableIncome, status, real);
  // Additional effective state (US) / net-of-treaty foreign income tax on the
  // same taxable base. See docs/sources.md for the per-location rates.
  const stateTax = residenceTaxForYear(null, { taxableIncome, flatRate: stateRate });
  return { ordinary, taxableSocialSecurity, agi, deduction, taxableIncome, federalTax, stateTax, tax: federalTax + stateTax };
};
