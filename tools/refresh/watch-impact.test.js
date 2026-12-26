// @vitest-environment node
// Tests for the page watch and the impact report. The pages and the "changed" data file are
// SYNTHETIC; the households run on the real engine.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { impactTable, runOn } from "./impact.mjs";
import { hashOf, watch } from "./watch.mjs";

const repo = resolve(import.meta.dirname, "..", "..");

describe("page watch", () => {
  let root;
  const page = (text) => async () => ({ ok: true, text: async () => `<html><body><p>${text}</p></body></html>` });
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "watch-test-"));
    cpSync(join(repo, "data", "sources"), join(root, "data", "sources"), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const run = (fetchImpl, today = "2027-02-01") => watch({ root, today, only: "irs.rmd", fetchImpl });

  it("records a page the first time, then reports unchanged, then changed", async () => {
    expect((await run(page("Synthetic page, version one"))).rows[0].state).toBe("first-seen");
    expect((await run(page("Synthetic  page, version one"), "2027-02-08")).rows[0].state).toBe("unchanged"); // spacing only
    const third = await run(page("Synthetic page, version two"), "2027-02-15");
    expect(third.rows[0]).toMatchObject({ state: "changed", detail: "last seen unchanged on 2027-02-08" });
    expect(third.report).toContain("re-read these and compare with the registry");
    expect(third.report).toContain("Use the prompt in `data/sources/irs.rmd.yaml`");
    expect(JSON.parse(readFileSync(join(root, "data", ".watch", "irs.rmd.json"), "utf8"))).toMatchObject({ checked: "2027-02-15", changed: "2027-02-15" });
  });
  it("a page that cannot be reached or read is never called changed, and the old record is kept", async () => {
    await run(page("Synthetic page"));
    const before = readFileSync(join(root, "data", ".watch", "irs.rmd.json"), "utf8");
    const refused = await run(async () => ({ ok: false, status: 403 }), "2027-02-08");
    expect(refused.rows[0]).toMatchObject({ state: "could-not-read", detail: "the site refused a program (HTTP 403)" });
    const down = await run(async () => ({ ok: false, status: 503 }), "2027-02-08");
    expect(down.rows[0]).toMatchObject({ state: "unreachable", detail: "HTTP 503" });
    expect(readFileSync(join(root, "data", ".watch", "irs.rmd.json"), "utf8")).toBe(before);
  });
  it("only watches pages and files, never APIs, and never touches data/params", async () => {
    const all = await watch({ root, today: "2027-02-01", fetchImpl: page("Synthetic") });
    expect(all.rows.length).toBeGreaterThan(5);
    expect(all.rows.some((r) => r.id === "treasury.fiscal-data-fx")).toBe(false);
    expect(existsSync(join(root, "data", "params"))).toBe(false);
    expect(hashOf("<p>a  b</p>")).toBe(hashOf("<div>a b</div>"));
  });
});

describe("impact report", () => {
  const h = (over = {}) => ({ id: "x", label: "Synthetic household", runsOutAtAge: null, lastYearModeled: 2060, endingBalance: 100000, firstYearTax: 5000, steadyIncome: 40000, lifetimeTax: 1, ...over });
  it("prints before and after for each household and counts what moved", () => {
    const t = impactTable({ dataVersion: "2026.1", households: [h(), h({ id: "y", label: "Second | household" })] },
      { dataVersion: "2026.2", households: [h({ endingBalance: 90000, runsOutAtAge: 91 }), h({ id: "y", label: "Second | household" })] });
    expect(t).toContain("Data version 2026.1 → 2026.2");
    expect(t).toContain("| Synthetic household | through 2060 (end of plan) → until age 91 | $100,000 → $90,000 | −$10,000 (-10.0%) | $5,000 → $5,000 | $40,000 → $40,000 |");
    expect(t).toContain("no change");
    expect(t).toContain("1 of 2 sample households moved.");
    expect(t).toContain("This table is a report, not a test.");
  });
  it("says so when nothing moved, and shows a household that could not run", () => {
    expect(impactTable({ dataVersion: "1", households: [h()] }, { dataVersion: "1", households: [h()] })).toContain("No sample household moved.");
    expect(impactTable({ dataVersion: "1", households: [h()] }, { dataVersion: "1", households: [{ id: "x", label: "Synthetic household", error: "boom" }] })).toContain("could not run: boom");
  });

  it("runs the real engine on two data files and shows the difference", () => {
    const built = join(repo, "src", "data", "params.generated.json");
    const dir = mkdtempSync(join(tmpdir(), "impact-test-"));
    try {
      // SYNTHETIC change, for the test only: a much larger standard deduction for couples.
      const data = JSON.parse(readFileSync(built, "utf8"));
      data.dataVersion = "synthetic";
      data.params["us.fed.std_deduction.married"].values = [["2026-01-01", 60000]];
      const changed = join(dir, "changed.json");
      writeFileSync(changed, JSON.stringify(data));
      const before = runOn(built);
      const after = runOn(changed);
      expect(after.dataVersion).toBe("synthetic");
      expect(before.households.length).toBeGreaterThanOrEqual(5);
      for (const x of before.households) expect(x.error, x.id).toBeUndefined();
      const b = before.households.find((x) => x.id === "default-plan");
      const a = after.households.find((x) => x.id === "default-plan");
      expect(a.firstYearTax).toBeLessThan(b.firstYearTax); // a bigger deduction means less tax
      // a single filer is not touched by the couples' deduction
      expect(after.households.find((x) => x.id === "single-renter")).toEqual(before.households.find((x) => x.id === "single-renter"));
      expect(impactTable(before, after)).toMatch(/\d of \d sample households moved\./);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
