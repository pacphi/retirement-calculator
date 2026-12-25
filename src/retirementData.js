// Sourced numbers live in the parameter registry (data/params/**/*.yaml, compiled by
// `pnpm data:build`). This module keeps the names the rest of the app imports and reads
// each value from the registry, so a data refresh never edits code.
import { BASE_YEAR, hasParam, listParamIds, param, paramEntry } from "./data/registry.js";

// The tax year the model treats as "today". Set by data/meta.yaml (base_year).
export const TAX_YEAR = BASE_YEAR;

// The pensionType fallback shared by every call site that reads i.pensionType/s.pensionType --
// keeps the "absent pensionType behaves like legacy WA DRS" default in exactly one place.
export const DEFAULT_PENSION_TYPE = "drs";

// Every pensionType except "generic" is a government-service (public-employee or military)
// pension -- WA DRS, FERS, the state teacher systems, and military all qualify for the
// treaty's government-service source rule; only "generic" is an unknown/private employer
// pension the app can't characterize this way. Shared by DualTaxExposure.jsx's govtPension
// card gate.
export const isGovernmentServicePensionType = (pensionType) => pensionType !== "generic";

// Travel by calendar year: full ("go-go") amount from startYear, a reduced
// ("slow-go") share from slowYear, ending after endYear.
export const DEFAULT_TRAVEL = { on: true, amount: 15000, startYear: TAX_YEAR + 8, slowYear: TAX_YEAR + 24, endYear: TAX_YEAR + 28, taper: true, slowPct: 50 };

// Life expectancy: expected age at death per spouse, and the DRS survivor-annuity
// percentage the pension continues at once the pension-holder (spouse B) dies.
export const DEFAULT_LIFE = { on: true, deathAgeA: 95, deathAgeB: 92, pensionPct: 0 };

// One-time events have no `everyYears`; recurring ones repeat on that cadence from `year`
// through `untilYear` (or the horizon if unset). All default off; amounts in today's dollars.
export const DEFAULT_LIFE_EVENTS = [
  { id: "wed1",  label: "Child 1 wedding",     on: false, year: 2032, amount: 15000, type: "gift" },
  { id: "wed2",  label: "Child 2 wedding",     on: false, year: 2035, amount: 15000, type: "gift" },
  // home1/home2: gifting money to children for housing; "gift" is a judgment call — the cash
  // leaves the household either way, same engine behavior as "purchase" (+amt to spend).
  { id: "home1", label: "Home help -- child 1", on: false, year: 2034, amount: 25000, type: "gift" },
  { id: "home2", label: "Home help -- child 2", on: false, year: 2037, amount: 25000, type: "gift" },
  { id: "gk",    label: "Grandchild 529 seed",  on: false, year: 2040, amount: 5000,  type: "gift" },
  { id: "car",   label: "Vehicle replacement",  on: false, year: TAX_YEAR, amount: 45000, everyYears: 10, untilYear: TAX_YEAR + 30, type: "purchase" },
  { id: "upkeep", label: "Home upkeep (owners only)", on: false, year: TAX_YEAR, amount: 6000, everyYears: 1, type: "purchase" },
];

export const STRESS_EARLY_DROP = param("model.stress.early_drop");

// Single-person cost scaling: a one-person household runs at ~64% of a couple's cost-of-living
// (shared fixed costs don't halve). Used by the Places affordability view and, when the
// location spending basis is on, by the simulation in survivor/single years.
export const SINGLE_COST_FACTOR = param("model.spending.single_cost_factor");

// Smallest share of non-housing spending the plan will cut to (see finance/seams.js).
export const ESSENTIAL_SPENDING_FLOOR = param("model.spending.essential_floor");

export const MC_DEFAULTS = { paths: 1000, seed: 12345, volatility: param("model.returns.volatility") };

// --- Wave 1 constants ---------------------------------------------------------

