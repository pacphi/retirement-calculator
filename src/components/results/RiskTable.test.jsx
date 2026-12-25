import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { RiskTable } from "./RiskTable.jsx";
import { calculatePlan } from "../../calculatorCore.js";
import { makeDefaultPlan } from "../../defaultPlan.js";
import { SS_OASI_PAYABLE_SHARE, SS_OASI_SHORTFALL_YEAR, SS_PAYABLE_SHARE } from "../../retirementData.js";

// The table lists Social Security cases and marks the one the plan is built on. Whatever
// case the user picks, exactly one row must be marked.
const show = (overrides) => {
  const s = { ...makeDefaultPlan(), ...overrides };
  const c = calculatePlan(s);
  render(
    <RiskTable
      sFull={c.sFull} sTrust={c.sTrust} sNone={c.sNone} sChosen={c.steady}
      simFull={c.simFull} simTrust={c.simTrust} simNone={c.simNone} simChosen={c.simChosen}
      s={s} effHaircut={c.effHaircut} effCutYear={c.effCutYear} horizon={95}
    />,
  );
  const rows = screen.getAllByRole("row").slice(1); // drop the header row
  return { rows, marked: rows.filter((r) => r.getAttribute("aria-current") === "true"), c };
};
const pct = (x) => Math.round(x * 100);

describe("RiskTable: the plan's own Social Security case is always in the table and marked", () => {
  it("Trustees' case: three rows, the Trustees row marked", () => {
    const { rows, marked } = show({ ssMode: "trustees" });
    expect(rows).toHaveLength(3);
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent(`Trustees' ${pct(SS_PAYABLE_SHARE)}%`);
    expect(screen.getByText(/Here are three cases against your plan/)).toBeInTheDocument();
  });

  it("Congress acts: three rows, the 100% row marked", () => {
    const { rows, marked } = show({ ssMode: "full" });
    expect(rows).toHaveLength(3);
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent("Congress acts");
  });

  it("retirement fund alone: a fourth row is added for it and marked", () => {
    const { rows, marked, c } = show({ ssMode: "oasi" });
    expect(rows).toHaveLength(4);
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent(`Retirement fund alone — ${pct(SS_OASI_PAYABLE_SHARE)}% from ${SS_OASI_SHORTFALL_YEAR}`);
    // The row shows the plan's own result, the same figure as the headline.
    expect(within(marked[0]).getByText(`$${Math.round(c.steady.net).toLocaleString("en-US")}`)).toBeInTheDocument();
    expect(screen.getByText(/Here are four cases against your plan/)).toBeInTheDocument();
  });

  it("the user's own figures: a fourth row, placed by how much is paid", () => {
    const { rows, marked } = show({ ssMode: "custom", ssHaircut: 50, ssCutYear: 2040 });
    expect(rows).toHaveLength(4);
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent("Your own case — 50% from 2040");
    // 100%, then the Trustees' case, then 50%, then 0%.
    expect(rows.map((r) => r.getAttribute("aria-current") === "true")).toEqual([false, false, true, false]);
  });

  it("the user's own figures at 0%: the stress-test row is the plan's case, so no fourth row", () => {
    const { rows, marked } = show({ ssMode: "custom", ssHaircut: 0 });
    expect(rows).toHaveLength(3);
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent("SS eliminated");
  });

  it("without the plan's own result passed in, it still renders the three fixed rows", () => {
    const s = { ...makeDefaultPlan(), ssMode: "oasi" };
    const c = calculatePlan(s);
    render(<RiskTable sFull={c.sFull} sTrust={c.sTrust} sNone={c.sNone} simFull={c.simFull} simTrust={c.simTrust} simNone={c.simNone} s={s} effHaircut={c.effHaircut} horizon={95} />);
    expect(screen.getAllByRole("row")).toHaveLength(4);
  });
});
