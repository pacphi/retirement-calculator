// State income tax tables. PolicyEngine US (open-source tax model) is the SOURCE of these
// figures, not an outside referee: the tables in the registry were computed by
// tools/oracles/policyengine_state.py (answers in state-tax/model-output.<tax year>.json, one
// file per tax year, never edited by hand). A state the model was not trusted for in the
// newest year keeps the table from the last year it was ("carried"). So this file does not show the tables are right. It checks three narrower things:
//   1. the registry holds exactly what the model said;
//   2. the app returns the model's own figure at every table point;
//   3. how far the app's reading BETWEEN points lands from the model, on 1,840 households
//      with mixed income that are not on the table (the "accuracy check" households).
import { describe, expect, it } from "vitest";
import { residenceTaxForYear, stateTaxFromTable, STATE_TAX_INCOME_TYPES } from "../../src/finance/residenceTax.js";
import { readdirSync, readFileSync } from "node:fs";
import { STATE_TAX_MODEL, TAX_YEAR, US_STATE_TAX, US_STATES_WITHOUT_PROFILE } from "../../src/retirementData.js";

const dir = `${process.cwd()}/test/oracles/state-tax/`;
const models = readdirSync(dir)
  .filter((name) => /^model-output\.\d{4}\.json$/.test(name))
  .sort()
  .map((name) => JSON.parse(readFileSync(dir + name, "utf8")));
// The run the registry's base year points at, and for each state the newest run that filled it.
const model = models.find((m) => m.taxYear === STATE_TAX_MODEL.model.taxYear);
const sourceOf = (code) => models.filter((m) => m.taxYear <= model.taxYear && m.states[code]).at(-1);
const filled = Object.keys(model.states);
const withTable = [...new Set(models.filter((m) => m.taxYear <= model.taxYear).flatMap((m) => Object.keys(m.states)))].sort();
const carried = withTable.filter((code) => !filled.includes(code));
const bands = Object.keys(model.grid.ages);
const levels = model.grid.incomeLevels;