// What US stocks and government bonds returned a year above inflation, 1900 to 2025, as
// published (data/params/econ/historical-returns.yaml). A record of the past, not a forecast.
export const HISTORICAL_REAL_RETURN = {
  stocks: param("econ.us.real_return.stocks"),
  bonds: param("econ.us.real_return.bonds"),
};

// Return presets. Each one is a stock share applied to the two historical figures above
// (stock share x stocks + the rest x bonds), before fees, and a yearly swing measured for the
// same mix from the Shiller data (tools/oracles/shiller_mix_returns.mjs). They are assumptions
// about the future built from the past; the registry records the arithmetic.
const STOCK_SHARE = param("model.returns.stock_share");
const preset = (key, label) => ({
  label,
  realReturn: param(`model.returns.real.${key}`),
  stockShare: STOCK_SHARE[key],
  volatility: param(`model.returns.volatility.${key}`),
});
export const RETURN_PRESETS = {
  conservative: preset("conservative", "Conservative"),
  balanced: preset("balanced", "Balanced"),
  growth: preset("growth", "Growth"),
};
export const DEFAULT_RETURN_PRESET = "balanced";
// The swing used when a custom return is typed in and no swing is entered.
export const DEFAULT_VOLATILITY = MC_DEFAULTS.volatility;

// Yearly investment cost taken off the return unless the user enters their own.
export const DEFAULT_ANNUAL_FEE = param("model.fees.yearly_default");

// How much faster than prices health and long-term care costs rise each year, by default.
export const HEALTH_EXTRA_COST_GROWTH = param("model.health.extra_cost_growth");

// Share of a taxable account that is the owner's own contributions, when they have not said.
export const TAXABLE_BASIS_SHARE_DEFAULT = param("model.tax.taxable_basis_share");

// How a couple's pre-tax savings are split between them when they have not said ("pay-share").
export const PRETAX_SPLIT_DEFAULT = param("model.rmd.pretax_split");

// Morningstar's research estimates of a starting withdrawal rate. Not rules; see the registry.
export const WITHDRAWAL_RATES = {
  base30: param("model.withdrawal.base_rate_30y"),
  base35: param("model.withdrawal.base_rate_35y"),
  flexible30: param("model.withdrawal.flexible_rate_30y"),
};

// Retirement spending smile (Blanchett). Real discretionary spending declines
// through the go-go/slow-go years — roughly a 25% real decline by the mid-80s —
// then drifts back up late as healthcare rises. Defaults: ~1%/yr early real
// decline, a 0.75 floor (≈ the 25% trough), late-life upturn from age 85.
// Sources: SOURCES.smileRR, SOURCES.smileKitces, SOURCES.blanchett2026.
export const SMILE_DEFAULTS = param("model.spending.smile");

// 2026 retirement-contribution limits. Source: IRS Notice 2025-67 (SOURCES.irsContrib2026).
// Catch-up: standard 50+; "super" catch-up applies only in the year a worker is 60–63
// (SECURE 2.0). High earners (>$150k prior-year FICA wages) must make 401(k) catch-ups as
// Roth — flagged in the UI, not auto-enforced (planning-grade). Roth IRA MAGI phase-out per IRS.
export const CONTRIB_LIMITS = {
  "401k": param("us.ret.limits.401k"),
  ira: param("us.ret.limits.ira"),
  hsaSelf: param("us.ret.limits.hsa_self"),
  hsaFamily: param("us.ret.limits.hsa_family"),
  rothIraPhaseOut: param("us.ret.roth_ira_phaseout"),
  highEarnerRothCatchUpWageFloor: param("us.ret.high_earner_roth_catchup_wage_floor"),
};
// Older name, kept so existing imports keep working. The values follow the base year.
export const CONTRIB_LIMITS_2026 = CONTRIB_LIMITS;

