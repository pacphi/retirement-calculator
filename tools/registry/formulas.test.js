import { describe, expect, it } from "vitest";
import { exportsName, loadFormulas, validateFormula, validateFormulas } from "./formulas.mjs";
import { buildRegistry } from "./lib.mjs";

const files = {
  "src/finance/tax.js": "export const fedTax = () => 0;\nexport function taxableSS() {}\nconst hidden = 1;\nexport { hidden as shown };\n",
  "src/finance/tax.test.js": "// tests",
  "test/oracles/x/vectors.json": "{}",
  "test/oracles/x.test.js": "// test",
};
const ctx = {
  paramIds: new Set(["us.fed.brackets"]),
  sourceIds: new Set(["irs.x"]),
  rootDir: "/nowhere",
  readFile: (rel) => files[rel] ?? null,
};
const good = () => ({
  name: "Federal income tax",
  statement: "Tax each slice of income at its rate.",
  code: [{ file: "src/finance/tax.js", exports: ["fedTax"] }],
  inputs: ["taxable income"],
  parameters: ["us.fed.brackets"],
  basis: "rule",
  rule_source: { id: "irs.x" },
  simplifications: ["No credits."],
  tests: ["src/finance/tax.test.js"],
  referee: { name: "PolicyEngine US", status: "run", vectors: "test/oracles/x/vectors.json", test: "test/oracles/x.test.js", note: "200 households." },
  last_verified: "2026-12-25",
  verified_how: "Compared with the referee.",
  known_issues: [],
});
const errs = (rec) => validateFormula("us.tax", rec, ctx).join("\n");

describe("exportsName", () => {
  const src = files["src/finance/tax.js"];
  it("finds const, function and renamed exports", () => {
    expect(exportsName(src, "fedTax")).toBe(true);
    expect(exportsName(src, "taxableSS")).toBe(true);
    expect(exportsName(src, "shown")).toBe(true);
  });
  it("does not count a private name or a prefix of a longer name", () => {
    expect(exportsName(src, "hidden")).toBe(false);
    expect(exportsName(src, "fed")).toBe(false);
  });
});

describe("validateFormula", () => {
  it("accepts a complete record", () => {
    expect(errs(good())).toBe("");
  });

  it("catches a record that has drifted from the code", () => {
    const r = good();
    r.code = [{ file: "src/finance/tax.js", exports: ["fedTax", "goneFunction"] }, { file: "src/finance/missing.js", exports: ["x"] }];
    expect(errs(r)).toMatch(/does not export "goneFunction"/);
    expect(errs(r)).toMatch(/code file src\/finance\/missing\.js does not exist/);
  });

  it("catches a parameter id that is not in the registry", () => {
    const r = good(); r.parameters = ["us.fed.brackets", "us.fed.nope"];
    expect(errs(r)).toMatch(/parameter "us\.fed\.nope" is not in the registry/);
  });

  it("requires a rule to name its source, and a known one", () => {
    const r = good(); delete r.rule_source;
    expect(errs(r)).toMatch(/requires rule_source/);
    r.rule_source = { id: "nope" };
    expect(errs(r)).toMatch(/has no file under data\/sources/);
    r.rule_source = { url: "http://insecure.example" };
    expect(errs(r)).toMatch(/must be an https URL/);
  });

  it("requires a rationale for a method or an assumption", () => {
    for (const basis of ["method", "assumption"]) {
      const r = { ...good(), basis }; delete r.rule_source;
      expect(errs(r)).toMatch(new RegExp(`basis "${basis}" requires a rationale`));
      r.rationale = "Our own choice.";
      expect(errs(r)).toBe("");
    }
  });

  it("requires at least one stated simplification", () => {
    expect(errs({ ...good(), simplifications: [] })).toMatch(/at least one thing that is not modeled/);
  });

  it("will not call a referee run without stored answers and a test that exist", () => {
    const r = good(); r.referee = { name: "PolicyEngine US", status: "run", vectors: "test/oracles/none.json", note: "x" };
    expect(errs(r)).toMatch(/referee\.vectors file test\/oracles\/none\.json does not exist/);
    expect(errs(r)).toMatch(/needs referee\.test/);
  });

  it("makes every referee status explain itself", () => {
    const r = good(); r.referee = { status: "none-exists" };
    expect(errs(r)).toMatch(/referee\.note is required/);
    r.referee = { status: "not-run", note: "Needs Windows." };
    expect(errs(r)).toMatch(/still needs a name/);
    r.referee = { status: "sort-of", note: "x" };
    expect(errs(r)).toMatch(/referee\.status must be one of/);
  });

  it("ties a verification date to a statement of what was checked", () => {
    expect(errs({ ...good(), verified_how: null })).toMatch(/must say how/);
    expect(errs({ ...good(), last_verified: null })).toMatch(/verified_how without last_verified/);
    expect(errs({ ...good(), last_verified: "last week" })).toMatch(/must be a date or null/);
    expect(errs({ ...good(), last_verified: null, verified_how: null })).toBe("");
  });

  it("requires test files that exist", () => {
    expect(errs({ ...good(), tests: ["src/finance/absent.test.js"] })).toMatch(/test file src\/finance\/absent\.test\.js does not exist/);
  });
});

describe("the committed formula records", () => {
  // Vitest runs from the repository root.
  const root = `${process.cwd()}/`;
  const registry = buildRegistry(`${root}data`);
  const { formulas, errors } = loadFormulas(`${root}data`);

  it("load and validate against the real code and registry", () => {
    expect(errors).toEqual([]);
    expect(validateFormulas(formulas, registry, root)).toEqual([]);
    expect(Object.keys(formulas).length).toBeGreaterThanOrEqual(30);
  });

  it("every exported function in src/finance belongs to a formula record", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const covered = new Set(Object.values(formulas).flatMap((f) => f.code.flatMap((c) => c.exports.map((x) => `${c.file}#${x}`))));
    // Plumbing that carries no formula of its own.
    const plumbing = new Set([
      "src/finance/plan.js#lineItems", "src/finance/plan.js#monthlyTotal", "src/finance/plan.js#tierFor",
      "src/finance/plan.js#buildPlanInputs", "src/finance/plan.js#calculatePlan",
      "src/finance/buckets.js#DEFAULT_WITHDRAWAL_ORDER", "src/finance/guardrails.js#GUARDRAIL_DEFAULTS",
      "src/finance/events.js#oneTimeSpendForYear",
    ]);
    const missing = [];
    for (const dir of ["src/finance", "src/finance/spending"]) {
      for (const name of readdirSync(`${root}${dir}`)) {
        // ruleConstants.js holds named rule figures, not formulas. The formula records already
        // say these figures are "written in the code"; each record should name the constants it
        // uses when they move to the registry (docs/constants-in-code.md, issue #111).
        if (!name.endsWith(".js") || name.endsWith(".test.js") || name === "mcWorker.js" || name === "ruleConstants.js") continue;
        const src = readFileSync(`${root}${dir}/${name}`, "utf8");
        for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)) {
          const key = `${dir}/${name}#${m[1]}`;
          if (!covered.has(key) && !plumbing.has(key)) missing.push(key);
        }
      }
    }
    expect(missing, "add these to a record under data/formulas, or to the plumbing list here").toEqual([]);
  });
});