describe(`state income tax tables from ${model.model} ${model.packages["policyengine-us"]} (tax year ${model.taxYear})`, () => {
  it("the newest run is for the base year", () => {
    expect(model.taxYear).toBe(TAX_YEAR);
  });

  it("records which model, which version and when", () => {
    expect(model.packages["policyengine-us"]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(model.computedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(STATE_TAX_MODEL.model.version).toBe(model.packages["policyengine-us"]);
    expect(STATE_TAX_MODEL.model.computedOn).toBe(model.computedOn);
    expect(STATE_TAX_MODEL.incomeLevels).toEqual(levels);
  });

  it("every state and DC is either filled from the model or listed as not filled, with a reason", () => {
    expect(Object.keys(model.coverage)).toHaveLength(51);
    for (const [code, c] of Object.entries(model.coverage)) {
      expect(["model", "not-filled"], code).toContain(c.status);
      expect(c.why.length, code).toBeGreaterThan(20);
      expect(c.status === "model", code).toBe(filled.includes(code));
    }
    expect(STATE_TAX_MODEL.filled).toEqual([...filled].sort());
    expect(Object.keys(STATE_TAX_MODEL.notFilled).sort()).toEqual(Object.keys(model.coverage).filter((c) => !filled.includes(c)).sort());
  });

  it("a state that was not filled keeps its last table (labeled with that table's year), keeps a hand-set profile, or is not offered", () => {
    expect(Object.keys(STATE_TAX_MODEL.carried).sort()).toEqual(carried);
    for (const code of Object.keys(STATE_TAX_MODEL.notFilled)) {
      const p = US_STATE_TAX[code];
      if (carried.includes(code)) {
        expect(p.basis, code).toBe("model");
        expect(p.model.taxYear, code).toBe(sourceOf(code).taxYear);
        expect(p.model.taxYear, code).toBeLessThan(model.taxYear);
        expect(STATE_TAX_MODEL.carried[code].taxYear, code).toBe(p.model.taxYear);
        expect(STATE_TAX_MODEL.carried[code].why.length, code).toBeGreaterThan(20);
      } else if (p) expect(p.basis, code).toBe("curated");
      else expect(US_STATES_WITHOUT_PROFILE[code], code).toBeTruthy();
    }
    for (const code of filled) {
      expect(US_STATE_TAX[code].basis, code).toBe("model");
      expect(US_STATE_TAX[code].model.taxYear, code).toBe(model.taxYear);
    }
  });

  it("the app returns the model's own figure at every table point (never below zero)", () => {
    let checked = 0;
    for (const code of withTable) {
      const st = sourceOf(code).states[code];
      for (const status of ["single", "married"]) {
        for (const band of bands) {
          const age = model.grid.ages[band].modeled_at;
          const ages = status === "single" ? [age] : [age, age];
          st.socialSecurityLevels.forEach((ss, si) => {
            const want0 = Math.max(0, st.table[status][band].zero[si]);
            expect(stateTaxFromTable(US_STATE_TAX[code], STATE_TAX_MODEL, { status, ages, income: {}, socialSecurity: ss }), `${code} ${status} ${band} no income`).toBeCloseTo(want0, 6);
            for (const type of STATE_TAX_INCOME_TYPES) {
              levels.forEach((n, ni) => {
                const want = Math.max(0, st.table[status][band][type][si][ni]);
                const got = stateTaxFromTable(US_STATE_TAX[code], STATE_TAX_MODEL, { status, ages, income: { [type]: n }, socialSecurity: ss });
                if (Math.abs(got - want) > 1e-6) throw new Error(`${code} ${status} ${band} ${type} ${n} SS ${ss}: app ${got}, model ${want}`);
                checked++;
              });
            }
          });
        }
      }
    }
    expect(checked).toBeGreaterThan(20000);
  });

  it("the example households shown on screen are the model's exact answers", () => {
    for (const code of withTable) expect(US_STATE_TAX[code].examples, code).toEqual(sourceOf(code).states[code].examples);
  });
});

describe("sanity checks on the model's answers", () => {
  it("states with no income tax come out at zero for every household on the table", () => {
    const none = filled.filter((c) => !model.coverage[c].hasIncomeTaxCalculation);
    expect(none.sort()).toEqual(["AK", "FL", "NV", "SD", "TN", "TX", "WY"]);
    for (const code of none) {
      expect(US_STATE_TAX[code].hasIncomeTax, code).toBe(false);
      const numbers = [];
      const walk = (v) => { if (typeof v === "number") numbers.push(v); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
      walk(model.states[code].table);
      expect(numbers.length, code).toBeGreaterThan(100);
      expect(numbers.every((v) => v === 0), code).toBe(true);
    }
  });

  it("Mississippi taxes each extra dollar of wages at 4% in 2026 (the audit's figure)", () => {
    const row = models.find((m) => m.taxYear === 2026).states.MS.table.single.under55.wages[0];
    const top = levels.length - 1;
    expect((row[top] - row[top - 1]) / (levels[top] - levels[top - 1])).toBeCloseTo(0.04, 4);
  });

  it("and at 3.75% in 2027 (the rate on the state revenue department's own page)", () => {
    const row = models.find((m) => m.taxYear === 2027).states.MS.table.single.under55.wages[0];
    const top = levels.length - 1;
    expect((row[top] - row[top - 1]) / (levels[top] - levels[top - 1])).toBeCloseTo(0.0375, 4);
  });

  it("Colorado: Social Security adds almost nothing at 65 or older, and real tax at 62 to 64", () => {
    // Colorado Department of Revenue, "Income Tax Topics: Social Security, Pensions and
    // Annuities" (revised January 2025): 65 or older subtract all federally taxable benefits;
    // 55 to 64 subtract up to $20,000 unless income is under the 2025 limit.
    // Checked for a household on wages of $100,000, where no retirement-income exclusion or
    // high-income add-back gets in the way.
    const co = model.states.CO;
    const ni = levels.indexOf(100000);
    const si = co.socialSecurityLevels.indexOf(45000);
    for (const status of ["single", "married"]) {
      const old = co.table[status].age65plus.wages;
      expect(old[si][ni] - old[0][ni], `${status} 65+`).toBeLessThan(0.01 * 45000);
    }
    // A single person: $45,000 of benefits is about $38,000 taxable, over the $20,000 limit.
    // (A couple's benefits are split between two people, each with their own limit.)
    const mid = co.table.single.age62to64.wages;
    expect(mid[si][ni] - mid[0][ni], "single 62-64").toBeGreaterThan(0.012 * 45000);
  });
});

describe("how close the app's reading between table points is to the model", () => {
  const cols = model.holdout.columns;
  // Each state's check households come from the run its table came from.
  const rows = models.flatMap((m) => m.holdout.rows.filter((r) => sourceOf(r[0]) === m));
  const results = rows.map((r) => {
    const o = Object.fromEntries(cols.map((c, k) => [c, r[k]]));
    const ages = o.ageB == null ? [o.ageA] : [o.ageA, o.ageB];
    const income = Object.fromEntries(STATE_TAX_INCOME_TYPES.map((t) => [t, o[t]]));
    // Through the same door the simulation uses.
    const kinds = ["publicPension", "federalPension", "military", "privatePension"].filter((k) => o[k] > 0);
    const got = kinds.length <= 1
      ? residenceTaxForYear(US_STATE_TAX[o.state], {
          status: o.status, ages, wages: o.wages, pension: kinds.length ? o[kinds[0]] : 0, pensionKind: kinds[0],
          deferredWithdrawal: o.ira, otherOrdinary: o.other, ss: o.socialSecurity,
        })
      : stateTaxFromTable(US_STATE_TAX[o.state], STATE_TAX_MODEL, { status: o.status, ages, income, socialSecurity: o.socialSecurity });
    const want = Math.max(0, o.stateIncomeTax);
    const total = Object.values(income).reduce((a, b) => a + b, 0) + o.socialSecurity;
    return { state: o.state, err: got - want, share: Math.abs(got - want) / total };
  });
  const within = (limit) => results.filter((r) => r.share <= limit).length / results.length;

  it("uses the fixed set of mixed-income households", () => {
    expect(results.length).toBe(withTable.length * 40);
    for (const m of models) expect(m.holdout.columns).toEqual(cols);
    expect(model.holdout.seed).toBe(20261225);
  });

  // These bounds describe the measured gap on 2026-12-25 with a little room. They are a
  // tripwire for a change that makes the reading worse, not a claim about any one household.
  it("lands within 1% of total income for at least 97 in 100 households", () => {
    expect(within(0.01)).toBeGreaterThanOrEqual(0.97);
  });
  it("is never off by more than 3% of total income", () => {
    expect(Math.max(...results.map((r) => r.share))).toBeLessThan(0.03);
  });
  it("is within $100 for at least two households in three", () => {
    expect(results.filter((r) => Math.abs(r.err) <= 100).length / results.length).toBeGreaterThanOrEqual(0.66);
  });
  it("errs toward more tax, not less, on average", () => {
    expect(results.reduce((a, r) => a + r.err, 0) / results.length).toBeGreaterThanOrEqual(0);
    // Fewer than 2 in 100 households are under by more than $500.
    expect(results.filter((r) => r.err < -500).length / results.length).toBeLessThan(0.02);
  });
});
