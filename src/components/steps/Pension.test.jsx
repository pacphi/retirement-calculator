import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Pension } from "./Pension.jsx";
import { makeDefaultPlan } from "../../defaultPlan.js";

function setup(overrides = {}, afcAuto = false) {
  const s = { ...makeDefaultPlan(), pensionOn: true, ...overrides };
  const set = vi.fn((_key) => vi.fn());
  const steady = { pension: 24000, erf: 1, pensionNote: "" };
  render(<Pension s={s} set={set} afcAuto={afcAuto} afcEff={100000} steady={steady} />);
}

describe("Pension step — shared CompensationField/PensionResultBox regression guard", () => {
  // Regression guard: before the optimization-pass refactor, the "reset to assumed" link only
  // existed in the drs/fers blocks -- every other pensionType's compensation field was missing
  // it entirely. All 8 non-generic types now share one CompensationField component.
  it.each(["drs", "fers", "calstrs", "calpers", "txtrs", "nystrs", "ohiostrs", "military"])(
    "shows the compensation field with a value for pensionType=%s",
    (pensionType) => {
      setup({ pensionType, afc: null }); // afc:null -> afcAuto would be true upstream, but afcAuto is passed explicitly
      // Every non-generic type renders exactly one $/yr NumberInput for compensation.
      expect(screen.getByDisplayValue("100000")).toBeInTheDocument();
    }
  );

  it("shows the reset-to-assumed link when afcAuto is false for a non-drs/fers type (e.g. CalSTRS)", () => {
    setup({ pensionType: "calstrs" });
    expect(screen.getByText(/Reset to assumed \(spouse's income\)/)).toBeInTheDocument();
  });

  it("shows the auto-filled assumption note when afcAuto is true for a non-drs/fers type (e.g. military)", () => {
    setup({ pensionType: "military" }, true);
    expect(screen.getByText(/Assumed from the spouse's income/)).toBeInTheDocument();
  });

  it("renders the generic pension panel without a CompensationField (different field shape)", () => {
    setup({ pensionType: "generic", genericPensionMonthly: 3000 });
    expect(screen.getByLabelText(/Monthly pension benefit/)).toBeInTheDocument();
    expect(screen.queryByText(/Reset to assumed \(spouse's income\)/)).not.toBeInTheDocument();
  });
});

describe("Pension step — what the pension buys after it starts (audit issue 3 / claim 5)", () => {
  const note = () => screen.getByRole("note", { name: /cost-of-living adjustment/i });

  it("says a Texas TRS pension never rises and shows what it buys after 20 years", () => {
    setup({ pensionType: "txtrs", pensionAge: 62, ageB: 50, inflation: 0.025 });
    expect(note()).toHaveTextContent(/No automatic increase/);
    expect(note()).toHaveTextContent(/after 20 years it buys about 61%/);
    expect(note()).toHaveTextContent(/The plan uses the shrinking amount/);
  });

  it("says a military pension keeps pace with prices", () => {
    setup({ pensionType: "military", pensionAge: 45, ageB: 40, inflation: 0.025 });
    expect(note()).toHaveTextContent(/Rises with prices every year/);
    expect(note()).toHaveTextContent(/still buys as much after 20 years/);
  });

  it("uses the yearly increase typed into the generic pension box", () => {
    setup({ pensionType: "generic", genericPensionMonthly: 2000, genericCola: 0, pensionAge: 62, ageB: 50, inflation: 0.025 });
    expect(screen.getByLabelText(/Yearly increase \(COLA\)/)).toBeInTheDocument();
    expect(note()).toHaveTextContent(/buys about 61%/);
  });

  it("describes NYSTRS early retirement by the 6.5% rule, not the old anchors", () => {
    setup({ pensionType: "nystrs" });
    expect(screen.getByText(/6\.5% for each year early/)).toBeInTheDocument();
    expect(screen.queryByText(/73%/)).not.toBeInTheDocument();
  });
});
