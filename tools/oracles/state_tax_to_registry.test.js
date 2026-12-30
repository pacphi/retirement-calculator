import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildStateTaxFiles, compactTable, deriveSummary, readModelOutputs, renderStateTaxFile } from "./state_tax_to_registry.mjs";

const root = `${process.cwd()}/`;
const models = readModelOutputs();

// A made-up state, NOT any real state's figures, small enough to check by eye.
const grid = {
  incomeLevels: [50000, 100000],
  ages: { young: { from: 0, modeled_at: 50, label: "under 65" }, old: { from: 65, modeled_at: 65, label: "65 or older" } },
  referenceHouseholds: {
    worker: { income: { wages: 100000 }, social_security: 0 },
    retiredCouple: { income: { publicPension: 40000, ira: 30000 }, social_security: 40000 },
    retiredSingle: { income: { privatePension: 20000, ira: 20000 }, social_security: 24000 },
  },
};
const cell = (pension) => ({
  zero: [0], wages: [[1000, 3000]], publicPension: [pension], federalPension: [pension], military: [[0, 0]],
  privatePension: [[900, 2800]], ira: [[900, 2800]], other: [[1000, 3000]],
});
const state = {
  name: "Testland",
  socialSecurityLevels: [0],
  table: { single: { young: cell([900, 2800]), old: cell([0, 0]) }, married: { young: cell([900, 2800]), old: cell([0, 0]) } },
  examples: { worker: 3000, retiredCouple: 550, retiredCoupleNoSocialSecurity: 330, retiredSingle: -40, retiredSingleNoSocialSecurity: -40 },
};

describe("deriveSummary: the facts shown on screen come from the table", () => {
  const s = deriveSummary(state, grid);
  it("works out shares of income for the example households", () => {
    expect(s.hasIncomeTax).toBe(true);
    expect(s.wageRate).toBe(0.03); // 3,000 of 100,000
    expect(s.retireRate).toBe(0.005); // 550 of 110,000, Social Security included
  });
  it("says a kind of income is not taxed at 65 or older only when it is zero at every level", () => {
    expect(s.taxes65plus).toEqual({ wages: true, publicPension: false, federalPension: false, military: false, privatePension: true, ira: true, other: true });
    expect(s.taxesTradWithdrawal).toBe(true);
  });
  it("reports what Social Security adds for the example households, never below-zero tax", () => {
    expect(s.socialSecurityAdds).toEqual({ retiredCouple: 220, retiredSingle: 0 });
  });
  it("quotes the tax on one kind of income from the table itself", () => {
    expect(s.exampleIncome).toBe(50000);
    expect(s.onExampleIncomeCouple65plus.wages).toBe(1000);
    expect(s.onExampleIncomeCouple65plus.publicPension).toBe(0);
  });
  it("sees a state with all zeros as having no income tax", () => {
    const zero = JSON.parse(JSON.stringify(state).replace(/\d+/g, "0"));
    zero.socialSecurityLevels = [0];
    expect(deriveSummary({ ...zero, examples: { worker: 0, retiredCouple: 0, retiredCoupleNoSocialSecurity: 0, retiredSingle: 0, retiredSingleNoSocialSecurity: 0 } }, grid).hasIncomeTax).toBe(false);
  });
});

describe("compactTable: repeats become \"=name\" pointers and nothing is lost", () => {
  const compact = compactTable(state.table, ["young", "old"]);
  it("points a repeated income kind at the first one with the same figures", () => {
    expect(compact.single.young.federalPension).toBe("=publicPension");
    expect(compact.single.young.privatePension).toBe("=publicPension");
    expect(compact.single.young.ira).toBe("=publicPension");
    expect(compact.single.old.privatePension).toEqual([[900, 2800]]); // differs from the pension there
    expect(compact.single.old.ira).toBe("=privatePension");
    expect(compact.single.young.other).toBe("=wages");
    expect(compact.single.young.wages).toEqual([[1000, 3000]]);
  });
  it("points a repeated age band at the earlier one", () => {
    const same = { single: { young: cell([1, 2]), old: cell([1, 2]) } };
    expect(compactTable(same, ["young", "old"]).single.old).toBe("=young");
  });
  it("expands back to the original", () => {
    const follow = (group, key) => { let v = group[key]; while (typeof v === "string") v = group[v.slice(1)]; return v; };
    for (const status of ["single", "married"]) {
      for (const band of ["young", "old"]) {
        const c = follow(compact[status], band);
        for (const type of Object.keys(state.table[status][band])) expect(follow(c, type)).toEqual(state.table[status][band][type]);
      }
    }
  });
});

