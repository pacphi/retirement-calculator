import { PRETAX_SPLIT_DEFAULT, RMD_START_AGE, UNIFORM_LIFETIME } from "../retirementData.js";

// SECURE 2.0 first-RMD age: 73 for those born 1951-1959, 75 for 1960 and later.
export const rmdStartAge = (birthYear) => (birthYear >= 1960 ? RMD_START_AGE.born1960OrLater : RMD_START_AGE.bornBefore1960);

// IRS Uniform Lifetime Table divisor. The published table starts at age 72; clamp
// younger ages to the first row and ages past the last row to its (smallest) divisor.
export const uniformLifetimeFactor = (ageRaw) => {
  const age = Math.floor(ageRaw);
  const ages = Object.keys(UNIFORM_LIFETIME).map(Number);
  const min = Math.min(...ages);
  const max = Math.max(...ages);
  const clamped = Math.min(max, Math.max(min, age));
  return UNIFORM_LIFETIME[clamped];
};

// Required minimum distribution = prior-year-end pre-tax balance / Uniform Lifetime factor.
export const requiredMinimum = (deferredBalance, age) =>
  (Number(deferredBalance) || 0) / uniformLifetimeFactor(age);

/**
 * Person A's share of a couple's pre-tax savings. Required withdrawals are figured per person,
 * from each person's own age, so the engine needs to know whose money it is. The user's split
 * wins; otherwise the registry's default method applies ("pay-share": in proportion to pay,
 * half each when there is no pay). A single person holds all of it.
 * @returns {number} 0 to 1
 */
export function pretaxShareOfA(i) {
  if (i.status === "single") return 1;
  if (i.pretaxShareA != null && i.pretaxShareA !== "") return Math.min(1, Math.max(0, Number(i.pretaxShareA) || 0));
  if (PRETAX_SPLIT_DEFAULT === "pay-share") {
    const payA = Math.max(0, Number(i.incomeA) || 0);
    const payB = Math.max(0, Number(i.incomeB) || 0);
    if (payA + payB > 0) return payA / (payA + payB);
  }
  return 0.5;
}

/**
 * A household's required withdrawal for the year: each person's share of last year-end's
 * pre-tax balance, divided by the factor for THAT person's age, once THAT person has reached
 * their own starting age.
 * @param {number} deferredBalance last year-end pre-tax balance for the whole household
 * @param {Array<{ age: number, birthYear: number, share: number }>} people shares sum to 1
 */
export function householdRequiredMinimum(deferredBalance, people) {
  const bal = Number(deferredBalance) || 0;
  if (bal <= 0) return 0;
  let total = 0;
  for (const p of people || []) {
    const share = Number(p.share) || 0;
    if (share > 0 && p.age >= rmdStartAge(p.birthYear)) total += requiredMinimum(bal * share, p.age);
  }
  return total;
}
