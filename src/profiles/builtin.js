// The two households that ship with the app.
//
//  - "Example household": what the app opens on. A deliberately simple couple a beginner can
//    recognize. Two of its numbers are published statistics read from the registry (median
//    household income, Census Bureau; median retirement account balance among families that
//    have one, Federal Reserve). The rest are plain round choices recorded in the registry as
//    our assumption (example.household.plain_choices). It is an example, not a typical result.
//  - "Sample: couple retiring abroad": the household the app used to open on (src/defaultPlan.js),
//    kept unchanged because it shows the richer features: two homes, a move abroad.
//
// Built-in profiles can be edited on screen but never overwritten; saving one makes a copy.
import { makeSampleAbroadPlan } from "../defaultPlan.js";
import { param } from "../data/registry.js";
import { LOCATIONS, TAX_YEAR } from "../retirementData.js";

export const EXAMPLE_PROFILE_ID = "example";
export const SAMPLE_ABROAD_PROFILE_ID = "sample-abroad";

/** Registry ids behind the Example household, for the "where this comes from" control. */
export const EXAMPLE_PARAM_IDS = [
  "example.us.median_household_income",
  "example.us.median_retirement_account_balance",
  "example.household.plain_choices",
];

const round4 = (x) => Math.round(x * 10000) / 10000;

/**
 * The Example household as a fresh plan object. Starts from the sample's full field list (so a
 * field added to the plan later is always present) and replaces the household-specific values.
 */
export function makeExamplePlan() {
  const income = param("example.us.median_household_income");
  const savings = param("example.us.median_retirement_account_balance");
  const c = param("example.household.plain_choices");
  const place = LOCATIONS.find((l) => l.name === c.place) ?? LOCATIONS[0];
  // Rent comes from the registry's cost basket for the place, not from a number typed here.
  const rentMonthly = place.m.rent;
  // The pay is split evenly between the two people (a plain choice).
  const each = Math.round(income / 2);
  const household = each * 2;
  // The app stores the NON-housing share of pay; the slider shows the total. Work back from the
  // total target so the Example opens on a round figure (see Household.jsx totalPctToTargetPct).
  const targetPct = round4(Math.max(0, c.targetTotalReplacement - (rentMonthly * 12) / household));
  const retireYear = TAX_YEAR + Math.max(0, c.stopWorkAge - c.age);
  const base = makeSampleAbroadPlan();
  return {
    ...base,
    // Two people the same age, both working, both stopping at the full Social Security age.
    ageA: c.age, ageB: c.age, stopA: c.stopWorkAge, stopB: c.stopWorkAge, claimA: c.claimAge, claimB: c.claimAge,
    status: "married",
    incomeA: each, incomeB: each,
    savings, contrib: c.yearlySavings, targetPct,
    // Social Security from the income estimate: a beginner rarely has the statement figure to hand.
    ssModeA: "estimate", ssModeB: "estimate", ssFraA: 0, ssFraB: 0,
    // No pension. The pension fields keep neutral values in case the user turns one on.
    pensionOn: false, pensionType: "generic", afc: null,
    // One place for the whole plan: no move, no homes owned or inherited, renting.
    retireLoc: place.name, workLoc: c.workState, stateCode: null, relocationYear: retireYear,
    properties: [],
    housing: { ...base.housing, tenure: "rent", rent: rentMonthly, mortgage: { ...base.housing.mortgage }, relocation: { ...base.housing.relocation } },
    retireHousing: null,
    // No travel budget and no one-time events to start with; the user adds what applies.
    travel: { ...base.travel, on: false },
    events: base.events.map((e) => ({ ...e, on: false })),
    survivor: { ...base.survivor, on: false },
  };
}

export const BUILTIN_PROFILES = [
  {
    id: EXAMPLE_PROFILE_ID,
    name: "Example household",
    builtin: true,
    description:
      "An example to learn from, not a typical result. Two people aged 50 who rent, earn the US median household income between them, and hold the median retirement savings of families that have any. Change every number to your own.",
    make: makeExamplePlan,
  },
  {
    id: SAMPLE_ABROAD_PROFILE_ID,
    name: "Sample: couple retiring abroad",
    builtin: true,
    description:
      "A fuller sample that shows two homes, an inherited house and a move to another country. Open it to see those features at work.",
    make: makeSampleAbroadPlan,
  },
];

export const builtinProfile = (id) => BUILTIN_PROFILES.find((p) => p.id === id) ?? null;
