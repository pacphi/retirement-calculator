#!/usr/bin/env node
// Turn the model's answers (test/oracles/state-tax/model-output.json, written by
// tools/oracles/policyengine_state.py) into registry parameters:
//
//   data/params/us/states/<xx>.yaml     one generated file per state filled from the model
//   data/params/us/state-tax-model.yaml the shared description of the tables (grid, model
//                                       version, which states were and were not filled)
//
//   node tools/oracles/state_tax_to_registry.mjs            write the files
//   node tools/oracles/state_tax_to_registry.mjs --check    exit 1 if a file is out of date
//
// Nothing here adds a number. Every figure is copied from the model's output or worked out
// from it by a rule written below (for example "does this state tax Social Security?" is
// answered by looking at whether the model's tax rises when Social Security is added).
// The generated files say "do not edit": change tools/oracles/state_tax_grid.yaml, re-run
// the Python script, then run `pnpm data:state-tax`.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const modelFile = join(root, "test", "oracles", "state-tax", "model-output.json");
const statesDir = join(root, "data", "params", "us", "states");
const sharedFile = join(root, "data", "params", "us", "state-tax-model.yaml");

const TYPE_ORDER = ["wages", "publicPension", "federalPension", "military", "privatePension", "ira", "other"];

/** One year after the model run: when a person must look at these tables again. */
const reviewBy = (computedOn) => `${Number(computedOn.slice(0, 4)) + 1}${computedOn.slice(4)}`;

/**
 * The plain facts shown on screen, each worked out from the model's table.
 * Exported for the tests.
 */
export function deriveSummary(state, grid) {
  const { table } = state;
  const levels = grid.incomeLevels;
  const BANDS = Object.keys(grid.ages);
  const oldest = BANDS[BANDS.length - 1];
  const at = (status, band, type, level, si = 0) => table[status][band][type][si][levels.indexOf(level)];
  let hasIncomeTax = false;
  for (const status of ["single", "married"]) {
    for (const band of BANDS) {
      const cell = table[status][band];
      if (cell.zero.some((v) => v > 0)) hasIncomeTax = true;
      for (const type of TYPE_ORDER) if (cell[type].some((row) => row.some((v) => v > 0))) hasIncomeTax = true;
    }
  }
  // "Taxed" = the model charges tax on that kind of income, on its own, at some income level
  // on the grid for a person or couple aged 65 or older. "Not taxed" = zero at every level.
  const taxed = (type, band) => ["single", "married"].some((status) => table[status][band][type][0].some((v) => v > 0));
  const mid = levels.includes(50000) ? 50000 : levels[Math.floor(levels.length / 2)];
  const refs = grid.referenceHouseholds;
  const total = (h) => Object.values(h.income).reduce((a, b) => a + b, 0) + h.social_security;
  const round4 = (x) => Math.round(x * 10000) / 10000;
  return {
    hasIncomeTax,
    // Share of income the example worker pays (single, $100,000 of wages).
    wageRate: round4(Math.max(0, state.examples.worker) / total(refs.worker)),
    // Share of TOTAL income the example retired couple pays, Social Security included.
    retireRate: round4(Math.max(0, state.examples.retiredCouple) / total(refs.retiredCouple)),
    // What Social Security adds to the example households' state tax in the model. This is
    // NOT a yes/no on "does the state tax benefits": adding benefits can raise tax without the
    // benefits being taxed (they can use up an exclusion shared with pension income, as in
    // Colorado, or push other income over a line), so the app reports the amount instead.
    socialSecurityAdds: {
      retiredCouple: Math.max(0, state.examples.retiredCouple) - Math.max(0, state.examples.retiredCoupleNoSocialSecurity),
      retiredSingle: Math.max(0, state.examples.retiredSingle) - Math.max(0, state.examples.retiredSingleNoSocialSecurity),
    },
    taxes65plus: Object.fromEntries(TYPE_ORDER.map((t) => [t, taxed(t, oldest)])),
    taxesTradWithdrawal: taxed("ira", oldest),
    // Tax on one kind of income and nothing else, for a couple both 65 or older.
    exampleIncome: mid,
    onExampleIncomeCouple65plus: Object.fromEntries(TYPE_ORDER.map((t) => [t, Math.max(0, at("married", oldest, t, mid))])),
  };
}

