import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Timing } from "./Timing.jsx";
import { makeDefaultPlan } from "../../defaultPlan.js";

function setup(overrides = {}) {
  const s = { ...makeDefaultPlan(), ...overrides };
  const setters = {};
  const set = vi.fn((key) => (setters[key] ??= vi.fn()));
  render(<Timing s={s} set={set} sFull={{ ssA: 30000, ssB: 20000 }} />);
  return { s, set, setters };
}

describe("Timing step — Social Security funding scenario (audit claim 3)", () => {
  it("offers the 2026 Trustees figures from the registry, including the retirement fund alone", () => {
    setup();
    expect(screen.getByRole("button", { name: "Trustees · 83%" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retirement fund alone · 78%" })).toBeInTheDocument();
    expect(screen.getByText(/The 2026 Trustees report projects/)).toBeInTheDocument();
    expect(screen.queryByText(/2025 Trustees/)).not.toBeInTheDocument();
    expect(screen.queryByText(/77–81%/)).not.toBeInTheDocument();
  });

  it("explains the retirement-fund-alone case when it is chosen", () => {
    setup({ ssMode: "oasi" });
    expect(screen.getByText(/Benefits are cut to 78% from 2033/)).toBeInTheDocument();
  });
});

describe("Timing step — jobs outside Social Security (audit issue 9)", () => {
  it("saves the answer under the person's own key", async () => {
    const { setters } = setup({ ssModeA: "statement", ssModeB: "estimate" });
    const group = screen.getByRole("group", { name: "Does your spouse's job pay into Social Security?" });
    await userEvent.click(within(group).getByRole("button", { name: "No" }));
    expect(setters.ssCoveredB).toHaveBeenCalledWith(false);
  });

  it("does not ask when both people use an SSA statement", () => {
    setup({ ssModeA: "statement", ssModeB: "statement" });
    expect(screen.queryByText(/pay into Social Security\?/)).not.toBeInTheDocument();
  });

  it("asks each person on the income estimate, starting from 'yes' for an ordinary job", () => {
    setup({ ssModeA: "estimate", ssModeB: "estimate" });
    expect(screen.getByText("Does your job pay into Social Security?")).toBeInTheDocument();
    expect(screen.getByText("Does your spouse's job pay into Social Security?")).toBeInTheDocument();
    expect(screen.queryByText(/counts \$0 from it/)).not.toBeInTheDocument();
  });

  it("starts from 'no' for a CalSTRS pension and says the estimate counts $0", () => {
    setup({ ssModeA: "statement", ssModeB: "estimate", pensionOn: true, pensionType: "calstrs" });
    expect(screen.getByText("Does your spouse's job pay into Social Security?")).toBeInTheDocument();
    const note = screen.getByRole("note", { name: "Social Security coverage" });
    expect(note).toHaveTextContent(/does not pay into Social Security, so the income estimate counts \$0/);
    expect(note).toHaveTextContent(/SSA statement/);
  });

  it("the user's own answer wins over the plan's starting answer", () => {
    setup({ ssModeA: "statement", ssModeB: "estimate", pensionOn: true, pensionType: "calstrs", ssCoveredB: true });
    expect(screen.queryByText(/counts \$0 from it/)).not.toBeInTheDocument();
  });
});
