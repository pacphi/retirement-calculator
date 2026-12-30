import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataAsOf, SourcesAndAssumptions, StaleBanner, TrustBadge, WhereFrom, dataAsOfText, fmtDate, planParamIds, currentDateISO } from "./index.jsx";
import { fmtValue } from "./format.js";
import { BASE_YEAR, DATA_RELEASED, DATA_VERSION, paramMeta } from "../../data/registry.js";
import { makeDefaultPlan } from "../../defaultPlan.js";

describe("formatting", () => {
  it("writes dates without a locale or time zone", () => {
    expect(fmtDate("2026-12-25")).toBe("Dec 25, 2026");
    expect(fmtDate("2027-01-01")).toBe("Jan 1, 2027");
    expect(fmtDate(null)).toBe("");
  });
  it("shows single values and leaves tables to their label", () => {
    expect(fmtValue(16100, "USD")).toBe("$16,100");
    expect(fmtValue(0.12, "rate")).toBe("12%");
    expect(fmtValue(0.035, "rate")).toBe("3.5%");
    expect(fmtValue(67, "age")).toBe("67");
    expect(fmtValue([1, 2], "USD pair")).toBeNull();
  });
  it("uses the data release date as today under test", () => {
    expect(currentDateISO()).toBe(DATA_RELEASED);
  });
});

describe("DataAsOf", () => {
  it("names the data version, the rule year and the release date", () => {
    render(<DataAsOf />);
    const line = screen.getByTestId("data-as-of");
    expect(line).toHaveTextContent(`Data version ${DATA_VERSION}`);
    expect(line).toHaveTextContent(`${BASE_YEAR} rules`);
    expect(line).toHaveTextContent(`released ${fmtDate(DATA_RELEASED)}`);
    expect(dataAsOfText()).toBe(line.textContent);
  });
});

