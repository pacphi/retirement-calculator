import { describe, expect, it } from "vitest";
import { residenceTaxForYear } from "./residenceTax.js";
import { US_STATE_TAX, INTL_TAX } from "../retirementData.js";

describe("residenceTaxForYear (flat fallback — Task 2)", () => {
  it("with no profile applies the flat rate to taxable income (identity with today)", () => {
    expect(residenceTaxForYear(null, { taxableIncome: 100000, flatRate: 0.05 })).toBeCloseTo(5000, 6);
  });
  it("zero rate ⇒ zero", () => {
    expect(residenceTaxForYear(null, { taxableIncome: 100000, flatRate: 0 })).toBe(0);
  });
});

// A hand-set flat-rate profile, as used for foreign countries and for the few US states that
// are not filled from the tax model. These are made-up rates for the arithmetic, not any
// state's figures. (States filled from the model are tested in stateTaxTable.test.js.)
const FLAT = { name: "Flatland", basis: "curated", wageRate: 0.08, taxesSS: false, pensionExclusion: 0, taxesTradWithdrawal: true, retireRate: 0.08 };

describe("residenceTaxForYear (hand-set flat-rate profile)", () => {
  it("a profile goes to the income-type-aware branch, not the flat fallback", () => {
    // The flat fallback would apply 0.08 × taxableIncome (16,000). The profile branch applies
    // 0.08 × (pension + pre-tax withdrawal) = 4,000.
    const result = residenceTaxForYear(
      FLAT,
      { isRetirement: true, ss: 40000, pension: 30000, deferredWithdrawal: 20000, taxableIncome: 200000 },
    );
    expect(result).toBeCloseTo(4000, 6);
  });

  it("leaves Social Security out when the profile says it is not taxed", () => {
    const t = residenceTaxForYear(FLAT, {
      isRetirement: true, ss: 40000, pension: 30000, deferredWithdrawal: 20000, ssTaxablePortion: 34000,
    });
    expect(t).toBeCloseTo(0.08 * (30000 + 20000), 6);
  });

  it("IL (still a hand-set profile) exempts all retirement income", () => {
    expect(US_STATE_TAX.IL.basis).toBe("curated");
    expect(
      residenceTaxForYear(US_STATE_TAX.IL, {
        isRetirement: true,
        ss: 40000,
        pension: 30000,
        deferredWithdrawal: 20000,
      }),
    ).toBe(0);
  });

  it("taxes wages by the wage rate in working years", () => {
    expect(residenceTaxForYear(FLAT, { isRetirement: false, wages: 100000 })).toBeCloseTo(8000, 6);
  });
});

describe("residenceTaxForYear (international typed cases — Task 6)", () => {
  it("a foreign profile exempts the govt (DRS) pension under the treaty but residence-taxes IRA draws", () => {
    // Wave 3 T7: Austria net-of-treaty 0→0.05 (verify). retireRate is now 0.05, not 0.
    // pensionExclusion "full" → pension excluded from base; taxesSS:false → SS excluded.
    // Only deferredWithdrawal is in the residence base: 0.05 × 20000 = 1000.
    const t = residenceTaxForYear(INTL_TAX["Austria"], {
      isRetirement: true,
      ss: 40000,
      pension: 30000,
      deferredWithdrawal: 20000,
    });
    expect(t).toBeCloseTo(0.05 * 20000, 6); // 0→0.05 re-baseline: was 0, now 1000

    // and the govt pension is excluded from the base regardless of rate:
    const t2 = residenceTaxForYear(
      { ...INTL_TAX["Austria"], retireRate: 0.1 },
      { isRetirement: true, ss: 40000, pension: 30000, deferredWithdrawal: 20000 },
    );
    // only the IRA draw is in the residence base; pension fully excluded, SS not taxed (taxesSS:false)
    expect(t2).toBeCloseTo(0.1 * 20000, 6);
  });
});