// Return model defaults (Wave 3 Task 5).
// "blended" is the opt-in default — resolveYearReturn returns i.realReturn unchanged,
// so every existing result is byte-identical. "glidepath" and "byBucket" are opt-in.
// Glidepath defaults: 80% in stocks now, falling to 40% at retirement, with the same historical
// stock and bond returns the presets use (see HISTORICAL_REAL_RETURN). The shares are an
// illustration with no citation; the registry says so.
export const RETURN_MODEL_DEFAULTS = { mode: "blended" };
export const GLIDEPATH_DEFAULTS = param("model.returns.glidepath");

// Guyton-Klinger guardrail defaults (Wave 3 Task 6, opt-in).
// Upper/lower bands are ±20% of the base SWR; adjustments are ±10%.
// Sources: SOURCES.kitcesGuardrails, SOURCES.morningstarGuardrails.
export const GUARDRAIL_DEFAULTS = param("model.guardrails");

export const SOURCES = {
  irs2026: "https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill",
  ssaPia: "https://www.ssa.gov/oact/progdata/retirebenefit2.html",
  ssaWageBase: "https://www.ssa.gov/oact/cola/cbb.html",
  ssaRetirement: "https://www.ssa.gov/pubs/EN-05-10035.pdf",
  ssaTrustees: "https://www.ssa.gov/oact/TRSUM/",
  drsTrs2: "https://www.drs.wa.gov/plan/trs2/",
  kffAca: "https://www.kff.org/interactive/subsidy-calculator/",
  cmsMedicare: "https://www.cms.gov/newsroom/fact-sheets/2026-medicare-parts-b-premiums-and-deductibles",
  irsRmd: "https://www.irs.gov/retirement-plans/retirement-plan-and-ira-required-minimum-distributions-faqs",
  cfa6040: "https://rpc.cfainstitute.org/research/reports/2025/performance-of-the-60-40-portfolio",
  carson6040: "https://www.carsongroup.com/insights/blog/the-60-40-portfolio-a-historical-powerhouse-or-a-rate-dependent-misinterpretation/",
  smileRR: "https://retirementresearcher.com/retirement-spending-smile/",
  smileKitces: "https://www.kitces.com/blog/estimating-changes-in-retirement-expenditures-and-the-retirement-spending-smile/",
  blanchett2026: "https://onlinelibrary.wiley.com/doi/full/10.1002/cfp2.70032",
  kiplingerStateTax: "https://www.kiplinger.com/retirement/601819/states-that-wont-tax-your-pension",
  taxFoundationProperty: "https://taxfoundation.org/data/all/state/property-taxes-by-state-county/",
  incomeLabStates: "https://incomelaboratory.com/state-retirement-taxes-guide/",
  pensionSourceTaxAct: "https://www.law.cornell.edu/uscode/text/4/114",
  usModelTreaty: "https://home.treasury.gov/policy-issues/tax-policy/international-tax",
  irsFtc: "https://www.irs.gov/individuals/international-taxpayers/foreign-tax-credit",
  irsForm3520: "https://www.irs.gov/forms-pubs/about-form-3520",
  fbar: "https://www.irs.gov/businesses/small-businesses-self-employed/report-of-foreign-bank-and-financial-accounts-fbar",
  irsContrib2026: "https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500",
  fidelityCatchup: "https://www.fidelity.com/learning-center/personal-finance/401k-catch-up-contributions-high-earners",
  kitcesGuardrails: "https://www.kitces.com/blog/guyton-klinger-guardrails-retirement-income-rules-risk-based/",
  morningstarGuardrails: "https://www.morningstar.com/retirement/want-boost-your-retirement-income-guardrails-could-help",
};

/* 2026 reference data. Tax constants are from the IRS 2026 inflation release.
   SSA bend points and wage base are from SSA. (Pension-formula constants, including the WA
   DRS early-retirement factors, now live in src/pensionData.js — see that file's DRS_ERF_*
   comments for the same detail previously here, plus docs/sources.md section 9 and
   docs/archive/audits/drs-verification.md.) */
export const FED = {
  single: param("us.fed.income_tax.brackets.single"),
  married: param("us.fed.income_tax.brackets.married"),
};