/**
 * Shrink a table by writing "=name" where a block repeats an earlier one: an income type whose
 * rows equal an earlier type's in the same cell, or an age band whose whole cell equals an
 * earlier band's. The app follows these pointers when it reads the table. Nothing is lost.
 */
export function compactTable(table, bandKeys) {
  const out = {};
  for (const status of Object.keys(table)) {
    out[status] = {};
    const seenBands = [];
    for (const band of bandKeys) {
      const cell = table[status][band];
      const sameBand = seenBands.find((b) => JSON.stringify(table[status][b]) === JSON.stringify(cell));
      if (sameBand) { out[status][band] = `=${sameBand}`; seenBands.push(band); continue; }
      const c = { zero: cell.zero };
      const seenTypes = [];
      for (const type of TYPE_ORDER) {
        const same = seenTypes.find((t) => JSON.stringify(cell[t]) === JSON.stringify(cell[type]));
        c[type] = same ? `=${same}` : cell[type];
        seenTypes.push(type);
      }
      out[status][band] = c;
      seenBands.push(band);
    }
  }
  return out;
}

function build(model) {
  const { grid, coverage, packages, computedOn, taxYear } = model;
  const version = packages["policyengine-us"];
  const modelLine = `Computed with PolicyEngine US ${version} on ${computedOn} for tax year ${taxYear}, for the households listed in tools/oracles/state_tax_grid.yaml.`;
  const common = {
    tier: "C",
    confidence: "estimate",
    indexation: "cpi",
    cadence: "yearly",
    next_expected: null,
    review_by: reviewBy(computedOn),
    last_verified: null,
    source: { id: "policyengine.us" },
  };
  const files = {};

  for (const code of Object.keys(model.states).sort()) {
    const st = model.states[code];
    const cov = coverage[code];
    const summary = deriveSummary(st, grid);
    const value = {
      name: st.name,
      basis: "model",
      model: { name: "PolicyEngine US", version, computedOn, taxYear, newestRuleYear: cov.newestRuleYear },
      ...summary,
      examples: st.examples,
      ssLevels: st.socialSecurityLevels,
      table: compactTable(st.table, Object.keys(grid.ages)),
    };
    const rec = {
      label: `${st.name}: state income tax for standard households (computed)`,
      unit: "USD of state income tax a year (table) and derived shares",
      ...common,
      rationale: `${modelLine} An estimate from an open-source model, not the state's own worksheet. The app reads between the table's points for other incomes. ${cov.why}`,
      notes: summary.hasIncomeTax
        ? "Generated file. The table holds the model's state income tax for one kind of income at a time; \"=name\" means the same figures as that earlier block. Local income taxes, itemized deductions, dependants and credits that need facts the app does not ask for are not in it. last_verified stays empty: these figures were computed, not compared with the state's own publications."
        : "Generated file. The model returns zero state income tax for every household on the grid.",
      values: { [`${taxYear}-01-01`]: value },
    };
    files[join(statesDir, `${code.toLowerCase()}.yaml`)] = {
      header: ` ${st.name}: state income tax table. GENERATED by tools/oracles/state_tax_to_registry.mjs from the model's answers in\n test/oracles/state-tax/model-output.json. Do not edit by hand: change tools/oracles/state_tax_grid.yaml, re-run\n tools/oracles/policyengine_state.py, then run: pnpm data:state-tax\n How to read the table: data/README.md ("State tax tables").`,
      doc: { [`us.state.${code.toLowerCase()}.tax_profile`]: rec },
    };
  }

  const notFilled = Object.fromEntries(
    Object.entries(coverage).filter(([, c]) => c.status !== "model").map(([code, c]) => [code, { name: c.name, newestRuleYear: c.newestRuleYear, why: c.why }]),
  );
  files[sharedFile] = {
    header: ` How the state income tax tables are built. GENERATED by tools/oracles/state_tax_to_registry.mjs. Do not edit by hand:\n change tools/oracles/state_tax_grid.yaml, re-run tools/oracles/policyengine_state.py, then run: pnpm data:state-tax`,
    doc: {
      "us.state.tax_model": {
        label: "State income tax tables: the households they were computed for, and which states they cover",
        unit: "settings",
        ...common,
        indexation: "n/a",
        rationale: `${modelLine} Every setting below is a choice made in that file, not a fact.`,
        notes: "Generated file. `notFilled` lists the states that got no numbers from the model, and why.",
        values: {
          [`${taxYear}-01-01`]: {
            model: { name: "PolicyEngine US", version, core: packages["policyengine-core"], computedOn, taxYear, outputVariable: model.outputVariable },
            incomeLevels: grid.incomeLevels,
            // Youngest band first. A person is in the last band whose fromAge they have reached.
            ageBands: Object.entries(grid.ages).map(([key, a]) => ({ key, fromAge: a.from, modeledAtAge: a.modeled_at, label: a.label })),
            socialSecurityMinEffect: grid.socialSecurityMinEffect,
            incomeTypes: Object.fromEntries(Object.entries(grid.incomeTypes).map(([k, v]) => [k, v.label])),
            referenceHouseholds: Object.fromEntries(Object.entries(grid.referenceHouseholds).map(([k, v]) => [k, v.label])),
            filled: Object.keys(model.states).sort(),
            notFilled,
            assumptions: [
              `Each age band is computed at one age: ${Object.values(grid.ages).map((a) => `${a.modeled_at} for ${a.label}`).join(", ")}. In a couple both people are that age. A tax break that starts partway through a band is not counted for that band, so the table errs toward more tax.`,
              "A couple of different age bands gets the average of the two bands' figures.",
              "In a couple, one person has all the wages, pensions and withdrawals. Social Security is split half and half.",
              "For a mix of incomes the app blends the one-kind-of-income tables, each read at the household's TOTAL income, weighted by each kind's share.",
              "Income above the highest table point continues at the last step's rate. The same goes for Social Security above its highest point.",
              `Where adding Social Security never moves a state's tax by more than $${grid.socialSecurityMinEffect} for any household on the grid, that state's table leaves Social Security out.`,
              "The app does not label a state as taxing or not taxing Social Security. It shows what Social Security adds to the example households' tax in the model, because benefits can raise a state's tax without being taxed themselves.",
              "Rental income and realized investment gains are treated like interest. States with special rules for gains are not captured.",
              "A government pension is treated the same whether it comes from that state or another. Some states exempt only their own plans.",
              "No dependants, no itemized deductions, no rent or property tax paid, no local (city or county) income tax.",
              "A negative model result (a refundable credit larger than the tax) counts as zero tax in the app.",
              "The tables are in tax-year dollars and are treated as keeping pace with prices in later years. States that do not index their brackets will tax somewhat more over time.",
            ],
          },
        },
      },
    },
  };
  return files;
}