describe("the committed state files are exactly what the model output produces", () => {
  const files = buildStateTaxFiles(models);
  it("every generated file is up to date (run `pnpm data:state-tax` if not)", () => {
    for (const [path, file] of Object.entries(files)) {
      expect(existsSync(path), path).toBe(true);
      expect(readFileSync(path, "utf8") === renderStateTaxFile(file), `${path.replace(root, "")} is out of date`).toBe(true);
    }
  });
  it("no state file exists that the model output does not account for", () => {
    const want = new Set(Object.keys(files).map((p) => p.split("/").pop()));
    for (const name of readdirSync(`${root}data/params/us/states`)) expect(want.has(name), name).toBe(true);
  });
});

describe("one table per tax year, and the last one is carried forward", () => {
  // Two made-up runs: "AA" is filled in both years, "BB" only in the first.
  const run = (taxYear, codes, grid2 = {}) => ({
    taxYear,
    computedOn: `${taxYear - 1}-12-25`,
    outputVariable: "state_income_tax",
    packages: { "policyengine-us": "9.9.9", "policyengine-core": "9.9.9" },
    grid: { ...grid, incomeTypes: { wages: { label: "Pay" } }, socialSecurityMinEffect: 25, ...grid2,
      referenceHouseholds: Object.fromEntries(Object.entries(grid.referenceHouseholds).map(([k, v]) => [k, { ...v, label: k }])) },
    coverage: {
      AA: { name: "Aland", newestRuleYear: taxYear, status: "model", why: `The model's files for this state carry a rule dated ${taxYear}.` },
      BB: codes.includes("BB")
        ? { name: "Beland", newestRuleYear: taxYear, status: "model", why: `The model's files for this state carry a rule dated ${taxYear}.` }
        : { name: "Beland", newestRuleYear: taxYear - 1, status: "not-filled", why: "The newest dated rule is too old and nobody has confirmed it." },
    },
    states: Object.fromEntries(codes.map((c) => [c, { ...state, name: c === "AA" ? "Aland" : "Beland" }])),
  });
  const files = buildStateTaxFiles([run(2031, ["AA"]), run(2030, ["AA", "BB"])]); // any order
  const rec = (code) => Object.values(Object.entries(files).find(([p]) => p.endsWith(`/${code}.yaml`))[1].doc)[0];
  const shared = Object.values(Object.entries(files).find(([p]) => p.endsWith("state-tax-model.yaml"))[1].doc)[0];

  it("a state filled in both years has a dated table for each", () => {
    expect(Object.keys(rec("aa").values)).toEqual(["2030-01-01", "2031-01-01"]);
    expect(rec("aa").values["2031-01-01"].model.taxYear).toBe(2031);
    expect(rec("aa").rationale).toMatch(/for tax year 2031/);
    expect(rec("aa").rationale).not.toMatch(/stays in use/);
  });
  it("a state not filled in the newest year keeps only its earlier table and says why", () => {
    expect(Object.keys(rec("bb").values)).toEqual(["2030-01-01"]);
    expect(rec("bb").rationale).toMatch(/for tax year 2030/);
    expect(rec("bb").rationale).toMatch(/Not filled for tax year 2031, so the 2030 table stays in use: The newest dated rule is too old/);
    expect(rec("bb").review_by).toBe("2030-12-25"); // a year after ITS run, not the newest one
  });
  it("the shared description lists it as carried, in the newest year only", () => {
    expect(Object.keys(shared.values)).toEqual(["2030-01-01", "2031-01-01"]);
    expect(shared.values["2031-01-01"].filled).toEqual(["AA"]);
    expect(Object.keys(shared.values["2031-01-01"].notFilled)).toEqual(["BB"]);
    expect(shared.values["2031-01-01"].carried).toEqual({ BB: { name: "Beland", taxYear: 2030, newestRuleYear: 2030, why: "The newest dated rule is too old and nobody has confirmed it." } });
    expect(shared.values["2030-01-01"].carried).toBeUndefined();
  });
  it("refuses to mix years whose households differ, because the app reads every table one way", () => {
    expect(() => buildStateTaxFiles([run(2030, ["AA", "BB"]), run(2031, ["AA"], { incomeLevels: [50000, 120000] })])).toThrow(/households in the 2030 model output differ from those in 2031/);
  });
});