// Long-term capital gains: the taxable-income lines where the 0% and 15% rates end, and the rates.
export const CAPITAL_GAINS = {
  thresholds: {
    single: param("us.fed.capital_gains.thresholds.single"),
    married: param("us.fed.capital_gains.thresholds.married"),
  },
  rates: param("us.fed.capital_gains.rates"),
};

export const STD = { single: param("us.fed.std_deduction.single"), married: param("us.fed.std_deduction.married") };
export const SENIOR_ADDON_SINGLE = param("us.fed.std_deduction.senior_addon.single");
export const SENIOR_ADDON_MARRIED_PER_PERSON = param("us.fed.std_deduction.senior_addon.married_per_person");
export const SENIOR_BONUS = param("us.fed.senior_bonus.amount");
export const SENIOR_BONUS_PHASEOUT = {
  single: param("us.fed.senior_bonus.phaseout_start.single"),
  married: param("us.fed.senior_bonus.phaseout_start.married"),
};
export const SENIOR_BONUS_PHASEOUT_RATE = param("us.fed.senior_bonus.phaseout_rate");
export const SENIOR_BONUS_SUNSET = param("us.fed.senior_bonus.last_year"); // a 2025–2028 provision

export const BEND = param("us.ss.pia.bend_points");
export const PIA_FACTORS = param("us.ss.pia.factors");
export const SS_CAP = param("us.ss.wage_base");
export const SS_FULL_RETIREMENT_AGE = param("us.ss.full_retirement_age");
// Trust-fund outlook: the share of scheduled benefits payable once the funds run short,
// and the first year that cut applies.
export const SS_PAYABLE_SHARE = param("us.ss.trust_fund.payable_share");
export const SS_SHORTFALL_YEAR = param("us.ss.trust_fund.shortfall_year");
// The same two facts for the retirement (OASI) fund on its own, which runs short sooner.
export const SS_OASI_PAYABLE_SHARE = param("us.ss.trust_fund.oasi_payable_share");
export const SS_OASI_SHORTFALL_YEAR = param("us.ss.trust_fund.oasi_shortfall_year");
// Which Trustees report those figures come from (the year of the dated registry entry).
export const SS_TRUSTEES_REPORT_YEAR = Number(paramEntry("us.ss.trust_fund.payable_share").effective.slice(0, 4));
// Starting answer to "Does this job pay into Social Security?" when a pension plan does not
// say otherwise (see PENSION_SS_COVERED in pensionData.js). An assumption, labeled as one.
export const SS_JOB_COVERED_BY_DEFAULT = param("model.ss.job_covered_by_default");
export const PROV = {
  single: param("us.fed.ss_benefit_tax.thresholds.single"),
  married: param("us.fed.ss_benefit_tax.thresholds.married"),
};

// Pension-formula constants (DRS ERF/survivor factors, FERS, CalSTRS, CalPERS, Texas TRS,
// NYSTRS, Ohio STRS, military) live in src/pensionData.js — see that file for the full
// per-system source citations. src/finance/pension.js imports them from there directly.

// Places: cost basket, health and care costs, tax notes. One file per place under
// data/params/places/. Each profile is a curated estimate with its own review-by date; four
// long-term-care figures are flagged there as low-confidence placeholders.
const PLACE_SLUGS = param("places.index");
export const LOCATIONS = PLACE_SLUGS.map((slug) => param(`place.${slug}.profile`));

/**
 * Inherited-property economics, derived from the property's LOCATION. Generalizes the former
 * fixed Texas/Austria slots by region so a property can sit in any LOCATIONS place:
 *   - US homes: basis step-up on sale (~93% net) + a higher combined carrying-cost rate
 *     (state property tax + insurance + upkeep, ~2.7%/yr) + ~3.5% net rental yield.
 *   - International homes: local transfer + real-estate gains taxes baked into the net-sale
 *     factor (~90%), low carrying cost (~1.2%/yr), ~2% net yield, and a foreign-inheritance
 *     filing flag (IRS Form 3520 / FBAR / FATCA).
 * Local monthly rent comes from each location's cost basket (`LOCATIONS[].m.rent`). All net
 * factors are planning-grade. These reproduce the previous Texas/Austria constants exactly.
 *
 * @param {string} placeName a LOCATIONS[].name
 * @returns {{ place, region, foreign, sellNet, rentYield, ownRate, rentMo, notes:{sell,rent,live} }}
 */