const render = ({ header, doc }) => {
  const d = new YAML.Document(doc, { aliasDuplicateObjects: false });
  YAML.visit(d, {
    Seq(_, node) { if (node.items.every((i) => YAML.isScalar(i))) node.flow = true; },
    Map(_, node) {
      if (node.items.length > 0 && node.items.every((p) => YAML.isScalar(p.value) && ["number", "boolean"].includes(typeof p.value.value))) node.flow = true;
    },
  });
  d.commentBefore = header;
  return d.toString({ lineWidth: 0, flowCollectionPadding: false });
};

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  if (!existsSync(modelFile)) {
    console.error("test/oracles/state-tax/model-output.json is missing. Run tools/oracles/policyengine_state.py first (see its header).");
    process.exit(1);
  }
  const files = build(JSON.parse(readFileSync(modelFile, "utf8")));
  const check = process.argv.includes("--check");
  let stale = false;
  mkdirSync(statesDir, { recursive: true });
  const wanted = new Set(Object.keys(files));
  for (const name of existsSync(statesDir) ? readdirSync(statesDir) : []) {
    const p = join(statesDir, name);
    if (!wanted.has(p)) {
      if (check) { console.error(`data/params/us/states/${name} is not in the model output.`); stale = true; } else rmSync(p);
    }
  }
  for (const [path, file] of Object.entries(files)) {
    const text = render(file);
    if (check) {
      if (!existsSync(path) || readFileSync(path, "utf8") !== text) { console.error(`${path.replace(`${root}/`, "")} is out of date. Run: pnpm data:state-tax`); stale = true; }
    } else writeFileSync(path, text);
  }
  if (stale) process.exit(1);
  console.log(check ? "State tax parameter files match the model output." : `Wrote ${Object.keys(files).length - 1} state files and the shared description.`);
}

export { build as buildStateTaxFiles, render as renderStateTaxFile };