describe("TrustBadge", () => {
  it("labels an assumption and an estimate in plain words", () => {
    render(<><TrustBadge id="model.returns.volatility" /><TrustBadge id="place.portugal.profile" /></>);
    expect(screen.getByText("Our assumption")).toBeInTheDocument();
    expect(screen.getByText("Estimate")).toBeInTheDocument();
  });
  it("shows nothing for a number set by law or an unknown id", () => {
    const { container } = render(<><TrustBadge id="us.fed.std_deduction.single" /><TrustBadge id="no.such.id" /></>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("WhereFrom", () => {
  it("opens a panel with trust level, publisher link and dates", async () => {
    const user = userEvent.setup();
    render(<WhereFrom ids="us.fed.std_deduction.single" />);
    const button = screen.getByRole("button", { name: "Where this number comes from" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region")).not.toBeInTheDocument();

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("region", { name: "Where this number comes from" });
    const meta = paramMeta("us.fed.std_deduction.single");
    expect(within(panel).getByText(/Standard deduction \(single\): \$16,600/)).toBeInTheDocument(); // the base year's (2027)
    expect(within(panel).getByText("Set by law.")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /IRS/ })).toHaveAttribute("href", meta.source.url);
    expect(within(panel).getByText(fmtDate(meta.lastVerified))).toBeInTheDocument();
    expect(within(panel).getByText(fmtDate(meta.reviewBy))).toBeInTheDocument();

    await user.click(button);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("says so when a number has not been checked, and gives the reason for an assumption", async () => {
    const user = userEvent.setup();
    render(<WhereFrom ids={["model.returns.volatility"]} label="About this setting" />);
    await user.click(screen.getByRole("button", { name: "About this setting" }));
    const panel = screen.getByRole("region", { name: "About this setting" });
    expect(within(panel).getByText("Our assumption.")).toBeInTheDocument();
    expect(within(panel).getByText("No outside source.")).toBeInTheDocument();
    expect(within(panel).getByText("Not yet checked against the source")).toBeInTheDocument();
    expect(within(panel).getByText(paramMeta("model.returns.volatility").rationale)).toBeInTheDocument();
  });

  it("renders nothing when no id is known", () => {
    const { container } = render(<WhereFrom ids={["no.such.id", null]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("StaleBanner", () => {
  it("is silent when nothing is past its review date", () => {
    const { container } = render(<StaleBanner today="1999-01-01" />);
    expect(container).toBeEmptyDOMElement();
  });
  it("says how many numbers are due and offers the sources", async () => {
    const user = userEvent.setup();
    const onShowSources = vi.fn();
    render(<StaleBanner today="9999-01-01" onShowSources={onShowSources} />);
    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent(/\d+ numbers are due for a check\./);
    expect(banner).toHaveTextContent("Your results still use the last checked values.");
    await user.click(screen.getByRole("button", { name: "See where the numbers come from" }));
    expect(onShowSources).toHaveBeenCalledTimes(1);
  });
});

describe("planParamIds", () => {
  it("always includes federal tax and Social Security, and only the features in use", () => {
    const base = planParamIds(makeDefaultPlan());
    expect(base).toContain("us.fed.income_tax.brackets.married");
    expect(base).toContain("us.ss.pia.bend_points");
    expect(base).toContain("place.austria.profile");
    expect(base).toContain("place.austria.residence_tax");
    expect(base).toContain("us.state.wa.tax_profile");
    expect(base).toContain("model.inheritance.foreign");
    expect(base).not.toContain("model.inheritance.us"); // the Texas home is switched off by default
    expect(base.some((id) => id.startsWith("pension."))).toBe(false);
    expect(base).not.toContain("model.guardrails");
    expect(new Set(base).size).toBe(base.length);
  });
  it("adds the pension system, guardrails and easing-spending settings when they are switched on", () => {
    const ids = planParamIds({ ...makeDefaultPlan(), pensionOn: true, pensionType: "nystrs", spendingStrategy: "guardrails", spendingShape: { mode: "smile" } });
    expect(ids).toContain("pension.nystrs.tier6_factor");
    expect(ids.some((id) => id.startsWith("pension.wa-drs."))).toBe(false);
    expect(ids).toContain("model.guardrails");
    expect(ids).toContain("model.spending.smile");
  });
  it("copes with an empty plan", () => {
    expect(planParamIds({})).toContain("us.fed.std_deduction.single");
  });
});

describe("SourcesAndAssumptions", () => {
  it("lists the plan's sources with links, and its assumptions with reasons", () => {
    render(<SourcesAndAssumptions s={makeDefaultPlan()} today="1999-01-01" />);
    const sources = screen.getByRole("list", { name: "Sources used by this plan" });
    expect(within(sources).getByRole("link", { name: /IRS: Tax inflation adjustments/ })).toHaveAttribute("href", expect.stringMatching(/^https:\/\/www\.irs\.gov\//));
    expect(within(sources).getAllByText(/checked Dec 25, 2026/).length).toBeGreaterThan(0);
    expect(within(sources).getAllByText(/link on file, not re-checked yet/).length).toBeGreaterThan(0);

    const soft = screen.getByRole("list", { name: "Assumptions and estimates used by this plan" });
    // The default plan uses the Balanced preset, so it lists that preset's own swing, plus the
    // labeled defaults it falls back on (costs, health-cost growth, basis share, pre-tax split).
    expect(within(soft).getByText(paramMeta("model.returns.volatility.balanced").label)).toBeInTheDocument();
    expect(within(soft).getByText(paramMeta("model.returns.volatility.balanced").rationale)).toBeInTheDocument();
    for (const id of ["model.fees.yearly_default", "model.health.extra_cost_growth", "model.tax.taxable_basis_share", "model.rmd.pretax_split", "model.withdrawal.base_rate_30y"]) {
      expect(within(soft).getByText(paramMeta(id).label), id).toBeInTheDocument();
    }
    expect(within(soft).getAllByText("Our assumption").length).toBeGreaterThan(0);
    expect(within(soft).getAllByText("Estimate").length).toBeGreaterThan(0);
    // The default plan has no pension switched on, so no pension source is listed.
    expect(within(sources).queryByText(/Washington DRS/)).not.toBeInTheDocument();
    expect(screen.getByTestId("data-as-of")).toBeInTheDocument();
    expect(screen.queryByText(/past (its|their) review date/)).not.toBeInTheDocument();
  });
  it("says when legal or official numbers in the plan are past review", () => {
    render(<SourcesAndAssumptions s={makeDefaultPlan()} today="9999-01-01" />);
    expect(screen.getByText(/of the legal or official numbers in this plan are past their review date\./)).toBeInTheDocument();
  });
});

describe("placeholder figures inside an estimate", () => {
  it("knows which places have a stand-in long-term-care cost", async () => {
    const { ltcIsPlaceholder } = await import("./index.jsx");
    expect(ltcIsPlaceholder("Mexico")).toBe(true);
    expect(ltcIsPlaceholder("US -- national average")).toBe(false);
    expect(ltcIsPlaceholder("Nowhere")).toBe(false);
  });
  it("can label one figure as a placeholder", () => {
    render(<TrustBadge id="place.mexico.profile" as="placeholder" />);
    expect(screen.getByText("Placeholder")).toBeInTheDocument();
  });
});