export function inheritanceRulesForPlace(placeName) {
  const loc = LOCATIONS.find((l) => l.name === placeName);
  const isUS = loc?.region === "US";
  const rentMo = loc?.m?.rent ?? 1500;
  if (isUS) {
    return {
      place: placeName, region: loc?.region ?? "US", foreign: false,
      ...param("model.inheritance.us"), rentMo,
      notes: {
        sell: "US tax law generally steps the basis up to date-of-death value, so a near-term sale often has little capital-gains tax. This estimate keeps about 7% aside for selling costs.",
        rent: "US rental income is taxable, and property tax plus upkeep can be high. The model uses a net rental yield of about 3.5% of the home's value.",
        live: "Owning a US home may not free up much cash because property tax and upkeep can be close to the rent you avoid. Selling or renting often puts the value to clearer use.",
      },
    };
  }
  return {
    place: placeName, region: loc?.region ?? "Europe", foreign: true,
    ...param("model.inheritance.foreign"), rentMo,
    notes: {
      sell: "Inheriting and later selling foreign real estate can create local transfer and real-estate gains taxes (e.g. Austria's ImmoESt ~30% on nominal gain, plus transfer and registration fees). This simplified estimate keeps only 10% aside and may understate the cost — a cross-border tax professional should verify the basis and treaty result.",
      rent: "Foreign rental income can be taxed locally and reported in the US, usually with foreign-tax-credit mechanics. The model uses a conservative 2% net yield.",
      live: "Living in an inherited foreign home is often the strongest cash-flow choice where carrying costs are low — it can replace a large rent bill with a much smaller owner cost.",
    },
  };
}

/* Required Minimum Distributions (RMDs). SECURE 2.0 sets the first-RMD age at 73 for
   those born 1951-1959 and 75 for those born 1960 or later. A missed RMD is hit with a
   25% excise tax on the shortfall, reduced to 10% if corrected within two years. The
   annual minimum is the prior-year-end pre-tax balance divided by the IRS Uniform
   Lifetime Table divisor below (post-2021 schedule). Roth 401(k)/IRA balances are exempt
   from lifetime RMDs. Source: SOURCES.irsRmd (IRS RMD FAQs / Pub. 590-B). */
export const RMD_PENALTY = param("us.ret.rmd.penalty");
export const RMD_START_AGE = param("us.ret.rmd.start_age");

export const UNIFORM_LIFETIME = param("us.ret.rmd.uniform_lifetime");

// Tier badge colors come from the validated UI palette (see src/components/theme.js).
// Kept as literal hex (not var()) because badge chips tint them via hex+alpha concat.
export const TIERS = [
  { max:0.8, label:"Tight", color:"#d03b3b" },
  { max:1.15, label:"Modest", color:"#b97e00" },
  { max:1.7, label:"Comfortable", color:"#128a60" },
  { max:2.6, label:"Affluent", color:"#2a78d6" },
  { max:Infinity, label:"Luxurious", color:"#6a58c9" },
];

// --- Wave 2: location tax + housing ------------------------------------------

