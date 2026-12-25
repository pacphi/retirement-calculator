// Rule figures the engine still holds in code.
//
// Every sourced number is supposed to live in the registry (data/params). These are the ones
// that do not yet: each is a rule (a law, a plan rule, or this project's choice) written here as
// a plain number, so it has no source record, no review date and no entry in
// docs/data/parameters.md. They are gathered in this one file so that nothing else in
// src/finance needs to hold them, and so that moving one to the registry is a one-line change
// here. The full inventory, with the registry id proposed for each, is
// docs/constants-in-code.md (issue #111).
//
// None of these figures was re-read at its source when this file was made (2026-12-25). They
// are the values the engine already used; this file only gives each one a name.

// --- Social Security: claiming early or late, and the spouse's share --------------------

/** The earliest age a retirement benefit can start. */
export const SS_EARLIEST_CLAIM_AGE = 62;
/** Months before full retirement age that take the first, steeper or shallower, rate. */
export const SS_EARLY_FIRST_MONTHS = 36;
/** Worker's own benefit: percent taken off per month early, for the first 36 months. */
export const SS_WORKER_EARLY_PCT_PER_MONTH = 5 / 9;
/** Spouse's benefit: percent taken off per month early, for the first 36 months. */
export const SS_SPOUSE_EARLY_PCT_PER_MONTH = 25 / 36;
/** Both: percent taken off per month early, for each month beyond the first 36. */
export const SS_EARLY_PCT_PER_MONTH_BEYOND = 5 / 12;
/** Percent added per month of waiting past full retirement age (8% a year). */
export const SS_DELAYED_CREDIT_PCT_PER_MONTH = 2 / 3;
/** Months of waiting that earn a credit: credits stop at 70, three years past a full age of 67. */
export const SS_DELAYED_CREDIT_MAX_MONTHS = 36;
/** A spouse's benefit at full retirement age, as a share of the worker's. */
export const SS_SPOUSE_SHARE = 0.5;

// --- Health costs ------------------------------------------------------------------------

/** The age Medicare starts, where the engine switches from before-65 to after-65 health costs. */
export const MEDICARE_ELIGIBILITY_AGE = 65;

// --- Pensions ----------------------------------------------------------------------------

/** Washington DRS: yearly benefit multiplier, Plan 2 (2%) and Plan 3 (1%). */
export const DRS_MULTIPLIER_PLAN2 = 0.02;
export const DRS_MULTIPLIER_PLAN3 = 0.01;
export const drsMultiplier = (plan) => (plan === 3 ? DRS_MULTIPLIER_PLAN3 : DRS_MULTIPLIER_PLAN2);

/** FERS: the age and service pairs that allow an immediate, unreduced pension (besides MRA with 30). */
export const FERS_UNREDUCED_PATHS = [
  { age: 62, years: 5 },
  { age: 60, years: 20 },
];
/** FERS: years of service that, at the minimum retirement age, allow an immediate pension. */
export const FERS_MRA_YEARS = 30;
/** FERS: the higher multiplier applies from this age with at least this many years. */
export const FERS_ENHANCED_FROM = { age: 62, years: 20 };

/** CalPERS: years of service needed before any pension is paid. */
export const CALPERS_MIN_YEARS = 5;

// --- Returns: the "bad early years" stress test ------------------------------------------

/** Years, from the first, that take the early drop (the drop itself is model.stress.early_drop). */
export const STRESS_EARLY_YEARS = 3;
/** Years after those that take the smaller haircut below. */
export const STRESS_LATER_YEARS = 3;
/** Points taken off the yearly return in those later years. */
export const STRESS_LATER_HAIRCUT = 0.02;

// --- Housing -----------------------------------------------------------------------------

/** Upkeep as a share of the home's value each year, used when the plan gives none. Our choice. */
export const DEFAULT_UPKEEP_SHARE = 0.01;
