import { describe, expect, it } from "vitest";
import {
  STATE_TAX_INCOME_TYPES, pensionKindFor, residenceTaxForYear, stateAgeBand, stateTaxFromTable,
} from "./residenceTax.js";
import { STATE_TAX_MODEL, TAX_YEAR, US_STATE_TAX } from "../retirementData.js";
import { makeDefaultPlan } from "../defaultPlan.js";
import { buildPlanInputs, calculatePlan } from "./plan.js";
import { simulate } from "./simulate.js";

// A made-up table, NOT any state's figures: small round numbers so the arithmetic is easy to
// follow. Two income points (10,000 and 20,000), two Social Security points (0 and 10,000).
const grid = {
  incomeLevels: [10000, 20000],
  ageBands: [
    { key: "young", fromAge: 0 },
    { key: "old", fromAge: 65 },
  ],
};
const rows = (a, b) => [a, b]; // [Social Security 0, Social Security 10,000]
const cell = (wages, pension) => ({
  zero: [0, 100],
  wages,
  publicPension: pension,
  federalPension: "=publicPension", // "same as" pointers, as the generated files use
  military: "=publicPension",
  privatePension: "=publicPension",
  ira: "=publicPension",
  other: "=wages",
});
const young = cell(rows([500, 1500], [700, 1700]), rows([400, 1000], [600, 1200]));
const old = cell(rows([300, 900], [300, 900]), rows([0, 0], [0, 0]));
const profile = {
  basis: "model",
  ssLevels: [0, 10000],
  table: { single: { young, old }, married: { young, old: "=young" } },
};
const tax = (h) => stateTaxFromTable(profile, grid, h);

describe("stateTaxFromTable (made-up table)", () => {
  it("returns the table's own figure at a table point", () => {
    expect(tax({ status: "single", ages: [40], income: { wages: 10000 } })).toBe(500);
    expect(tax({ status: "single", ages: [40], income: { wages: 20000 }, socialSecurity: 10000 })).toBe(1700);
    expect(tax({ status: "single", ages: [70], income: { publicPension: 20000 } })).toBe(0);
  });

  it("reads in a straight line between points, from zero income up", () => {
    expect(tax({ status: "single", ages: [40], income: { wages: 5000 } })).toBeCloseTo(250, 9); // halfway from 0 to 500
    expect(tax({ status: "single", ages: [40], income: { wages: 15000 } })).toBeCloseTo(1000, 9);
    expect(tax({ status: "single", ages: [40], income: { wages: 10000 }, socialSecurity: 5000 })).toBeCloseTo(600, 9);
  });

  it("continues at the last step's rate above the top point", () => {
    // 10,000 -> 20,000 adds 1,000 of tax, so 30,000 adds another 1,000.
    expect(tax({ status: "single", ages: [40], income: { wages: 30000 } })).toBeCloseTo(2500, 9);
    // Social Security above its top point continues too: 0 -> 10,000 adds 200.
    expect(tax({ status: "single", ages: [40], income: { wages: 10000 }, socialSecurity: 20000 })).toBeCloseTo(900, 9);
  });

  it("with no other income reads the Social Security-only row", () => {
    expect(tax({ status: "single", ages: [40], income: {}, socialSecurity: 10000 })).toBe(100);
    expect(tax({ status: "single", ages: [40], income: {} })).toBe(0);
  });

  it("blends kinds of income by their share, each read at the household's total", () => {
    // 10,000 wages + 10,000 pension = 20,000 total. Wages table at 20,000 = 1,500; pension
    // table at 20,000 = 1,000. Half each: 1,250.
    expect(tax({ status: "single", ages: [40], income: { wages: 10000, publicPension: 10000 } })).toBeCloseTo(1250, 9);
  });

  it("follows \"same as\" pointers for income kinds and for age bands", () => {
    expect(tax({ status: "single", ages: [40], income: { ira: 20000 } })).toBe(1000); // =publicPension
    expect(tax({ status: "single", ages: [40], income: { other: 20000 } })).toBe(1500); // =wages
    expect(tax({ status: "married", ages: [70, 70], income: { wages: 20000 } })).toBe(1500); // old "=young"
  });

  it("averages the two age bands of a couple of different ages", () => {
    // Single table has different bands; use it through a married table that differs too.
    const p2 = { ...profile, table: { ...profile.table, married: { young, old } } };
    const t = stateTaxFromTable(p2, grid, { status: "married", ages: [70, 60], income: { wages: 20000 } });
    expect(t).toBeCloseTo((1500 + 900) / 2, 9);
  });

  it("never returns less than zero (a refundable credit is not counted as income)", () => {
    const credit = { ...profile, table: { ...profile.table, single: { young: cell(rows([-300, -100], [-300, -100]), rows([0, 0], [0, 0])), old } } };
    expect(stateTaxFromTable(credit, grid, { status: "single", ages: [40], income: { wages: 10000 } })).toBe(0);
  });

  it("refuses to guess the household: status and ages are required", () => {
    expect(() => tax({ ages: [40], income: { wages: 1 } })).toThrow(/status/);
    expect(() => tax({ status: "single", income: { wages: 1 } })).toThrow(/age/);
  });
});

