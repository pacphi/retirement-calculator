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

describe("Pension step — December 2026 plan-by-plan verification", () => {
  const note = () => screen.getByRole("note", { name: /cost-of-living adjustment/i });

  function setupWithSet(overrides = {}) {
    const s = { ...makeDefaultPlan(), pensionOn: true, ...overrides };
    const setters = {};
    const set = (key) => (setters[key] ??= vi.fn());
    render(<Pension s={s} set={set} afcAuto={false} afcEff={100000} steady={{ pension: 40000, erf: 1, pensionNote: "" }} />);
    return setters;
  }

  it("CalSTRS: counts the 85% protection by default, says it is not guaranteed, and offers a switch", () => {
    setup({ pensionType: "calstrs", pensionAge: 62, ageB: 50, inflation: 0.03 });
    const box = screen.getByRole("checkbox", { name: /Count the extra payments that keep this pension at 85%/ });
    expect(box).toBeChecked();
    expect(note()).toHaveTextContent(/does not guarantee them/);
    // 2% simple for 20 years at 3% inflation: 1.4 / 1.03^20 = 78% without the protection.
    expect(note()).toHaveTextContent(/after 20 years it buys about 85%/);
    expect(note()).toHaveTextContent(/With them off, this pension buys about 78% after 20 years/);
    expect(note()).toHaveTextContent(/Our assumption/);
  });

  it("CalSTRS: with the switch off, the preview shows only the guaranteed 2% increase", () => {
    setup({ pensionType: "calstrs", pensionAge: 62, ageB: 50, inflation: 0.03, calstrsFloorOn: false });
    expect(screen.getByRole("checkbox", { name: /Count the extra payments/ })).not.toBeChecked();
    expect(note()).toHaveTextContent(/after 20 years it buys about 78%/);
    expect(note()).toHaveTextContent(/switched off below/);
  });

  it("CalSTRS: ticking the box writes the plan field", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const setters = setupWithSet({ pensionType: "calstrs", calstrsFloorOn: true });
    await userEvent.setup().click(screen.getByRole("checkbox", { name: /Count the extra payments/ }));
    expect(setters.calstrsFloorOn).toHaveBeenCalledWith(false);
  });

  it("no other plan shows the switch", () => {
    setup({ pensionType: "calpers" });
    expect(screen.queryByRole("checkbox", { name: /Count the extra payments/ })).not.toBeInTheDocument();
  });

  it("Texas TRS: describes TRS's own early-retirement rules, not a flat 5% below 65 or 2% below 50", () => {
    setup({ pensionType: "txtrs" });
    expect(screen.getByText(/5% for each year under 62 if you meet the Rule of 80 or have 30 years/)).toBeInTheDocument();
    expect(screen.getByText(/47% at 55, 67% at 60, 93% at 64/)).toBeInTheDocument();
    expect(screen.queryByText(/2%\/yr below 50/)).not.toBeInTheDocument();
  });

  it("STRS Ohio: prints the service needed for the year this pension starts, and that it changes", () => {
    // Member is 50 and starts the pension at 65, fifteen years out: past June 2037, so 34 years.
    setup({ pensionType: "ohiostrs", ageB: 50, pensionAge: 65 });
    expect(screen.getByText(/34 or more years at any age for a pension starting in 20\d\d/)).toBeInTheDocument();
    expect(screen.getByText(/32 through May 2035, then 33, then 34 from June 2037/)).toBeInTheDocument();
  });

  it("STRS Ohio: a pension that starts soon needs 32 years", () => {
    setup({ pensionType: "ohiostrs", ageB: 60, pensionAge: 60 });
    expect(screen.getByText(/or 32 or more years at any age/)).toBeInTheDocument();
  });

  it("NYSTRS: final average salary is the five highest consecutive years", () => {
    setup({ pensionType: "nystrs" });
    expect(screen.getByText(/Final average salary \(5-yr\)/)).toBeInTheDocument();
    expect(screen.getByText(/does not say how a 30-year member who retires before 58 is cut/)).toBeInTheDocument();
  });

  it("FERS: says the minimum retirement age is lower for older workers and that the 10-year path is not modeled", () => {
    setup({ pensionType: "fers" });
    expect(screen.getByText(/57 is the minimum retirement age for people born in 1970 or later/)).toBeInTheDocument();
    expect(screen.getByText(/5% cut for each year under 62/)).toBeInTheDocument();
  });

  it("generic pension: the yearly increase starts at 0, is labeled as our assumption, and says where to find the real figure", () => {
    setup({ pensionType: "generic", genericPensionMonthly: 2000 });
    const field = screen.getByLabelText(/Yearly increase \(COLA\)/);
    expect(field).toHaveValue(0);
    expect(screen.getByText(/look for 'cost-of-living adjustment' in your plan's summary or benefit statement/)).toBeInTheDocument();
    expect(screen.getAllByText(/Our assumption/).length).toBeGreaterThan(0);
  });
});
