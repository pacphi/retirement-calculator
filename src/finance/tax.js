import {
  CAPITAL_GAINS,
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
import { paramIndexation, realIndexFactor } from "../data/registry.js";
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
  gainsLines: { single: "us.fed.capital_gains.thresholds.single", married: "us.fed.capital_gains.thresholds.married" },
};

// Only a figure fixed in nominal dollars ("none") or tied to wages moves in today's dollars;
// everything else is flat. The withdrawal solver asks for the same year's factor many times in
// a row, so the last "none" answer is kept.
let lastYear = null;
let lastInflation = null;
let lastNoneFactor = 1;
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
  const indexation = paramIndexation(id);
  if (indexation === "none") {
    if (real.year !== lastYear || real.inflation !== lastInflation) {
      lastYear = real.year;
      lastInflation = real.inflation;
      lastNoneFactor = realIndexFactor("none", real.year - TAX_YEAR, { inflation: real.inflation });
    }
    return lastNoneFactor;
  }
  if (indexation === "wage") return realIndexFactor("wage", real.year - TAX_YEAR, { inflation: real.inflation });
  return 1;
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

/**
 * Tax on long-term capital gains. Gains sit on top of ordinary taxable income: the part that
 * fits under the first line is taxed at 0%, the part up to the second line at 15%, and the rest
 * at 20%. Not included: the 3.8% net investment income tax, and state tax on gains.
 * @param {number} taxableGains  gains left after any unused standard deduction
 * @param {number} taxableOrdinary ordinary taxable income (already after the deduction)
 */
export const capitalGainsTax = (taxableGains, taxableOrdinary, status, real = null) => {
  const gains = Math.max(0, Number(taxableGains) || 0);
  if (gains === 0) return 0;
  const base = Math.max(0, Number(taxableOrdinary) || 0);
  const f = realFactorFor(IDS.gainsLines[status], real);
  const [zeroMax, fifteenMax] = CAPITAL_GAINS.thresholds[status].map((x) => x * f);
  const [r0, r15, r20] = CAPITAL_GAINS.rates;
  const at0 = Math.min(gains, Math.max(0, zeroMax - base));
  const at15 = Math.min(gains - at0, Math.max(0, fifteenMax - Math.max(base, zeroMax)));
  const at20 = gains - at0 - at15;
  return at0 * r0 + at15 * r15 + at20 * r20;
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
  // Long-term capital gains realized this year (the growth part of money taken from a taxable
  // account). They count toward the Social Security test and adjusted gross income, and are
  // taxed at the capital gains rates instead of the ordinary brackets.
  capitalGains = 0,
  year,
  // The plan's inflation rate. With `year`, it shrinks the fixed-dollar lines of the tax code
  // (see realFactorFor). Omit it to apply today's lines unchanged.
  inflation = null,
  stateRate = 0,
}) => {
  const real = { year, inflation };
  const ordinary = wages + pension + rental + grossWithdrawal * tradFrac;
  const gains = Math.max(0, Number(capitalGains) || 0);
  const taxableSocialSecurity = taxableSS(ordinary + gains, socialSecurity, status, real);
  const ordinaryAgi = ordinary + taxableSocialSecurity;
  const agi = ordinaryAgi + gains;
  const deduction = standardDeduction({ status, ageA, ageB, agi, year, inflation });
  // The deduction is used against ordinary income first; anything left over shelters gains.
  const taxableIncome = Math.max(0, ordinaryAgi - deduction);
  const taxableGains = Math.max(0, gains - Math.max(0, deduction - ordinaryAgi));
  const ordinaryTax = fedTax(taxableIncome, status, real);
  const gainsTax = capitalGainsTax(taxableGains, taxableIncome, status, real);
  const federalTax = ordinaryTax + gainsTax;
  // Additional effective state (US) / net-of-treaty foreign income tax on the ordinary
  // taxable base. State and foreign tax on capital gains is not modeled.
  const stateTax = residenceTaxForYear(null, { taxableIncome, flatRate: stateRate });
  return {
    ordinary, taxableSocialSecurity, agi, deduction, taxableIncome, taxableGains, gainsTax,
    federalTax, stateTax, tax: federalTax + stateTax,
  };
};
