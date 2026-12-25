import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { buildReportSections } from "./reportRegistry.jsx";
import { makeDefaultPlan } from "../defaultPlan.js";

function renderReference(overrides = {}) {
  const s = { ...makeDefaultPlan(), ...overrides };
  const sections = buildReportSections({ s });
  const reference = sections.find((sec) => sec.id === "reference");
  render(reference.render());
}

describe("ReferenceSection sources (read from the parameter registry)", () => {
  const sources = () => screen.getByRole("list", { name: "Sources used by this plan" });

  it("lists the federal tax and Social Security sources with links", () => {
    renderReference();
    expect(within(sources()).getByRole("link", { name: /IRS: Tax inflation adjustments/ })).toHaveAttribute("href", expect.stringContaining("irs.gov"));
    expect(within(sources()).getByRole("link", { name: /SSA: Benefit formula bend points/ })).toHaveAttribute("href", expect.stringContaining("ssa.gov"));
  });

  it("lists no pension source when no pension is switched on (nothing the plan does not use)", () => {
    renderReference({ pensionOn: false });
    expect(within(sources()).queryByRole("link", { name: /Washington DRS/ })).not.toBeInTheDocument();
    expect(within(sources()).queryByRole("link", { name: /OPM/ })).not.toBeInTheDocument();
  });

  it("shows the Washington DRS source when that pension is selected", () => {
    renderReference({ pensionOn: true, pensionType: "drs" });
    // A plan can cite more than one page per system (the formula and the COLA rule).
    const drs = within(sources()).getAllByRole("link", { name: /Washington DRS/ });
    expect(drs.length).toBeGreaterThan(0);
    for (const link of drs) expect(link).toHaveAttribute("href", expect.stringContaining("drs.wa.gov"));
  });

  it("shows the plan's own pension source for another system, and not Washington's", () => {
    renderReference({ pensionOn: true, pensionType: "fers" });
    const opm = within(sources()).getAllByRole("link", { name: /OPM/ });
    expect(opm.length).toBeGreaterThan(0);
    for (const link of opm) expect(link).toHaveAttribute("href", expect.stringContaining("opm.gov"));
    expect(within(sources()).queryByRole("link", { name: /Washington DRS/ })).not.toBeInTheDocument();
  });

  it("lists the assumptions in play and stamps the data version", () => {
    renderReference();
    expect(screen.getByRole("list", { name: "Assumptions and estimates used by this plan" })).toBeInTheDocument();
    expect(screen.getByTestId("data-as-of")).toHaveTextContent(/Data version \d{4}\.\d+/);
  });
});

describe("ReferenceSection planner's notes (written from the user's answers)", () => {
  const notes = () => screen.getByRole("list", { name: "Planner's notes" });

  it("talks about a foreign home only when the plan includes one", () => {
    renderReference(); // default: the Klagenfurt home is on, the Texas home is off
    expect(within(notes()).getByText(/Klagenfurt home: check the local taxes/)).toBeInTheDocument();
    expect(within(notes()).queryByText(/Texas home/)).not.toBeInTheDocument();
    expect(within(notes()).getByText("File the paperwork.")).toBeInTheDocument();
  });

  it("says nothing about homes or cross-border tax for a renter staying in the US", () => {
    renderReference({ properties: [], retireLoc: "US -- national average" });
    expect(within(notes()).queryByText(/check the local taxes/)).not.toBeInTheDocument();
    expect(within(notes()).queryByText("File the paperwork.")).not.toBeInTheDocument();
    expect(within(notes()).queryByText(/two tax systems apply/)).not.toBeInTheDocument();
  });

  it("explains the US home choices when a US home is included", () => {
    renderReference({ properties: [{ id: "p1", label: "Mom's house", place: "US -- Texas / Florida", value: 300000, year: 2035, strategy: "sell", on: true }] });
    expect(within(notes()).getByText(/Mom's house: compare selling, renting and living in it/)).toBeInTheDocument();
    expect(within(notes()).getByText(/These three figures are our assumptions, not quotes\./)).toBeInTheDocument();
  });

  it("drops the Social Security note when the plan assumes full benefits", () => {
    renderReference({ ssMode: "full" });
    expect(within(notes()).queryByText(/A Social Security cut is a risk you can size/)).not.toBeInTheDocument();
  });

  it("explains the marketplace income limit for a US retirement before 65, without promising subsidies", () => {
    renderReference({ retireLoc: "US -- national average" });
    expect(within(notes()).getByText(/Help with marketplace premiums stops once income passes 4 times the poverty line/)).toBeInTheDocument();
    expect(screen.queryByText(/can unlock ACA subsidies/)).not.toBeInTheDocument();
  });
});

describe("ReferenceSection long-term care wording (HHS figures from the registry)", () => {
  it("gives the published figures with a source link when care is not modeled", () => {
    renderReference();
    expect(screen.getAllByText(/About 56 in 100 people turning 65 will need serious help/).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Source: HHS ASPE" })).toHaveAttribute("href", expect.stringContaining("aspe.hhs.gov"));
    expect(screen.queryByText(/70% of retirees/)).not.toBeInTheDocument();
  });

  it("says plainly how the regular investment account is taxed and what is left out", () => {
    renderReference();
    expect(screen.getByText(/the growth part is taxed as a long-term capital gain at the federal 0%, 15% and 20% rates\. Not counted: yearly tax on its dividends and interest/)).toBeInTheDocument();
  });
});