describe("helpers", () => {
  it("puts a person in the last age band they have reached", () => {
    expect(stateAgeBand(64, grid.ageBands)).toBe("young");
    expect(stateAgeBand(65, grid.ageBands)).toBe("old");
    // The real bands, from the registry.
    const keys = STATE_TAX_MODEL.ageBands.map((b) => b.key);
    expect(stateAgeBand(30)).toBe(keys[0]);
    expect(stateAgeBand(200)).toBe(keys[keys.length - 1]);
    for (const b of STATE_TAX_MODEL.ageBands) expect(stateAgeBand(Math.max(b.fromAge, 18))).toBe(b.fromAge <= 18 ? keys[0] : b.key);
  });

  it("maps each pension type to a kind of pension income", () => {
    expect(pensionKindFor("fers")).toBe("federalPension");
    expect(pensionKindFor("military")).toBe("military");
    expect(pensionKindFor("generic")).toBe("privatePension");
    for (const t of ["drs", "calstrs", "calpers", "tx-trs", "nystrs", "ohio-strs"]) expect(pensionKindFor(t)).toBe("publicPension");
    for (const k of ["fers", "military", "generic", "drs"]) expect(STATE_TAX_INCOME_TYPES).toContain(pensionKindFor(k));
  });
});

describe("residenceTaxForYear with a model-computed state profile", () => {
  const modelState = Object.values(US_STATE_TAX).find((p) => p.basis === "model" && p.hasIncomeTax);
  const noTaxState = Object.values(US_STATE_TAX).find((p) => p.basis === "model" && !p.hasIncomeTax);

  it("uses the table, with the household's status, ages and kind of pension", () => {
    const base = { status: "married", ages: [67, 67], ss: 40000, pension: 40000, pensionKind: "publicPension", deferredWithdrawal: 30000 };
    const direct = stateTaxFromTable(modelState, STATE_TAX_MODEL, {
      status: "married", ages: [67, 67], income: { publicPension: 40000, ira: 30000 }, socialSecurity: 40000,
    });
    expect(residenceTaxForYear(modelState, base)).toBeCloseTo(direct, 9);
  });

  it("counts wages, rental income and realized gains", () => {
    const base = { status: "single", ages: [50] };
    const wages = residenceTaxForYear(modelState, { ...base, wages: 100000 });
    expect(wages).toBeCloseTo(stateTaxFromTable(modelState, STATE_TAX_MODEL, { ...base, income: { wages: 100000 } }), 9);
    const other = residenceTaxForYear(modelState, { ...base, otherOrdinary: 60000, capitalGains: 40000 });
    expect(other).toBeCloseTo(stateTaxFromTable(modelState, STATE_TAX_MODEL, { ...base, income: { other: 100000 } }), 9);
  });

  it("is zero in a state with no income tax, whatever the income", () => {
    expect(noTaxState).toBeTruthy();
    expect(residenceTaxForYear(noTaxState, { status: "married", ages: [70, 70], ss: 60000, pension: 90000, deferredWithdrawal: 200000, wages: 50000 })).toBe(0);
  });

  it("needs to know the household", () => {
    expect(() => residenceTaxForYear(modelState, { pension: 30000 })).toThrow();
  });
});

describe("the simulation uses the state tables", () => {
  const off = { life: { on: false, deathAgeA: 95, deathAgeB: 95, pensionPct: 0 } };
  const rows = (s) => simulate(buildPlanInputs(s), { haircut: 1, cutYear: 9999 }).rows;

  it("charges a model-computed state's tax on wages in working years", () => {
    // Same working household, living and working in California or in Washington (no income tax).
    const base = { ...makeDefaultPlan(), ...off, relocationYear: TAX_YEAR + 40, stateCode: null };
    const ca = rows({ ...base, workLoc: "CA" })[0];
    const wa = rows({ ...base, workLoc: "WA" })[0];
    const wages = ca.salA + ca.salB;
    expect(wages).toBeGreaterThan(0);
    const want = stateTaxFromTable(US_STATE_TAX.CA, STATE_TAX_MODEL, {
      status: base.status, ages: [base.ageA, base.ageB], income: { wages }, socialSecurity: 0,
    });
    expect(want).toBeGreaterThan(0);
    // Row figures are rounded to the dollar.
    expect(Math.abs(ca.tax - wa.tax - want)).toBeLessThanOrEqual(1);
  });

  it("the headline's state tax is the table's figure for the steady-year household", () => {
    const s = {
      ...makeDefaultPlan(), ...off, ageA: 68, ageB: 68, stopA: 60, stopB: 60, claimA: 67, claimB: 67,
      retireLoc: "US -- national average", stateCode: "MN", workLoc: "MN", relocationYear: TAX_YEAR,
      savings: 2500000,
    };
    const plan = calculatePlan(s);
    const st = plan.steady;
    expect(st.residence.status).toBe("married");
    expect(st.residence.ages).toEqual([68, 68]); // already past the steady age: the first row is used
    expect(st.taxDetails.stateTax).toBeGreaterThan(0);
    expect(st.tax).toBeCloseTo(st.taxDetails.federalTax + st.taxDetails.stateTax, 6);
    // Same household in a state with no income tax: no state tax at all.
    expect(calculatePlan({ ...s, stateCode: "FL", workLoc: "FL" }).steady.taxDetails.stateTax).toBe(0);
  });

  it("a surviving spouse is taxed as one person of the survivor's age", () => {
    const s = {
      ...makeDefaultPlan(), ageA: 80, ageB: 70, stopA: 60, stopB: 60, claimA: 67, claimB: 67,
      life: { on: true, deathAgeA: 81, deathAgeB: 95, pensionPct: 0 },
      retireLoc: "US -- national average", stateCode: "MN", workLoc: "MN", relocationYear: TAX_YEAR, savings: 2500000,
    };
    const r = rows(s);
    const widowed = r.find((x) => x.survivor);
    expect(widowed).toBeTruthy();
    expect(widowed.resAges).toEqual([widowed.aB]);
    expect(r[0].resAges).toEqual([80, 70]);
  });
});
