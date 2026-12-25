import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildStateTaxFiles, compactTable, deriveSummary, renderStateTaxFile } from "./state_tax_to_registry.mjs";

const root = `${process.cwd()}/`;
const model = JSON.parse(readFileSync(`${root}test/oracles/state-tax/model-output.json`, "utf8"));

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
  const files = buildStateTaxFiles(model);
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
