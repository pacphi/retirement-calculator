// pnpm bench: how long the engine takes on this machine, for a person to read.
//
// It prints timings and sets no limit: a clock gives different answers on different machines,
// so the check that can fail a build counts work instead (test/work/workBudget.test.js).
// Use this before and after a change to the engine, on the same machine, and compare.
//
//   pnpm bench              both built-in households
//   pnpm bench -- --paths 5000 --repeat 7
import { calculatePlan, runMonteCarlo } from "../../src/calculatorCore.js";
import { BUILTIN_PROFILES } from "../../src/profiles/builtin.js";
import { DATA_VERSION } from "../../src/data/registry.js";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? Number(process.argv[i + 1]) : fallback;
};
const paths = arg("--paths", 1000);
const repeat = arg("--repeat", 5);

/** Fastest and middle time of `repeat` runs, in milliseconds. The fastest is the least disturbed. */
export function timeIt(fn, times) {
  const ms = [];
  for (let i = 0; i < times; i += 1) {
    const t0 = performance.now();
    fn();
    ms.push(performance.now() - t0);
  }
  ms.sort((a, b) => a - b);
  return { fastest: ms[0], middle: ms[Math.floor(ms.length / 2)] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(`Engine timings on this machine (Node ${process.versions.node}, data version ${DATA_VERSION}).`);
  console.log(`Each figure is the fastest of ${repeat} runs, with the middle run in brackets. No limit is applied.\n`);
  for (const profile of BUILTIN_PROFILES) {
    const plan = profile.make();
    calculatePlan(plan); // first run pays for start-up work; leave it out
    const one = timeIt(() => calculatePlan(plan), repeat * 4);
    const many = timeIt(() => runMonteCarlo(plan, { paths, seed: 12345 }), repeat);
    console.log(`${profile.name}`);
    console.log(`  one plan (six projections):      ${one.fastest.toFixed(1)} ms  (${one.middle.toFixed(1)} ms)`);
    console.log(`  what-if run, ${paths} made-up futures: ${many.fastest.toFixed(0)} ms  (${many.middle.toFixed(0)} ms)\n`);
  }
}
