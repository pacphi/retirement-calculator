// Replay of real market history through the engine.
//
// The return series in historical-returns/annual-real-stock-returns.json is generated from
// Robert Shiller's US stock market data by tools/oracles/shiller_annual_returns.mjs. It is
// real history, not a simulation. Two things are checked here:
//   1. the series itself, against an independent long-run figure quoted in the audit;
//   2. that the engine behaves sensibly when each historical stretch is played through it.
//
// What this is NOT: a referee for the "money lasts" odds. The series is US shares only (no
// bonds, no fees), and a plan result depends on the default plan, which may change. So the
// replay asserts invariants, never a specific dollar figure or success rate.
import { describe, expect, it } from "vitest";
import history from "./historical-returns/annual-real-stock-returns.json" with { type: "json" };
import mixes from "./historical-returns/mix-real-returns.json" with { type: "json" };
import { makeDefaultPlan } from "../../src/defaultPlan.js";
import { buildPlanInputs } from "../../src/finance/plan.js";
import { simulate } from "../../src/finance/simulate.js";

const series = history.years.map((r) => r.realTotalReturn);
const geometricMean = (xs) => Math.pow(xs.reduce((a, r) => a * (1 + r), 1), 1 / xs.length) - 1;

describe("historical real stock returns (Shiller data)", () => {
  it("covers every year from 1871 with no gaps", () => {
    expect(history.firstYear).toBe(1871);
    expect(history.years.length).toBeGreaterThanOrEqual(150);
    history.years.forEach((r, k) => expect(r.year).toBe(history.firstYear + k));
    for (const r of series) expect(r).toBeGreaterThan(-1);
  });

  it("agrees with an independent long-run source", () => {
    // The UBS Global Investment Returns Yearbook figure quoted in the December 2026 audit:
    // US shares returned 6.6% a year above inflation from 1900 to 2025.
    const from1900 = history.years.filter((r) => r.year >= 1900 && r.year <= 2025).map((r) => r.realTotalReturn);
    expect(from1900).toHaveLength(126);
    expect(Math.abs(geometricMean(from1900) - 0.066)).toBeLessThan(0.005);
  });

  it("contains the well-known crashes", () => {
    const byYear = Object.fromEntries(history.years.map((r) => [r.year, r.realTotalReturn]));
    expect(byYear[1931]).toBeLessThan(-0.25);
    expect(byYear[2008]).toBeLessThan(-0.25);
  });
});

describe("replaying every historical stretch through the engine", () => {
  const inp = buildPlanInputs(makeDefaultPlan());
  const horizon = Number(inp.horizonAge) || 95;
  const length = Math.max(horizon - inp.ageA, horizon - inp.ageB) + 1;
  const ss = { haircut: 1, cutYear: 9999 };
  const windows = [];
  for (let start = 0; start + length <= series.length; start++) windows.push(series.slice(start, start + length));
  const runs = windows.map((returns) => simulate(inp, { ...ss, returns }));
  const steady = simulate(inp, ss);
  const endBalance = (sim) => sim.rows.at(-1).bal;

  it("has enough full-length stretches to mean something", () => {
    expect(windows.length).toBeGreaterThanOrEqual(100);
  });

  it("never produces a broken number, whatever history is played", () => {
    for (const sim of runs) {
      expect(sim.rows).toHaveLength(steady.rows.length);
      for (const r of sim.rows) {
        for (const v of Object.values(r)) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
        expect(r.bal).toBeGreaterThanOrEqual(0);
      }
      expect(sim.depAge === null || sim.depAge > 0).toBe(true);
    }
  });

  it("shows that the order of good and bad years matters", () => {
    // Play each stretch twice: once as it happened, once as a steady return with the same
    // long-run average. If only the average mattered the two would end alike. They do not:
    // some real stretches end with less than their own steady twin, and some with more.
    let worse = 0;
    let better = 0;
    windows.forEach((returns, k) => {
      const twin = simulate(inp, { ...ss, returns: returns.map(() => geometricMean(returns)) });
      if (endBalance(runs[k]) < endBalance(twin)) worse += 1;
      if (endBalance(runs[k]) > endBalance(twin)) better += 1;
    });
    expect(worse).toBeGreaterThan(0);
    expect(better).toBeGreaterThan(0);
  });

  it("a stretch that is better in every single year never ends with less money", () => {
    const base = windows[0];
    const better = base.map((r) => r + 0.01);
    expect(endBalance(simulate(inp, { ...ss, returns: better }))).toBeGreaterThanOrEqual(endBalance(simulate(inp, { ...ss, returns: base })));
  });
});

// The yearly swing behind each return preset (model.returns.volatility.<preset>) is measured
// from the same Shiller file by tools/oracles/shiller_mix_returns.mjs. These checks keep that
// second generated file honest; src/finance/audit-regressions.test.js keeps the registry equal
// to it.
describe("stock and bond mixes measured from the Shiller data", () => {
  it("is generated from the same input file as the stock series", () => {
    expect(mixes.generator).toBe("tools/oracles/shiller_mix_returns.mjs");
    expect(mixes.inputSha256).toBe(history.inputSha256);
    expect(mixes.firstYear).toBe(1900);
    expect(mixes.lastYear).toBe(history.lastYear);
  });

  it("its all-stock figures agree with the stock series", () => {
    const since1900 = history.years.filter((r) => r.year >= 1900).map((r) => r.realTotalReturn);
    expect(mixes.byStockShare["1"].yearlyReturn).toBeCloseTo(geometricMean(since1900), 4);
  });

  it("more in stocks has meant a higher return and a bigger yearly swing", () => {
    const order = ["0", "0.4", "0.6", "0.8", "1"].map((w) => mixes.byStockShare[w]);
    for (let k = 1; k < order.length; k++) {
      expect(order[k].yearlyReturn).toBeGreaterThan(order[k - 1].yearlyReturn);
      expect(order[k].yearlySwing).toBeGreaterThan(order[k - 1].yearlySwing);
    }
  });

  it("its bond figure is in the neighborhood of the published long-run record", () => {
    // UBS Yearbook 2026: US bonds 1.6% a year above inflation, 1900 to 2025. This file's bond
    // returns are approximated from 10-year yields, so only rough agreement is expected.
    expect(Math.abs(mixes.byStockShare["0"].yearlyReturn - 0.016)).toBeLessThan(0.005);
  });
});
