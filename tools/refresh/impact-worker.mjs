// Child process of impact.mjs: run every sample household on ONE version of the data and
// print the results as JSON.
//
// The hook below hands the engine the parameter file named in IMPACT_PARAMS_FILE whenever it
// asks for the built one. That lets the same engine code run on two versions of the data, in
// two child processes, without changing any source file.
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import YAML from "yaml";

if (process.env.IMPACT_PARAMS_FILE) {
  const target = pathToFileURL(process.env.IMPACT_PARAMS_FILE).href;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      return nextResolve(specifier.endsWith("params.generated.json") ? target : specifier, context);
    },
  });
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const load = (rel) => import(pathToFileURL(join(root, rel)).href);
const { builtinProfile } = await load("src/profiles/builtin.js");
const { calculatePlan } = await load("src/finance/plan.js");
const { DATA_VERSION } = await load("src/data/registry.js");
const { planFor } = await load("tools/refresh/households.mjs");

const households = YAML.parse(readFileSync(join(root, "data", "sample-households.yaml"), "utf8"));
const out = households.map((h) => {
  try {
    const result = calculatePlan(planFor(h, builtinProfile));
    const sim = result.simChosen;
    const last = sim.rows.at(-1);
    return {
      id: h.id, label: h.label,
      // null means the money lasts through the last year modeled
      runsOutAtAge: sim.depAge, lastYearModeled: last.cal,
      endingBalance: Math.round(last.bal),
      firstYearTax: Math.round(sim.rows[0].tax),
      steadyIncome: Math.round(result.steady.net),
      lifetimeTax: Math.round(sim.rows.reduce((a, r) => a + r.tax, 0)),
    };
  } catch (e) {
    return { id: h.id, label: h.label, error: e.message };
  }
});
console.log(JSON.stringify({ dataVersion: DATA_VERSION, households: out }));
