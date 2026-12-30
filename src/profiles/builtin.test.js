import { describe, expect, it } from "vitest";
import { BUILTIN_PROFILES, EXAMPLE_PARAM_IDS, EXAMPLE_PROFILE_ID, SAMPLE_ABROAD_PROFILE_ID, builtinProfile, makeExamplePlan } from "./builtin.js";
import { DEFAULT_PLAN, SAMPLE_ABROAD_PLAN, makeDefaultPlan, makeSampleAbroadPlan } from "../defaultPlan.js";
import { calculatePlan, piaFromIncome } from "../calculatorCore.js";
import { hasParam, param, paramMeta } from "../data/registry.js";
import { LOCATIONS, SS_PAYABLE_SHARE, TAX_YEAR } from "../retirementData.js";
import { totalReplacementPct } from "../components/steps/Household.jsx";
import { plansEqual, sanitizePlan } from "./profileFile.js";

describe("built-in profiles", () => {
  it("ships the example first, then the sample, and nothing else", () => {
    expect(BUILTIN_PROFILES.map((p) => p.id)).toEqual([EXAMPLE_PROFILE_ID, SAMPLE_ABROAD_PROFILE_ID]);
    expect(BUILTIN_PROFILES.map((p) => p.name)).toEqual(["Example household", "Sample: couple retiring abroad"]);
    for (const p of BUILTIN_PROFILES) expect(p.description.length).toBeGreaterThan(40);
    expect(builtinProfile("nope")).toBeNull();
  });

  it("keeps the sample exactly as the household the app used to open on", () => {
    // The engine golden tests are pinned to makeDefaultPlan(); the sample must be that same plan.
    expect(SAMPLE_ABROAD_PLAN).toBe(DEFAULT_PLAN);
    expect(makeSampleAbroadPlan).toBe(makeDefaultPlan);
    const sample = builtinProfile(SAMPLE_ABROAD_PROFILE_ID).make();
    expect(sample).toEqual(makeDefaultPlan());
    expect(sample.retireLoc).toBe("Austria");
    expect(sample.properties).toHaveLength(2);
  });

  it("hands out a fresh copy each time", () => {
    const a = makeExamplePlan();
    a.housing.rent = 1;
    a.events[0].on = true;
    expect(makeExamplePlan().housing.rent).not.toBe(1);
    expect(makeExamplePlan().events[0].on).toBe(false);
  });
});

