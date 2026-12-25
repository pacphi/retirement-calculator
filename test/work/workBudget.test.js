// A speed guard that counts work instead of reading a clock, so it gives the same answer on a
// laptop, a phone-class CI runner and a busy two-core machine. See docs/performance.md.
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/data/registry.js", async (orig) => (await import("./counters.js")).countedExports("registry", await orig()));
vi.mock("../../src/finance/tax.js", async (orig) => (await import("./counters.js")).countedExports("tax", await orig()));
vi.mock("../../src/finance/simulate.js", async (orig) => {
  const c = await import("./counters.js");
  return c.countedExports("simulate", await orig(), { onResult: { simulate: (r) => { c.work.simulatedYears += r.rows.length; } } });
});

import { calculatePlan, runMonteCarlo } from "../../src/calculatorCore.js";
import { BUILTIN_PROFILES } from "../../src/profiles/builtin.js";
import { WORK_BUDGET } from "./budget.js";
import { resetWork, workSummary } from "./counters.js";

const measure = (fn) => {
  resetWork();
  fn();
  return workSummary();
};
const over = (what, got, limit) => `${what}: ${got.toFixed(1)} per simulated year, budget ${limit}. `
  + "If this is a deliberate change, raise the budget in test/work/budget.js and update docs/performance.md; "
  + "if not, something new is running inside the yearly loop.";

describe.each(BUILTIN_PROFILES.map((p) => [p.name, p.make]))("work budget: %s", (_name, make) => {
  const plan = measure(() => calculatePlan(make()));
  const mc = measure(() => runMonteCarlo(make(), { paths: 100, seed: 12345 }));

  it("counts something (the wrappers are in place)", () => {
    expect(plan.simulations).toBe(6);
    expect(plan.simulatedYears).toBeGreaterThan(100);
    expect(plan.federalTaxYears).toBeGreaterThan(plan.simulatedYears);
    expect(mc.simulations).toBe(100);
  });

  it("the engine never asks where a number comes from", () => {
    expect(plan.provenanceLookups).toBe(WORK_BUDGET.provenanceLookups);
    expect(mc.provenanceLookups).toBe(WORK_BUDGET.provenanceLookups);
  });

  it("registry lookups per simulated year stay inside the budget", () => {
    for (const run of [plan, mc]) {
      expect(run.valueLookupsPerYear, over("registry lookups", run.valueLookupsPerYear, WORK_BUDGET.valueLookupsPerYear)).toBeLessThanOrEqual(WORK_BUDGET.valueLookupsPerYear);
    }
  });

  it("federal tax calculations per simulated year stay inside the budget", () => {
    for (const run of [plan, mc]) {
      expect(run.federalTaxYearsPerYear, over("federal tax calculations", run.federalTaxYearsPerYear, WORK_BUDGET.federalTaxYearsPerYear)).toBeLessThanOrEqual(WORK_BUDGET.federalTaxYearsPerYear);
    }
  });

  it("twice the paths is twice the simulated years: the what-if run has no hidden extra passes", () => {
    const double = measure(() => runMonteCarlo(make(), { paths: 200, seed: 12345 }));
    expect(double.simulations).toBe(200);
    expect(double.simulatedYears).toBe(mc.simulatedYears * 2);
  });

  it("the same plan costs the same work every time (nothing is rebuilt per run)", () => {
    const again = measure(() => calculatePlan(make()));
    expect(again).toEqual(plan);
  });
});
