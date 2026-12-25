import { describe, expect, it } from "vitest";
import { modelCreditLine, retireStateLines, untaxedAt65plus, workStateNote } from "./stateTaxText.js";
import { STATE_TAX_MODEL, US_STATE_TAX } from "../retirementData.js";

const withTax = Object.values(US_STATE_TAX).find((p) => p.basis === "model" && p.hasIncomeTax);
const noTax = Object.values(US_STATE_TAX).find((p) => p.basis === "model" && !p.hasIncomeTax);
const curated = Object.values(US_STATE_TAX).find((p) => p.basis === "curated");
const usd = (x) => `$${Math.round(Math.max(0, x)).toLocaleString("en-US")}`;

describe("state tax wording", () => {
  it("quotes the model's example households for a state filled from the model", () => {
    const lines = retireStateLines(withTax);
    expect(lines[0]).toContain(withTax.name);
    expect(lines.join(" ")).toContain(STATE_TAX_MODEL.referenceHouseholds.retiredCouple);
    expect(lines.join(" ")).toContain(usd(withTax.examples.retiredCouple));
    expect(lines.join(" ")).toContain(usd(withTax.examples.retiredSingle));
    expect(lines[lines.length - 1]).toMatch(/read from the same table/);
    expect(modelCreditLine(withTax)).toContain(withTax.model.version);
    expect(modelCreditLine(withTax)).toMatch(/An estimate, not the state's own worksheet/);
  });

  it("says what Social Security adds, as an amount, never as a yes-or-no label", () => {
    for (const p of Object.values(US_STATE_TAX).filter((x) => x.basis === "model" && x.hasIncomeTax)) {
      const text = retireStateLines(p).join(" ");
      if (p.socialSecurityAdds.retiredCouple > 0) expect(text, p.name).toContain(`adds about ${usd(p.socialSecurityAdds.retiredCouple)}`);
      else expect(text, p.name).toContain("adds nothing");
      expect(text, p.name).not.toMatch(/SS exempt|taxes Social Security|does not tax Social Security/i);
    }
  });

  it("lists income the model never taxes at 65 or older only when the table is zero throughout", () => {
    for (const p of Object.values(US_STATE_TAX).filter((x) => x.basis === "model" && x.hasIncomeTax)) {
      const free = untaxedAt65plus(p);
      expect(free.length, p.name).toBe(Object.values(p.taxes65plus).filter((t) => !t).length);
    }
    expect(untaxedAt65plus(noTax)).toEqual([]); // said in one sentence instead
    expect(untaxedAt65plus(curated)).toEqual([]);
  });

  it("is short and plain for a state with no income tax", () => {
    expect(retireStateLines(noTax)).toEqual([`${noTax.name}: no state income tax. Social Security, pensions and withdrawals are free of state income tax.`]);
    expect(workStateNote(noTax)).toBe(`${noTax.name}: no state income tax on wages.`);
    expect(modelCreditLine(curated)).toBeNull();
  });

  it("names a hand-set rate as hand-set", () => {
    expect(curated).toBeTruthy();
    expect(retireStateLines({ ...curated, retireRate: 0.03, taxesSS: false, pensionExclusion: 0, taxesTradWithdrawal: true }).join(" ")).toMatch(/hand-set flat rate, not from the tax model/);
    expect(workStateNote(withTax)).toContain(usd(withTax.examples.worker));
    expect(workStateNote(null)).toBeNull();
    expect(retireStateLines(null)).toEqual([]);
  });
});