// US state income tax profiles, keyed by two-letter code. Two kinds, told apart by `basis`:
//   - "model":   a table of state income tax computed with PolicyEngine US for standard
//                households (data/params/us/states/<xx>.yaml, generated). The engine reads
//                between the table's points (stateTaxFromTable in finance/residenceTax.js).
//   - "curated": a hand-set flat rate, kept only for states that have an income tax but were
//                not filled from the model (data/params/us/state-tax.yaml).
// Every profile is an estimate. `propertyTaxRate` comes from a separate, unverified list that
// covers 15 states; it is null elsewhere and the app then says "not available".
export const STATE_TAX_MODEL = param("us.state.tax_model");
const STATE_PROPERTY_TAX_RATES = param("us.state.property_tax_rates");
export const US_STATE_TAX = Object.fromEntries(
  listParamIds()
    .map((id) => /^us\.state\.([a-z]{2})\.tax_profile$/.exec(id))
    .filter(Boolean)
    .map((m) => {
      const code = m[1].toUpperCase();
      return [code, { ...param(m[0]), propertyTaxRate: STATE_PROPERTY_TAX_RATES[code] ?? null }];
    })
    .sort((a, b) => a[1].name.localeCompare(b[1].name)),
);
// States with an income tax that have no profile at all: code -> { name, why }.
export const US_STATES_WITHOUT_PROFILE = Object.fromEntries(
  Object.entries(STATE_TAX_MODEL.notFilled).filter(([code]) => !US_STATE_TAX[code]),
);

// Treaty-aware international residence-tax profiles, keyed by LOCATIONS name. SAME typed
// shape as US_STATE_TAX so residenceTax.js doesn't fork. Planning-grade EFFECTIVE
// net-of-treaty residence rates — NOT statutory treaty articles. Conventions for a US
// citizen abroad (US federal worldwide tax is modeled separately by the engine):
//   - A government-service pension (WA DRS, FERS, CalSTRS, CalPERS, Texas TRS, NYSTRS,
//     Ohio STRS, or military -- any pensionType except "generic") is US-only under the
//     treaty's government-service article ⇒ pensionExclusion:"full" (residence does not
//     tax it). DualTaxExposure.jsx renders the govtPension card for exactly this set.
//   - Private/IRA deferred withdrawals are residence-taxed net of the US FTC ⇒
//     taxesTradWithdrawal per location, at the effective `retireRate`.
//   - Social Security per treaty (taxesSS per location). Roth is exempt everywhere.
// exposureNotes drive the DualTaxExposure panel. Sources: SOURCES.usModelTreaty,
// SOURCES.irsFtc, SOURCES.irsForm3520, SOURCES.fbar.

// Keyed by LOCATIONS name; a place has an entry only when it is outside the US.
export const INTL_TAX = Object.fromEntries(
  PLACE_SLUGS
    .filter((slug) => hasParam(`place.${slug}.residence_tax`))
    .map((slug) => [param(`place.${slug}.profile`).name, param(`place.${slug}.residence_tax`)]),
);

// Net sale proceeds factor for a primary residence sold at relocation: ~7% selling
// costs (agent commission, transfer, closing) are kept aside, planning-grade. The
// primary-residence capital-gains exclusion (~$500k MFJ) is assumed to cover the gain,
// so no cap-gains tax is modeled here — captioned in-app. Mirrors PROP.tx.sellNet.
export const HOME_SELL_NET = param("model.housing.home_sell_net");

// Net annual rental yield for a work home KEPT as a rental after relocation (planning-grade,
// % of home value, net of vacancy/management). Mirrors PROP.tx.rentYield (~3.5%). The kept
// home's mortgage P&I continues as a cost; this is the offsetting gross rental income.
export const HOME_RENT_YIELD = param("model.housing.home_rent_yield");

// Primary-residence housing. Mortgage P&I is the engine's ONE nominal flow (deflated
// each year, zeroed after payoff). Rent / property tax / insurance / maintenance are
// real-flat. maintenancePct is an annual % of home value. Source: SOURCES.taxFoundationProperty.
export const DEFAULT_HOUSING = {
  tenure: "rent",                 // "rent" | "mortgage" | "own"
  rent: null,                     // null ⇒ seed from active location's m.rent
  mortgage: { principal: 0, ratePct: 0, termYears: 0, startYear: TAX_YEAR },
  homeValue: 0,
  insuranceAnnual: 0,
  maintenancePct: 0.01,
};