describe("the Example household", () => {
  const plan = makeExamplePlan();
  const choices = param("example.household.plain_choices");

  it("takes its pay and its savings from published figures in the registry", () => {
    const income = param("example.us.median_household_income");
    const savings = param("example.us.median_retirement_account_balance");
    expect(plan.incomeA + plan.incomeB).toBe(income);
    expect(plan.incomeA).toBe(plan.incomeB);
    expect(plan.savings).toBe(savings);
    for (const id of ["example.us.median_household_income", "example.us.median_retirement_account_balance"]) {
      const m = paramMeta(id);
      expect(m.confidence, id).toBe("official");
      expect(m.source.url, id).toMatch(/^https:\/\/www\.(census|federalreserve)\.gov\//);
      expect(m.lastVerified, id).toBeTruthy();
    }
  });

  it("labels every other starting figure as a plain choice, not a statistic", () => {
    const m = paramMeta("example.household.plain_choices");
    expect(m.tier).toBe("D");
    expect(m.confidence).toBe("assumption");
    expect(m.rationale).toMatch(/not statistics/i);
    expect(plan.ageA).toBe(choices.age);
    expect(plan.ageB).toBe(choices.age);
    expect(plan.stopA).toBe(choices.stopWorkAge);
    expect(plan.claimB).toBe(choices.claimAge);
    expect(plan.contrib).toBe(choices.yearlySavings);
    for (const id of EXAMPLE_PARAM_IDS) expect(hasParam(id), id).toBe(true);
  });

  it("is a household a beginner can recognize: renting, one place, no pension, no extras", () => {
    expect(plan.status).toBe("married");
    expect(plan.pensionOn).toBe(false);
    expect(plan.properties).toEqual([]);
    expect(plan.travel.on).toBe(false);
    expect(plan.events.every((e) => e.on === false)).toBe(true);
    expect(plan.ssModeA).toBe("estimate");
    expect(plan.ssModeB).toBe("estimate");
    expect(plan.housing.tenure).toBe("rent");
    expect(plan.retireHousing).toBeNull();
    expect(plan.stateCode).toBeNull();
    // No move: the "retirement place" starts the year they stop working.
    expect(plan.relocationYear).toBe(TAX_YEAR + (choices.stopWorkAge - choices.age));
  });

  it("reads its rent from the registry's cost basket for its place", () => {
    const place = LOCATIONS.find((l) => l.name === choices.place);
    expect(place).toBeTruthy();
    expect(plan.retireLoc).toBe(place.name);
    expect(plan.housing.rent).toBe(place.m.rent);
  });

  it("opens on the app's usual spending target, housing included", () => {
    const shown = totalReplacementPct(plan.incomeA + plan.incomeB, plan.targetPct, plan.housing.rent * 12);
    expect(shown).toBe(Math.round(choices.targetTotalReplacement * 100));
  });

  it("has every field the sample has, so a field added to the plan reaches both", () => {
    expect(Object.keys(plan).sort()).toEqual(Object.keys(makeDefaultPlan()).sort());
  });

  it("passes the profile check unchanged", () => {
    const { plan: checked, warnings } = sanitizePlan(plan);
    expect(warnings).toEqual([]);
    expect(plansEqual(checked, plan)).toBe(true);
    const sample = sanitizePlan(makeDefaultPlan());
    expect(sample.warnings).toEqual([]);
    expect(plansEqual(sample.plan, makeDefaultPlan())).toBe(true);
  });
});

describe("Example household - golden headline", () => {
  it("pins the headline the app opens on (base year 2027, data version 2027.1)", () => {
    const plan = makeExamplePlan();
    const { steady, simChosen, simFull } = calculatePlan(plan);
    // How these numbers come about, in the order the engine builds them:
    //  1. Pay: $87,460 (Census median household income for 2025), split evenly, $43,730 each.
    //  2. Social Security, income estimate: $43,730 a year gives a benefit of about $1,943 a
    //     month at the full age of 67 with the 2027 formula lines ($1,340 and $8,077; it was
    //     $1,912 with 2026's $1,286 and $7,749), or $23,321 a year each. Both claim at 67.
    //  3. Funding scenario "trustees": 83% payable from 2034 (2026 Trustees report), so each
    //     person's modeled benefit is $19,356 and the household's is $38,711.
    //  4. Savings: $106,000 today (Federal Reserve median among families that have a retirement
    //     account) plus $5,000 a year, at the Balanced preset (4.6% above inflation, less 0.4% a
    //     year of costs) for 17 years. The engine reads the balance at the end of the first retired
    //     year, after that year's draw: $326,941 (it was $326,317; $624 more Social Security
    //     means $624 less drawn that year).
    //  5. Withdrawal: the plan draws for 28 years, so the 30-year research estimate applies,
    //     4.1% of $326,941 = $13,405 a year (Morningstar's figure for people retiring in 2027;
    //     3.9% for 2026).
    //  6. Income at 67: $38,711 + $13,405 = $52,116. Federal tax is $0 at this income (the
    //     standard deduction and the Social Security tax lines cover it), and the place's 3%
    //     modeled state rate has nothing to apply to.
    //  7. Need: 60% of pay is $52,476; health costs rising 2.8% a year faster than prices add
    //     the rest by age 67: $59,670.
    // So the Example opens SHORT of its goal by about $7,600 a year, and its savings run out at
    // 84 (93 if Social Security were paid in full; it was 92 before the 2027 figures). Nothing was tuned to make it pass or fail.
    expect(Math.round(piaFromIncome(plan.incomeA))).toBe(1943);
    expect(SS_PAYABLE_SHARE).toBe(0.83);
    expect(Math.round(steady.ssA)).toBe(19356);
    expect(Math.round(steady.ssHouse)).toBe(38711);
    expect(Math.round(steady.FV)).toBe(326941);
    expect(Math.round(steady.wd)).toBe(13405);
    expect(Math.round(steady.tax)).toBe(0);
    expect(Math.round(steady.net)).toBe(52116);
    expect(Math.round(steady.targetNeed)).toBe(59670);
    expect(steady.startAgeA).toBe(67);
    expect(steady.net).toBeLessThan(steady.targetNeed);
    expect(simChosen.depAge).toBe(84);
    expect(simFull.depAge).toBe(93);
  });
});
