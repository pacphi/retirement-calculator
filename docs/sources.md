# Sources & References — "Nest & Next"

> Every public information source consulted while building the current version of the calculator, grouped by topic, with links and short notes on what each informed. Primary/authoritative sources (government agencies, the IRS, SSA, CMS, Austrian federal portals, Washington DRS) are flagged **(primary)**. Secondary sources were used to cross‑check and contextualize.
>
> **Tagline:** This is about your money, your home, and what comes next.

**Version:** 2.0 · **Reference year:** 2026 · **Companion docs:** PRD; Logic & Use‑Case Specification

> **Which source list to trust (checked 2026-12-25).** This page is the older, hand-written list. The list the app's numbers are tied to is generated from the source records: [docs/data/sources.md](data/sources.md), with each number's source in [docs/data/parameters.md](data/parameters.md). Where the two disagree, the generated pages win.
>
> This page still matters for one reason: of its 187 links (182 different addresses), 27 also have a source record and 155 do not. Most of those 155 sit behind the place cost baskets, inheritance rules and cross-border tax notes, whose registry records point back here ("Sources are listed in docs/sources.md"). Until those have source records of their own, this page is their only home, so it has not been cut down. Do not add a new source here: add a file under `data/sources/` (see `data/README.md`).

---

## Table of Contents

- [1. About This Source List](#1-about-this-source-list)
- [2. Methodology and Source-Quality Notes](#2-methodology-and-source-quality-notes)
- [3. Federal Income Tax (2026)](#3-federal-income-tax-2026)
- [4. Social Security — Benefit Formula and Claiming](#4-social-security--benefit-formula-and-claiming)
- [5. Social Security — Trust-Fund Solvency (2025 Trustees)](#5-social-security--trust-fund-solvency-2025-trustees)
- [6. Retirement Accounts — RMDs and Contribution Limits](#6-retirement-accounts--rmds-and-contribution-limits)
- [7. Illustrative Modeling Assumptions (No External Citation Required)](#7-illustrative-modeling-assumptions-no-external-citation-required)
- [8. Safe Withdrawal Rate Research](#8-safe-withdrawal-rate-research)
- [9. Washington State DRS Pensions](#9-washington-state-drs-pensions)
- [10. Healthcare — Medicare 2026 and Pre-65 ACA](#10-healthcare--medicare-2026-and-pre-65-aca)
- [11. Cost of Living — United States](#11-cost-of-living--united-states)
- [12. Cost of Living — Europe](#12-cost-of-living--europe)
- [13. Cost of Living — Caribbean (Bahamas)](#13-cost-of-living--caribbean-bahamas)
- [14. Retiring Abroad and Cross-Border Income Tax](#14-retiring-abroad-and-cross-border-income-tax)
- [15. Inherited Real Estate — United States and Texas](#15-inherited-real-estate--united-states-and-texas)
- [16. Inherited Real Estate — Austria](#16-inherited-real-estate--austria)
- [17. Long-Term Care Costs by Location](#17-long-term-care-costs-by-location)
- [18. Income Tax by Location (State & Foreign)](#18-income-tax-by-location-state--foreign)
- [19. Wave 3 Engine-Depth Sources](#19-wave-3-engine-depth-sources)
- [20. Full URL Index](#20-full-url-index)
- [21. Investment Recommendations — Curated Fund Data](#21-investment-recommendations--curated-fund-data)
- [22. Non-WA Pension Systems (FERS, CalSTRS, CalPERS, Texas TRS, NYSTRS, Ohio STRS, Military)](#22-non-wa-pension-systems-fers-calstrs-calpers-texas-trs-nystrs-ohio-strs-military)
- [23. New International Locations — Latin America, Southeast Asia, Oceania, Africa](#23-new-international-locations--latin-america-southeast-asia-oceania-africa)

---

## 1. About This Source List

These sources informed the 2026 constants and the qualitative notes throughout the calculator: federal tax brackets and deductions, the Social Security benefit formula and the 2025 Trustees solvency projection, the Washington DRS pension rules, Medicare and ACA healthcare costs, international cost‑of‑living figures, and the cross‑border tax treatment of inherited real estate in Texas and Austria.

Where a fact has an authoritative origin (an IRS newsroom release, an SSA press release, a CMS fact sheet, an Austrian federal portal, the Washington Administrative Code), that source is cited as **(primary)** and was treated as definitive. Aggregator and advisory sites were used to locate, cross‑check, and explain those facts; they are listed as supporting context.

---

## 2. Methodology and Source-Quality Notes

- **Tax and benefit constants** were taken from or reconciled against the relevant federal agency (IRS, SSA, CMS) and, for Social Security solvency, the 2025 OASDI Trustees Report and Congressional Research Service summaries.
- **Cost‑of‑living figures** are planning aggregates. No single site is authoritative for a household budget, so the per‑line figures were triangulated across several databases (Numbeo, Wise, Expatistan, ERI, relocate.me, livingcost.org) and framed against national statistics (U.S. BLS Consumer Expenditure Survey; Eurostat price levels). Treat them as directional.
- **Inheritance tax treatment** combines U.S. federal rules (basis step‑up, the $15M estate exemption), Texas state specifics (no estate/inheritance/income tax; high property tax), and Austrian rules (no inheritance tax; transfer tax on inheriting; capital‑gains tax on a later sale with no step‑up). The Austrian capital‑gains outcome depends on the decedent's acquisition date (Altvermögen vs. Neuvermögen) and on currency basis — flagged throughout as requiring a specialist.
- **Recency.** All figures target 2026. Several sources post‑date the 2025 Trustees Report and the 2025 "One Big Beautiful Bill Act," whose effects on tax and Social Security financing are reflected.

---

## 3. Federal Income Tax (2026)

- **[IRS — Tax inflation adjustments for tax year 2026 (incl. One Big Beautiful Bill amendments)](https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill)** **(primary)** — brackets, standard deduction, and inflation‑adjusted thresholds.
- **[Tax Foundation — 2026 federal tax brackets](https://taxfoundation.org/data/all/federal/2026-tax-brackets/)** — consolidated bracket and deduction tables.
- **[Kiplinger — New over‑65 tax deduction change](https://www.kiplinger.com/taxes/new-tax-deduction-change-over-65)** — the temporary senior "bonus" deduction and its phase‑out.
- **[Kiplinger — IRS updates capital‑gains tax thresholds](https://www.kiplinger.com/taxes/irs-updates-capital-gains-tax-thresholds)** — 2026 long‑term capital‑gains brackets.
- **[Boldin — 2026 tax brackets and TCJA expiration](https://www.boldin.com/retirement/2026-tax-brackets-tcja-expiration/)** — context on the post‑TCJA landscape.
- **[Fidelity — Tax brackets](https://www.fidelity.com/learning-center/personal-finance/tax-brackets)**, **[H&R Block — Tax brackets and rates](https://www.hrblock.com/tax-center/irs/tax-brackets-and-rates/what-are-the-tax-brackets/)**, **[U.S. Bank — Tax brackets](https://www.usbank.com/wealth-management/financial-perspectives/financial-planning/tax-brackets.html)** — cross‑checks.
- **[Cornell Law (Wex) — Tax bracket](https://www.law.cornell.edu/wex/tax_bracket)** — definitional reference.
- Capital‑gains 2026 cross‑checks: **[ustax.tools](https://ustax.tools/tax-insights/2026-capital-gains-tax-rate-thresholds/)**, **[Hopkins CPA](https://hopkinscpa.tax/capital-gains-tax-brackets/)**, **[Reed Corp](https://reedcorp.tax/helpful-guides/2026-capital-gains-tax-brackets/)**, **[Tax47](https://tax47.app/blog/capital-gains-tax-rates-2026/)**, **[TaxCalcHub](https://taxcalchub.com/guides/capital-gains/capital-gains-tax-rates-2026/)**.

---

## 4. Social Security — Benefit Formula and Claiming

- **[SSA — Primary Insurance Amount / benefit computation](https://www.ssa.gov/oact/progdata/retirebenefit2.html)** **(primary)** — the bend‑point formula underlying the PIA logic.
- **[Bipartisan Policy Center — Social Security benefit formula](https://bipartisanpolicy.org/explainer/social-security-benefit-formula/)** — clear explainer of bend points and AIME.
- **[Benefora — Social Security bend points explained](https://www.benefora.org/articles/social-security-bend-points-explained)** and **[Motley Fool — Bend points](https://www.fool.com/retirement/social-security/bend-points/)** — 2026 bend‑point values.
- **[EPIC — How is your Social Security benefit calculated](https://epicforamerica.org/education-workforce-retirement/epic-explainer-how-is-your-social-security-benefit-calculated/)** — formula walkthrough.
- **[J. Davenport — Full Retirement Age 2026](https://jdavenportassociates.com/social-security-full-retirement-age-2026-what-it-means-for-you/)** — FRA = 67 confirmation.
- **[MaximizeMySocialSecurity — Benefits by age, when to claim in 2026](https://www.maximizemysocialsecurity.com/blog/social-security-benefits-by-age-when-to-claim-in-2026)** — early/delayed claiming factors.
- **[Greenbush Financial — Claiming strategies, early vs. delayed](https://www.greenbushfinancial.com/all-blogs/social-security-claiming-strategies-early-vs-delayed-benefits)** — delayed‑retirement credits.
- **[GOBankingRates — Claiming at 62 vs. 70 in 2026](https://www.gobankingrates.com/retirement/social-security/social-security-recipients-will-lose-this-much-by-claiming-at-62-instead-of-70-in-2026/)** — magnitude of the claim‑age trade‑off.
- **[Kiplinger — Changes coming to Social Security in 2026](https://www.kiplinger.com/retirement/social-security/changes-coming-to-social-security-in-2026)** — wage cap and COLA context.
- **[Congressional Research Service — Social Security Primer (RL34498)](https://www.congress.gov/crs-product/RL34498)** **(primary)** — program mechanics, plus related CRS products **[IF11747](https://www.congress.gov/crs-product/IF11747)** and **[R46658](https://www.congress.gov/crs-product/R46658)**.
- **[Greenback — U.S. expat taxes and Social Security](https://www.greenbacktaxservices.com/knowledge-center/us-expat-taxes-social-security/)** — treatment of benefits for retirees abroad; WEP/GPO repeal context.

---

## 5. Social Security — Trust-Fund Solvency (2025 Trustees)

> **Current figures come from the 2026 report**, read on 25 December 2026: combined funds 83% payable from 2034; retirement (OASI) fund alone 78% payable, reserves running out in the fourth quarter of 2032. The values, their dates and the source record are in the parameter registry: see [docs/data/sources.md](data/sources.md) (`ssa.trustees-report`) and [docs/data/parameters.md](data/parameters.md). The 2025 links below are kept as history.

- **[SSA — Summary of the 2026 annual reports](https://www.ssa.gov/oact/TRSUM/)** **(primary)** — OASI reserves last until the fourth quarter of 2032 (78% payable after); combined funds until the third quarter of 2034 (83% payable after).
- **[SSA — 2025 Trustees Report press release (June 18, 2025)](https://www.ssa.gov/news/en/press/releases/2025-06-18.html)** **(primary)** — combined funds depleted 2034 with 81% payable; OASI alone 2033 with 77% payable.
- **[SSA — 2025 OASDI Trustees Report](https://www.ssa.gov/oact/TR/2025/)** **(primary)** — the full report.
- **[Congressional Research Service — Selected findings of the 2025 report (IF13045)](https://www.congress.gov/crs-product/IF13045)** **(primary)** — depletion date and payable‑percentage trajectory (81% in 2034 → ~72% by 2099).
- **[Bipartisan Policy Center — 2025 Trustees Report explained](https://bipartisanpolicy.org/article/2025-social-security-trustees-report-explained/)** — ~23% cut absent action; OBBBA's effect on the date.
- **[Center on Budget and Policy Priorities — What the 2025 Trustees Report shows](https://www.cbpp.org/research/social-security/what-the-2025-trustees-report-shows-about-social-security)** — reallocation options and historical precedent.
- **[American Academy of Actuaries — Highlights of the 2025 Trustees Report](https://actuary.org/wp-content/uploads/2025/12/retirement-paper-SSTrustees120425.pdf)** — actuarial framing of solvency.
- **[NOSSCR — 2025 OASDI Trustees Report](https://nosscr.org/article/2025-oasdi-trustees-report/)** — summary of key dates and reactions.
- **[ASPPA — Depletion date moved up (2026 update)](https://www.asppa-net.org/news/2026/6/social-security-depletion-date-moved-up-trustees-report/)** — later commentary on the worsening actuarial deficit.

---

## 6. Retirement Accounts — RMDs and Contribution Limits

- **[IRS — 401(k) limit increases to $24,500 for 2026; IRA to $7,500](https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500)** **(primary)** — 2026 contribution limits.
- **[IRS — Retirement topics: catch‑up contributions](https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-catch-up-contributions)** **(primary)** — catch‑up rules.
- **[IRS — Required Minimum Distributions (RMDs) FAQs](https://www.irs.gov/retirement-plans/retirement-plan-and-ira-required-minimum-distributions-faqs)** **(primary)** — first-RMD ages (73 for born 1951–1959, 75 for born 1960+), the Uniform Lifetime Table method, and the 25%→10% excise on a missed distribution. The engine models RMDs on this basis (see PRD FR‑SIM‑07).
- **[RetireHub — Your RMD at 73: the 2026 rules](https://retirehub.org/silver-and-cents/2026-05-20/your-rmd-at-73-the-2026-rules-rewritten/)** — RMD ages (73/75) cross‑check.
- **[Instead — RMDs' impact on tax brackets and Medicare premiums](https://www.instead.com/resources/blog/rmds-impact-on-tax-brackets-and-medicare-premiums)** — interaction context.
- **[Schwab — Catch‑up contributions](https://www.schwab.com/learn/story/what-to-know-about-catch-up-contributions)**, **[Mercer Advisors — 2026 contribution limits and catch‑up rules](https://www.merceradvisors.com/retirement/2026-retirement-plan-contribution-limits-and-catch-up-rules/)** — cross‑checks.

---

## 7. Illustrative Modeling Assumptions (No External Citation Required)

The following features use internally derived assumptions rather than externally cited constants. They are documented here for completeness and auditability.

**Sequence-of-returns stress path.** The stress scenario applies −10% in retirement years 1–3, `realReturn − 2%` in years 4–6, and `realReturn` from year 7 onward. This is a **deterministic, illustrative scenario** — not a forecast, not a Monte Carlo draw, and not sourced from any specific study. Its sole purpose is to show directional sequence-of-returns risk so households can judge whether their plan has sufficient buffer. The specific return values (`STRESS_EARLY_DROP = −0.10`) are hard-coded in `src/retirementData.js` as planning parameters, not empirically derived constants requiring citation.

**Discretionary travel taper.** The default travel budget ($15,000/yr for 15 years, tapering to 50% after year 10) reflects the well-documented go-go / slow-go / no-go pattern in retirement spending research — the observation that real household spending tends to decline in real terms as retirees age and activity levels fall. The specific default amounts are user-overrideable inputs, not cited constants; no single numeric source is authoritative. For supporting context see generally: Blanchett, D. (2014). "Exploring the Retirement Consumption Puzzle." *Journal of Financial Planning* — which found inflation-adjusted retirement spending declines on average 1–2% per year in real terms.

**One-time life events.** Default event amounts (e.g., wedding gifts, home-purchase assistance) are illustrative starting points only. Every amount is a user input. No external source is cited because the figures carry no normative weight; the engine treats them as after-tax outflows that raise the year's spending need and trigger a grossed-up withdrawal via the existing tax solver.

**Places housing-substitution policy (Wave 2.5).** When the household's retirement dwelling is owned or mortgaged, the Places affordability comparison substitutes each location's static basket rent with the household's carrying cost (property tax + insurance + maintenance), held constant across all candidate locations. This "home travels with you" assumption has no single authoritative source; it is a planning-grade simplification. Property tax rates, homeowners insurance, and maintenance costs vary materially by location and property type — users should consult local market data and a financial planner for location-specific ownership costs. The basket rent figures for each location remain sourced as described in Sections 11–13; they are used unchanged for renting households.

---

## 8. Safe Withdrawal Rate Research

- **[Morningstar — What's a safe retirement withdrawal rate for 2026](https://www.morningstar.com/retirement/whats-safe-retirement-withdrawal-rate-2026)** — the 2026 base‑case rate (3.9%).
- **[Morningstar — What your retirement spending rate should be (2026)](https://www.morningstar.com/retirement/heres-what-your-retirement-spending-rate-should-be-2026)** and **[Morningstar — Finding your safe withdrawal rate](https://www.morningstar.com/retirement/morningstars-retirement-income-research-finding-your-safe-withdrawal-rate)** — flexible/guardrail rates up to 5.7%.
- **[Financial Advisor Magazine — Morningstar's 2026 SWR is 3.9%](https://www.fa-mag.com/news/morningstar-safe-retirement-withdrawal-rate-for-2026-is-3-9-85940.html)** — confirmation of the headline figure.
- **[Boldin — Safe withdrawal rate (Morningstar)](https://www.boldin.com/retirement/safe-withdrawal-rate-morningstar/)**, **[Keil FP — Morningstar safe withdrawal rate](https://keilfp.com/blogpodcast/morningstar-safe-withdrawal-rate/)** — context.
- **[Motley Fool — Is 4% a safe withdrawal rate in 2026](https://www.fool.com/retirement/2025/12/10/is-4-a-safe-withdrawal-rate-in-2026-heres)** — the classic 4% comparison.

---

## 9. Washington State DRS Pensions

- **[Washington DRS — TRS Plan 2](https://www.drs.wa.gov/plan/trs2/)** **(primary)** — 2% multiplier, AFC definition, retirement eligibility.
- **[Washington DRS — TRS Plan 3](https://www.drs.wa.gov/plan/trs3/)** **(primary)** — 1% defined‑benefit multiplier plus the separate defined‑contribution account.
- **[Washington DRS — SERS Plan 2](https://www.drs.wa.gov/plan/sers2/)** **(primary)** — school‑employee equivalent formula.
- **[Washington DRS — TRS Plan 1](https://www.drs.wa.gov/plan/trs1/)**, **[PERS Plan 2](https://www.drs.wa.gov/plan/pers2/)**, **[PERS Plan 3](https://www.drs.wa.gov/plan/pers3/)**, **[PSERS Plan 2](https://www.drs.wa.gov/plan/psers2/)** **(primary)** — related plan rules cross‑referenced for the shared formula.
- **[Washington DRS — Plan 2 vs Plan 3 choice](https://www.drs.wa.gov/choice/)** **(primary)** — plan structure comparison.
- **[Washington DRS — Administrative / early‑retirement factors](https://www.drs.wa.gov/sitemap/adminfactors/)** **(primary)** — the early‑retirement factor (ERF) tables.
- **[Washington Administrative Code 415‑02‑320 (early‑retirement factors)](https://app.leg.wa.gov/wac/default.aspx?cite=415-02-320)** **(primary)** — the legal ERF schedule.
- **[Washington Administrative Code 415‑02‑380 (survivor option factors)](https://app.leg.wa.gov/wac/default.aspx?cite=415-02-380)** **(primary)** — joint‑and‑survivor option mechanics, including the "pop‑up" restoration when the beneficiary dies first. The numeric TRS 2/3 factor table in `DRS_SURVIVOR_FACTORS` (`src/retirementData.js`) was extracted from the DRS 2026 Administrative Factors workbook, sheet "Appx G (J&S)", on 2026‑07‑09 (fetched via the Administrative Factors page above).
- **[RCW 41.32.895 — TRS Plan 3 pre‑retirement death benefit](https://app.leg.wa.gov/RCW/default.aspx?cite=41.32.895)** **(primary)** — a vested member's surviving spouse receives a lifetime annuity (the earned benefit, reduced as a 100% joint‑and‑survivor election, plus an early‑retirement reduction if the member wasn't yet eligible). Modeled when the life model shows the pension‑holder dying before her pension starts.
- **[Washington State Auditor — Note X, state‑sponsored DRS pension plans](https://sao.wa.gov/bars-annual-filing/bars-gaap-manual/reporting/notes-financial-statements/note-x-pensions-state-sponsored-drs-plans)** **(primary)** — plan accounting context.

**Verified against current DRS docs (see `docs/archive/audit-drs-verification.md`):** the 2% (Plan 2) / 1% (Plan 3 DB) multipliers, AFC = highest 60 consecutive months, 5-yr (Plan 2) / 10-yr (Plan 3) vesting, age-65 normal retirement, age-55 early eligibility (Plan 2 ≥20 yrs, Plan 3 ≥10 yrs), and the under-30-year ERF table all match. **Known limitation:** for members with **30+ years** of service, DRS publishes two ERF schedules by hire date — the gentler **2008 ERF** (hired before May 1, 2013; e.g. unreduced at 62) and the **5% ERF** (hired on/after May 1, 2013). This engine implements only the 5% schedule, so it **understates** the pension for pre-2013 hires with 30+ years. (Does not affect a member retiring with fewer than 30 years.) **Survivor options are priced:** electing a survivor percentage reduces the member's benefit by the published TRS 2/3 joint‑and‑survivor factor for the member−beneficiary age difference from the first payment, the survivor then receives the elected share of that reduced benefit, and the benefit pops back up to single life if the beneficiary dies first.

---

## 10. Healthcare — Medicare 2026 and Pre-65 ACA

- **[CMS — 2026 Medicare Parts B premiums and deductibles (fact sheet)](https://www.cms.gov/newsroom/fact-sheets/2026-medicare-parts-b-premiums-and-deductibles)** **(primary)** — standard Part B premium $202.90/mo, deductible $283.
- **[Federal Register — Medicare Part B premium rates beginning Jan 1, 2026](https://www.federalregister.gov/documents/2025/11/19/2025-20251/medicare-program-medicare-part-b-monthly-actuarial-rates-premium-rates-and-annual-deductible)** **(primary)** — the official rate notice.
- **[Medicare Rights Center — 2026 Medicare premiums announced](https://www.medicarerights.org/medicare-watch/2025/11/20/2026-medicare-premiums-announced-last-weeks-of-open-enrollment)** — Part A/B/D 2026 figures.
- **[U.S. Railroad Retirement Board — Medicare Part B premiums 2026](https://www.rrb.gov/Newsroom/NewsReleases/MedicarePartBPremium)** — corroborating the Part B figure and IRMAA ranges.
- **[Medicare.gov — Medicare costs](https://www.medicare.gov/basics/costs/medicare-costs)** **(primary)** — Part A/B/D, Medigap context.
- **[KFF — Health Insurance Marketplace Calculator](https://www.kff.org/interactive/subsidy-calculator/)** **(primary)** — pre‑65 ACA premium estimates by age (benchmark Silver ~$1,400/person at 62–64) and subsidy logic.
- **[KFF — Affordable Care Act resources](https://www.kff.org/affordable-care-act/)** **(primary)** — age‑rating and marketplace context for the pre‑65 bridge.

---

## 11. Cost of Living — United States

- **[U.S. Bureau of Labor Statistics — Consumer Expenditure Survey](https://www.bls.gov/cex/)** **(primary)** — household spending baselines.
- **[World Population Review — Cost of living index by state](https://worldpopulationreview.com/state-rankings/cost-of-living-index-by-state)** — state cost tiers.
- **[Patriot Software — Average cost of living by state](https://www.patriotsoftware.com/blog/accounting/average-cost-living-by-state/)** — state line‑item context.
- **[Visual Capitalist — Annual retirement costs by state](https://www.visualcapitalist.com/mapped-annual-retirement-costs-by-state/)** — retirement‑specific cost mapping.
- **[costliving.net — USA 2026](https://costliving.net/insights/usa-2026/)** — 2026 U.S. cost snapshot.
- **[SeniorLiving.org — Independent living costs](https://www.seniorliving.org/independent-living/costs/)** and **[A Place for Mom — Cost of assisted living](https://www.aplaceformom.com/caregiver-resources/articles/cost-of-assisted-living)** — later‑life housing/care context.

---

## 12. Cost of Living — Europe

- **[Numbeo — Cost of living database](https://www.numbeo.com/cost-of-living/)** — primary aggregator; city pages used include **[Vienna](https://www.numbeo.com/cost-of-living/in/Vienna)** and **[Lisbon](https://www.numbeo.com/cost-of-living/in/Lisbon)**, plus **[Austria country result](https://www.numbeo.com/cost-of-living/country_result.jsp?country=Austria)**.
- **[Wise — Cost of living: Vienna](https://wise.com/gb/cost-of-living/austria/vienna)** and **[Lisbon](https://wise.com/gb/cost-of-living/portugal/lisbon)** — line‑item cross‑checks.
- **[Eurostat](https://ec.europa.eu/eurostat)** **(primary)** — comparative price levels and HICP framing.
- **[Expatica — Cost of living in Austria](https://www.expatica.com/at/moving/about/cost-of-living-in-austria-89352/)**, **[Instarem — Cost of living in Austria](https://www.instarem.com/blog/cost-of-living-in-austria/)** — Austria detail (relevant to Klagenfurt).
- **[relocate.me — Austria](https://relocate.me/cost-of-living/austria)**, **[Vienna](https://relocate.me/cost-of-living/austria/vienna)**, **[Lisbon](https://relocate.me/cost-of-living/portugal/lisbon)** — expat budgets.
- **[Global Citizen Solutions — Cost of living in Lisbon](https://www.globalcitizensolutions.com/cost-of-living-in-lisbon/)** — Portugal detail and D7 context.
- **[Pararius — Cost of living in the Netherlands](https://www.pararius.com/expat-guide/cost-of-living-netherlands)** — Netherlands housing/insurance.
- Retire‑in‑Europe overviews: **[Get Golden Visa](https://getgoldenvisa.com/best-places-to-retire-in-europe)**, **[Mandracchio Capital — Cheapest places to retire in Europe](https://mandracchio-capital.com/cheapest-places-to-retire-in-europe/)**, **[April International — Best countries to retire](https://www.april-international.com/en/long-term-international-health-insurance/guide/best-countries-to-retire)**, **[Global Citizen Solutions — Best places to retire in Europe](https://www.globalcitizensolutions.com/best-places-to-retire-in-europe/)**.

---

## 13. Cost of Living — Caribbean (Bahamas)

- **[ERI (Economic Research Institute) — Nassau cost of living](https://www.erieri.com/cost-of-living/bahamas/nassau)** — salary/cost database figures.
- **[Expatistan — Bahamas cost of living](https://www.expatistan.com/cost-of-living/country/bahamas)** — line‑item cross‑check.
- **[livingcost.org — Nassau](https://livingcost.org/cost/bahamas/nassau)** and **[SalaryExpert — Nassau](https://www.salaryexpert.com/cost-of-living/bahamas/nassau)** — additional estimates.
- **[Expat Exchange — Cost of living in Nassau](https://www.expatexchange.com/ctryguide/6842/18/Bahamas/Cost-of-Living-in-Nassau-Cost-of-Living-in-Nassau)** — expat context and import‑cost notes.
- **[Kiplinger — Retire in the Bahamas with tax benefits](https://www.kiplinger.com/taxes/retire-in-the-bahamas-with-tax-benefits)** — zero income/capital‑gains/estate tax framing.
- **[Pitt Property Group — Bahamas tax residency](https://www.pittpropertygroup.com/bahamas-tax-residency/)** — residency/permit context.

---

## 14. Retiring Abroad and Cross-Border Income Tax

- **[Greenback — Retire abroad tax planning](https://www.greenbacktaxservices.com/knowledge-center/retire-abroad-tax-planning/)** — worldwide taxation, foreign tax credit basics.
- **[Greenback — Foreign pensions and U.S. taxation](https://www.greenbacktaxservices.com/knowledge-center/foreign-pensions-treatment-us-taxation/)** — treaty interactions for pensions.
- **[PBMares — U.S. tax implications of retiring abroad](https://www.pbmares.com/us-tax-implications-of-retiring-abroad-what-you-need-to-know/)** — compliance overview.
- **[TaxesForExpats — Top tax‑friendly countries to retire](https://www.taxesforexpats.com/articles/retirement/top-tax-friendly-countries-to-retire.html)** — country regime comparisons (Greece 7%, Portugal, etc.).
- **[ClearedExpat — Expat taxes for retirees](https://www.clearedexpat.com/guides/expat-taxes-for-retirees/)** and **[CountryTaxCalc — Expat retirement tax guide 2026](https://www.countrytaxcalc.com/tax-guides/international/expat-retirement-tax-guide-2026/)** — destination tax notes.
- **[TaxRatesByCountry — Austria](https://taxratesbycountry.com/tax-rates-in-austria/)** — Austrian income‑tax brackets for the worldwide‑taxation note.

---

## 15. Inherited Real Estate — United States and Texas

- **[IRS — Estate tax](https://www.irs.gov/businesses/small-businesses-self-employed/estate-tax)** **(primary)** — federal estate‑tax mechanics and the exemption framework.
- **[Guardian — Estate tax for noncitizens / $15M 2026 exemption](https://www.guardianlife.com/individuals-families/life-insurance/foreign-nationals/estate-tax)** — 2026 exemption ($15M/person, $30M couple), 40% top rate.
- **[Guardian — Foreign nationals and U.S. real‑estate tax](https://www.guardianlife.com/individuals-families/life-insurance/foreign-nationals/real-estate-tax)** — state property‑tax rate ranges.
- **[Taxo — Estate and inheritance tax guide](https://taxo.com/estate-inheritance-tax-guide/)** — the basis step‑up worked through ($0 gain on near‑term sale).
- **[Millan CPA — 2026 estate planning: exemptions and gifting](https://millancpa.com/insights/2026-estate-tax-planning-exemptions-gifting-strategies)** — OBBBA permanence of the $15M exemption; step‑up caveats.
- **[Grogan Law (Texas) — Inheritance tax in Texas 2026](https://groganlawtexas.com/blog/inheritance-tax-in-texas-what-heirs-actually-owe-in-2026/)** — Texas has no inheritance tax (repealed 2015); sell‑quickly guidance.
- **[Dickey Law Group — Does Texas have estate tax (2026)](https://dickeylawgroup.com/blog/does-texas-have-estate-tax)** — no Texas estate tax; federal thresholds.
- **[BrightTax — Foreign inheritance tax / Form 3520](https://brighttax.com/blog/foreign-inheritance-tax/)** — step‑up for foreign property, Form 3520 (>$100k), FBAR/FATCA.
- **[TaxesForExpats — Capital‑gains tax on foreign property](https://www.taxesforexpats.com/articles/real-estate/capital-gains-tax-on-foreign-property.html)** — currency‑basis effects; saving clause and foreign tax credit.

---

## 16. Inherited Real Estate — Austria

- **[USP.gv.at (Austrian Business Service Portal) — Real estate transfer tax (Grunderwerbsteuer)](https://www.usp.gv.at/en/themen/steuern-finanzen/weitere-steuern-und-abgaben/grunderwerbsteuer.html)** **(primary)** — transfer tax applies to inheritance; graduated gratuitous rates.
- **[RSM Austria — Sale and transfer of Austrian real estate](https://www.rsm.global/austria/en/insights/sector-insights/sale-transfer-austrian-real-estate)** — transfer‑tax rates (0.5%–3.5%) and the 30% / 4.2% (pre‑2002) capital‑gains regime.
- **[Harlander & Partner — Inheritance tax in Austria 2026](https://harlander-partner.eu/en/inheritance-tax-in-austria-2026/)** — no inheritance/gift tax since 2008; transfer tax + registration on inheriting.
- **[Harlander & Partner — Real‑estate income tax on inheritance (ImmoESt)](https://harlander-partner.eu/en/inheritance-law-estate-planning/real-estate-income-tax-in-the-event-of-inheritance/)** — ImmoESt arises only on a later sale.
- **[finanz.at — Inheritance tax in Austria](https://www.finanz.at/en/taxes/inheritance-tax/)** — abolition history and the property‑transfer‑tax substitute.
- **[International Bar Association — Austria estate‑planning guide](https://www.ibanet.org/document?id=international-planning-estate-guides-Austria)** — Grundstückswert (property‑value) basis for the transfer tax.
- **[Vigoimmobilien — Taxes on buying and selling real estate in Austria 2026](https://vigoimmobilien.at/en/taxes-buying-selling-real-estate-austria)** — worked examples of transfer tax and ImmoESt, plus selling costs.
- **[Vienna Property — Property taxes in Austria (5‑of‑10‑years rule)](https://vienna-property.com/en/nalogi-na-nedvizhimost-v-avstrii-polnaya-instrukciya/)** — primary‑residence exemption from ImmoESt.
- **[kroy‑immobilien — Inherit or bequeath real estate in Austria 2026](https://www.kroy-immobilien.at/en/wohnen/immobilie-erben-oder-vererben-oesterreich/)** — succession, mandatory portions, no inheritance tax.

---

## 17. Long-Term Care Costs by Location

The optional long-term-care (LTC) scenario seeds its annual cost from the selected
location. The metric is the **annual private-pay cost of a nursing-home / residential
care private room**, in today's USD (EUR converted at ~1 EUR = 1.09 USD, mid-2025).
These are *private-market* figures so locations are comparable; public programs
(Austria *Pflegegeld*, France *APA*, Netherlands *WLZ*, US Medicaid spend-down,
NHS-type social care) materially reduce out-of-pocket cost in several places, so the
modeled figure is conservative for those.

| Location | Annual private LTC (USD) | Basis |
| --- | --- | --- |
| Bulgaria / Romania | $14,000 | Romania ~5,100 RON/mo (CAREPATH); Bulgaria expat reports |
| Greece | $22,000 | Estimate — thin data (WHO Europe 2024; Eurocarers) |
| Portugal | $20,000 | Private *lar* (WithPortugal; ElderGuru) |
| Spain | $33,000 | Private residential €1,800–2,200/mo (LoveMoney; European Senior Care) |
| Italy | $39,000 | Private RSA €2,500–4,500/mo (Expatica; industry) |
| France | $32,000 | EHPAD 2024 avg €2,418/mo (CNSA via Conseil Dépendance) |
| Austria | $46,000 | Pflegeheim €2,500–5,000/mo (Noracares; oesterreich.gv.at). *Pflegegeld offsets.* |
| Netherlands | $54,000 | Private-sector residential (ParticuliereWoonzorg). *WLZ co-pay far lower (~$38k max).* |
| US — low-cost (WV/OK/MS) | $105,000 | CareScout 2024/2025 state medians |
| US — Texas / Florida | $112,000 | CareScout 2024/2025 (TX ~$85k, FL ~$139k) |
| US — national average | $129,000 | CareScout 2025 national median ($129,575) |
| Bahamas | $60,000 | Estimate — no published survey (MoH facilities; cost-of-living context) |
| US — California | $182,000 | CareScout 2025 ($182,135) |
| US — Hawaii / NYC | $197,000 | CareScout 2025 (HI ~$197k; NY ~$201k) |

**Key sources.** US: CareScout (formerly Genworth) 2024/2025 Cost of Care Survey —
<https://www.carescout.com/cost-of-care> and Genworth investor press releases
(<https://investor.genworth.com/news-events/press-releases>). Europe: WHO Europe
*State of long-term care in Greece* (2024); France CNSA via
<https://www.conseildependance.fr/ehpad-un-tarif-mensuel-moyen-de-2418-e-en-2024/>;
Austria <https://www.oesterreich.gv.at/en/themen/pflege/2/Seite.360542>; Netherlands
<https://particulierewoonzorg.nl/kosten-particuliere-woonzorg/>; Portugal
<https://withportugal.com/en/blog/lares-de-idosos>. Full per-location source list and
method notes: `docs/archive/audit-ltc-research.md`.

**Caveats.** Greece and the Bahamas are low-confidence estimates. Figures are private-pay
and pre-subsidy. The model applies LTC as one episode (default 3 years from the older
spouse's age 80) added to spending need; ~70% of 65-year-olds need some LTC (US HHS/SSA
actuarial guidance).

## 18. Income Tax by Location (State & Foreign)

A US citizen owes **US federal** income tax everywhere (always modeled). On top of that, the model applies a single **additional effective rate** on taxable income, defaulting to the selected location (overrideable in Advanced):

- **US states (location presets):** the table below is a rough effective rate for a *group* of states used by the location presets. When a specific state is picked, its income tax is instead read from a table computed with **[PolicyEngine US](https://pypi.org/project/policyengine-us/)** (an open-source tax model; version and run date are stored with each state's figures). Those figures are estimates, not the states' own worksheets: see `docs/data/formulas.md` ("State tax, or tax where you live abroad") and `test/oracles/state-tax/README.md`. The Colorado rule for Social Security was checked against the **[Colorado Department of Revenue — Income Tax Topics: Social Security, Pensions and Annuities](https://tax.colorado.gov/sites/tax/files/documents/ITT_Social_Security_Pensions_and_Annuities_Jan_2025.pdf)** **(primary)**.
- **Foreign:** the *net-of-treaty/Foreign-Tax-Credit* additional burden. The FTC (IRS Form 1116) and tax treaties mean a US citizen abroad effectively pays the **higher** of US vs. local tax, **not both** — so treaty-favorable regimes land near 0 additional, and only locations whose effective rate on pension income exceeds the US federal rate carry a positive additional rate.

| Location | Additional rate beyond US federal | Basis |
| --- | --- | --- |
| US — Texas / Florida | 0% | No state income tax |
| US — low-cost (WV/OK/MS) | 2% | Low effective state rate; pension exemptions common |
| US — national average | 3% | Representative state rate; SS exempt |
| US — California | 6.5% | Taxes pension/IRA fully (SS exempt) |
| US — Hawaii / NYC | 8% | HI taxes some pensions; NY/NYC high |
| Bulgaria / Romania | 0% | Flat 10% local ≤ US effective → absorbed by FTC |
| Greece | 0% | 7% flat foreign-pension regime ≤ US → absorbed by FTC |
| Italy | 0% | 7% southern flat regime ≤ US → absorbed by FTC |
| France | 0% | US–France treaty assigns US-source pensions to the US |
| Portugal | 3% | NHR closed (Apr 2025); IFICI excludes retirees — progressive rates, partly offset by FTC (low confidence) |
| Spain | 4% | Worldwide taxation above US effective |
| Austria | 5% | Worldwide taxation (~37–40% on pension) above US |
| Netherlands | 8% | Box system; effective rate well above US |
| Bahamas | 0% | No income tax |

**Treaty & FTC mechanics.** US citizens are taxed on worldwide income regardless of residence, but the Foreign Tax Credit (Form 1116) credits foreign income tax against US liability, and treaties allocate taxing rights — together preventing double taxation. The practical result for retirement income is "pay the higher of the two," which is why most foreign additional rates above are 0. Per-location sources and method notes: `docs/archive/audit-tax-research.md`. **Caveats:** these are single-rate effective simplifications (not marginal); cross-border tax is highly fact-specific — confirm with a qualified cross-border professional. Key sources: IRS FTC/Form 1116 (<https://www.irs.gov/individuals/international-taxpayers/foreign-tax-credit>), PwC Worldwide Tax Summaries (<https://taxsummaries.pwc.com/>), and per-country guides listed in `docs/archive/audit-tax-research.md`.

## 19. Wave 3 Engine-Depth Sources

Sources added for the five Wave 3 features: multi-vehicle contributions, three-bucket model, surplus reinvest, glidepath, and Guyton-Klinger guardrails. The Austria net-of-treaty rate update (T7) uses the existing cross-border sources from Section 14.

### Contribution Limits (A1/A2)

- **[IRS — 401(k) limit increases to $24,500 for 2026; IRA to $7,500](https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500)** **(primary)** (`SOURCES.irsContrib2026`) — 2026 employee contribution limits for 401(k)/403(b) ($24,500 base; $32,500 with the age-50+ catch-up; $35,750 with the age-60–63 super catch-up per SECURE 2.0) and IRA ($7,500 base; $8,600 with the catch-up). Also mirrors the existing Section 6 citation for RMDs.
- **[Fidelity — 401(k) catch-up contributions for high earners](https://www.fidelity.com/learning-center/personal-finance/401k-catch-up-contributions-high-earners)** (`SOURCES.fidelityCatchup`) — SECURE 2.0 super catch-up mechanics and the $35,750 age-60–63 limit cross-check; employer match interaction notes.

### 60/40 Portfolio and Glidepath Returns (Advanced)

- **[CFA Institute — Performance of the 60/40 Portfolio (2025)](https://rpc.cfainstitute.org/research/reports/2025/performance-of-the-60-40-portfolio)** (`SOURCES.cfa6040`) — Long-run real return evidence for a balanced 60/40 allocation; equity and bond component return distributions used to calibrate the glidepath return presets.
- **[Carson Group — The 60/40 Portfolio: A Historical Powerhouse or a Rate-Dependent Misinterpretation?](https://www.carsongroup.com/insights/blog/the-60-40-portfolio-a-historical-powerhouse-or-a-rate-dependent-misinterpretation/)** (`SOURCES.carson6040`) — Secondary cross-check on 60/40 historical performance; supports the ~5% real blended mean at balanced allocation.

### Guyton-Klinger Guardrails (E2)

- **[Kitces — Guyton-Klinger Guardrails: Retirement Income Rules for Risk-Based Withdrawal Rates](https://www.kitces.com/blog/guyton-klinger-guardrails-retirement-income-rules-risk-based/)** (`SOURCES.kitcesGuardrails`) — **(primary methodology source)** — The original Guyton-Klinger decision rules: ±20% prosperity/capital-preservation bands with 10% spending adjustments; the ceiling/floor interaction with initial withdrawal rate; historical success rates under the rules.
- **[Morningstar — Want to Boost Your Retirement Income? Guardrails Could Help](https://www.morningstar.com/retirement/want-boost-your-retirement-income-guardrails-could-help)** (`SOURCES.morningstarGuardrails`) — Guardrail strategy in the context of the 5.7% "flexible" withdrawal rate cited in the SWR section (Section 8); confirms the ±20% / 10% parameterization as the canonical reference implementation.

### Austria Net-of-Treaty Rate (T7)

The Austria rate update (`INTL_TAX.Austria.retireRate` 0.0 → 0.05) relies on the existing cross-border sources in Section 14 (Greenback, PBMares, TaxesForExpats, PwC Worldwide Tax Summaries cited via `docs/archive/audit-tax-research.md`) and the Section 18 Income Tax by Location table (Austria row: 5% net-of-treaty, consistent with `LOCATIONS.Austria.addlTaxRate`). No new external sources are required; the change aligns the typed residence-tax path with the flat path already sourced and cited.

---

## 20. Full URL Index

> A flat, alphabetized list of every content source above, for archival and link‑checking. Asset/CDN/favicon URLs are excluded.

**Government and primary sources**

- https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill
- https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500
- https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-catch-up-contributions
- https://www.irs.gov/businesses/small-businesses-self-employed/estate-tax
- https://www.ssa.gov/oact/progdata/retirebenefit2.html
- https://www.ssa.gov/news/en/press/releases/2025-06-18.html
- https://www.ssa.gov/oact/TR/2025/
- https://www.congress.gov/crs-product/IF13045
- https://www.congress.gov/crs-product/RL34498
- https://www.congress.gov/crs-product/IF11747
- https://www.congress.gov/crs-product/R46658
- https://www.cms.gov/newsroom/fact-sheets/2026-medicare-parts-b-premiums-and-deductibles
- https://www.federalregister.gov/documents/2025/11/19/2025-20251/medicare-program-medicare-part-b-monthly-actuarial-rates-premium-rates-and-annual-deductible
- https://www.medicare.gov/basics/costs/medicare-costs
- https://www.rrb.gov/Newsroom/NewsReleases/MedicarePartBPremium
- https://www.kff.org/interactive/subsidy-calculator/
- https://www.kff.org/affordable-care-act/
- https://www.bls.gov/cex/
- https://ec.europa.eu/eurostat
- https://www.drs.wa.gov/plan/trs2/
- https://www.drs.wa.gov/plan/trs3/
- https://www.drs.wa.gov/plan/trs1/
- https://www.drs.wa.gov/plan/sers2/
- https://www.drs.wa.gov/plan/pers2/
- https://www.drs.wa.gov/plan/pers3/
- https://www.drs.wa.gov/plan/psers2/
- https://www.drs.wa.gov/choice/
- https://www.drs.wa.gov/sitemap/adminfactors/
- https://app.leg.wa.gov/wac/default.aspx?cite=415-02-320
- https://sao.wa.gov/bars-annual-filing/bars-gaap-manual/reporting/notes-financial-statements/note-x-pensions-state-sponsored-drs-plans
- https://www.usp.gv.at/en/themen/steuern-finanzen/weitere-steuern-und-abgaben/grunderwerbsteuer.html

**Tax, Social Security, and retirement (secondary)**

- https://taxfoundation.org/data/all/federal/2026-tax-brackets/
- https://www.kiplinger.com/taxes/new-tax-deduction-change-over-65
- https://www.kiplinger.com/taxes/irs-updates-capital-gains-tax-thresholds
- https://www.kiplinger.com/retirement/social-security/changes-coming-to-social-security-in-2026
- https://www.boldin.com/retirement/2026-tax-brackets-tcja-expiration/
- https://www.fidelity.com/learning-center/personal-finance/tax-brackets
- https://www.hrblock.com/tax-center/irs/tax-brackets-and-rates/what-are-the-tax-brackets/
- https://www.usbank.com/wealth-management/financial-perspectives/financial-planning/tax-brackets.html
- https://www.law.cornell.edu/wex/tax_bracket
- https://ustax.tools/tax-insights/2026-capital-gains-tax-rate-thresholds/
- https://hopkinscpa.tax/capital-gains-tax-brackets/
- https://reedcorp.tax/helpful-guides/2026-capital-gains-tax-brackets/
- https://tax47.app/blog/capital-gains-tax-rates-2026/
- https://taxcalchub.com/guides/capital-gains/capital-gains-tax-rates-2026/
- https://bipartisanpolicy.org/explainer/social-security-benefit-formula/
- https://www.benefora.org/articles/social-security-bend-points-explained
- https://www.fool.com/retirement/social-security/bend-points/
- https://epicforamerica.org/education-workforce-retirement/epic-explainer-how-is-your-social-security-benefit-calculated/
- https://jdavenportassociates.com/social-security-full-retirement-age-2026-what-it-means-for-you/
- https://www.maximizemysocialsecurity.com/blog/social-security-benefits-by-age-when-to-claim-in-2026
- https://www.greenbushfinancial.com/all-blogs/social-security-claiming-strategies-early-vs-delayed-benefits
- https://www.gobankingrates.com/retirement/social-security/social-security-recipients-will-lose-this-much-by-claiming-at-62-instead-of-70-in-2026/
- https://bipartisanpolicy.org/article/2025-social-security-trustees-report-explained/
- https://www.cbpp.org/research/social-security/what-the-2025-trustees-report-shows-about-social-security
- https://actuary.org/wp-content/uploads/2025/12/retirement-paper-SSTrustees120425.pdf
- https://nosscr.org/article/2025-oasdi-trustees-report/
- https://www.asppa-net.org/news/2026/6/social-security-depletion-date-moved-up-trustees-report/
- https://retirehub.org/silver-and-cents/2026-05-20/your-rmd-at-73-the-2026-rules-rewritten/
- https://www.instead.com/resources/blog/rmds-impact-on-tax-brackets-and-medicare-premiums
- https://www.schwab.com/learn/story/what-to-know-about-catch-up-contributions
- https://www.merceradvisors.com/retirement/2026-retirement-plan-contribution-limits-and-catch-up-rules/
- https://www.morningstar.com/retirement/whats-safe-retirement-withdrawal-rate-2026
- https://www.morningstar.com/retirement/heres-what-your-retirement-spending-rate-should-be-2026
- https://www.morningstar.com/retirement/morningstars-retirement-income-research-finding-your-safe-withdrawal-rate
- https://www.fa-mag.com/news/morningstar-safe-retirement-withdrawal-rate-for-2026-is-3-9-85940.html
- https://www.boldin.com/retirement/safe-withdrawal-rate-morningstar/
- https://keilfp.com/blogpodcast/morningstar-safe-withdrawal-rate/
- https://www.fool.com/retirement/2025/12/10/is-4-a-safe-withdrawal-rate-in-2026-heres
- https://www.medicarerights.org/medicare-watch/2025/11/20/2026-medicare-premiums-announced-last-weeks-of-open-enrollment

**Cost of living and retiring abroad (secondary)**

- https://worldpopulationreview.com/state-rankings/cost-of-living-index-by-state
- https://www.patriotsoftware.com/blog/accounting/average-cost-living-by-state/
- https://www.visualcapitalist.com/mapped-annual-retirement-costs-by-state/
- https://costliving.net/insights/usa-2026/
- https://www.seniorliving.org/independent-living/costs/
- https://www.aplaceformom.com/caregiver-resources/articles/cost-of-assisted-living
- https://www.numbeo.com/cost-of-living/
- https://www.numbeo.com/cost-of-living/in/Vienna
- https://www.numbeo.com/cost-of-living/in/Lisbon
- https://www.numbeo.com/cost-of-living/country_result.jsp?country=Austria
- https://wise.com/gb/cost-of-living/austria/vienna
- https://wise.com/gb/cost-of-living/portugal/lisbon
- https://www.expatica.com/at/moving/about/cost-of-living-in-austria-89352/
- https://www.instarem.com/blog/cost-of-living-in-austria/
- https://relocate.me/cost-of-living/austria
- https://relocate.me/cost-of-living/austria/vienna
- https://relocate.me/cost-of-living/portugal/lisbon
- https://www.globalcitizensolutions.com/cost-of-living-in-lisbon/
- https://www.globalcitizensolutions.com/best-places-to-retire-in-europe/
- https://www.pararius.com/expat-guide/cost-of-living-netherlands
- https://getgoldenvisa.com/best-places-to-retire-in-europe
- https://mandracchio-capital.com/cheapest-places-to-retire-in-europe/
- https://www.april-international.com/en/long-term-international-health-insurance/guide/best-countries-to-retire
- https://www.erieri.com/cost-of-living/bahamas/nassau
- https://www.expatistan.com/cost-of-living/country/bahamas
- https://livingcost.org/cost/bahamas/nassau
- https://www.salaryexpert.com/cost-of-living/bahamas/nassau
- https://www.expatexchange.com/ctryguide/6842/18/Bahamas/Cost-of-Living-in-Nassau-Cost-of-Living-in-Nassau
- https://www.kiplinger.com/taxes/retire-in-the-bahamas-with-tax-benefits
- https://www.pittpropertygroup.com/bahamas-tax-residency/
- https://www.greenbacktaxservices.com/knowledge-center/retire-abroad-tax-planning/
- https://www.greenbacktaxservices.com/knowledge-center/foreign-pensions-treatment-us-taxation/
- https://www.greenbacktaxservices.com/knowledge-center/us-expat-taxes-social-security/
- https://www.pbmares.com/us-tax-implications-of-retiring-abroad-what-you-need-to-know/
- https://www.taxesforexpats.com/articles/retirement/top-tax-friendly-countries-to-retire.html
- https://www.clearedexpat.com/guides/expat-taxes-for-retirees/
- https://www.countrytaxcalc.com/tax-guides/international/expat-retirement-tax-guide-2026/
- https://taxratesbycountry.com/tax-rates-in-austria/

**Wave 3 engine-depth (secondary)**

- https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500
- https://www.fidelity.com/learning-center/personal-finance/401k-catch-up-contributions-high-earners
- https://rpc.cfainstitute.org/research/reports/2025/performance-of-the-60-40-portfolio
- https://www.carsongroup.com/insights/blog/the-60-40-portfolio-a-historical-powerhouse-or-a-rate-dependent-misinterpretation/
- https://www.kitces.com/blog/guyton-klinger-guardrails-retirement-income-rules-risk-based/
- https://www.morningstar.com/retirement/want-boost-your-retirement-income-guardrails-could-help
- https://investsnips.com/voo-performance/
- https://www.aaii.com/fund/ticker/SWPPX
- https://portfolioslab.com/symbol/VUG
- https://www.fool.com/investing/2026/06/05/where-will-qqq-be-in-10-years/

**Inheritance — US/Texas and Austria (secondary)**

- https://www.guardianlife.com/individuals-families/life-insurance/foreign-nationals/estate-tax
- https://www.guardianlife.com/individuals-families/life-insurance/foreign-nationals/real-estate-tax
- https://taxo.com/estate-inheritance-tax-guide/
- https://millancpa.com/insights/2026-estate-tax-planning-exemptions-gifting-strategies
- https://groganlawtexas.com/blog/inheritance-tax-in-texas-what-heirs-actually-owe-in-2026/
- https://dickeylawgroup.com/blog/does-texas-have-estate-tax
- https://brighttax.com/blog/foreign-inheritance-tax/
- https://www.taxesforexpats.com/articles/real-estate/capital-gains-tax-on-foreign-property.html
- https://www.rsm.global/austria/en/insights/sector-insights/sale-transfer-austrian-real-estate
- https://harlander-partner.eu/en/inheritance-tax-in-austria-2026/
- https://harlander-partner.eu/en/inheritance-law-estate-planning/real-estate-income-tax-in-the-event-of-inheritance/
- https://www.finanz.at/en/taxes/inheritance-tax/
- https://www.ibanet.org/document?id=international-planning-estate-guides-Austria
- https://vigoimmobilien.at/en/taxes-buying-selling-real-estate-austria
- https://vienna-property.com/en/nalogi-na-nedvizhimost-v-avstrii-polnaya-instrukciya/
- https://www.kroy-immobilien.at/en/wohnen/immobilie-erben-oder-vererben-oesterreich/

---

## 21. Investment Recommendations — Curated Fund Data

Sources behind the example fund list in `data/params/investments/funds.yaml` (parameter
`invest.funds`), surfaced in the "Investments" wizard step and "Investment Recommendations"
report section. See `docs/investment-data-refresh.md` for the maintainer refresh process.

The app shows what each fund holds and what it costs. It no longer shows past returns, so
the return-figure sources that used to be listed here were removed in the December 2026
audit, along with ARCC (one company's stock, not a bond fund) and BXPE (open only to
investors who are both accredited investors and qualified purchasers). The pages below
are the ones each fund's holdings and cost were checked against on 2026-12-25.

- **[Vanguard — VOO fund profile](https://investor.vanguard.com/investment-products/etfs/profile/VOO)** — index tracked (S&P 500) and expense ratio.
- **[Morningstar — FXAIX](https://www.morningstar.com/funds/xnas/fxaix/quote)** — expense ratio (adjusted 0.015%; other pages round to 0.01% or 0.02%).
- **[Schwab Asset Management — SWPPX](https://schwabassetmanagement.com/products/SWPPX)** — index tracked (S&P 500) and expense ratio.
- **[Vanguard — BND product details](https://workplace.vanguard.com/investments/product-details/fund/0928)** — index tracked (Bloomberg U.S. Aggregate Float Adjusted) and expense ratio.
- **[Vanguard — VUG fund profile](https://investor.vanguard.com/etf/profile/portfolio/vug)** — index tracked (CRSP US Large Cap Growth). This page showed a 0.04% expense ratio as of April 2025; 2026 pages from other publishers show 0.03%, which is the figure in the registry.
- **[Invesco — QQQ](https://www.invesco.com/qqq-etf/en/home.html)** — index tracked (Nasdaq-100). The 0.18% expense ratio was read from third-party fund pages.

---

## 22. Non-WA Pension Systems (FERS, CalSTRS, CalPERS, Texas TRS, NYSTRS, Ohio STRS, Military)

> **December 2026 plan-by-plan check.** Every pension parameter was compared with the plan's own material on 2026-12-25. What matched, what was corrected and what could not be opened is recorded on each parameter (`data/params/pensions/*.yaml`, field `notes`) and each source record. Three things changed: Texas TRS early retirement now follows TRS's own rules (the table in TRS Rule 29.11, and 5% for each year under 62 with the Rule of 80 or 30 years) in place of a flat 5% a year below 65; STRS Ohio's service requirement is a dated schedule (32 years, then 33 from June 2035, then 34 from June 2037) that could only be read in search excerpts of the plan's pages, so it is not marked verified; and CalSTRS's 85% purchasing-power payments, which the plan does not guarantee, can be switched off in the Pension step. The CalPERS 2% at 55 chart moved: the address below ending `benefit-factors-local-misc-2-at-55` no longer opens; the current one is on the [benefit factor charts page](https://www.calpers.ca.gov/members/retirement-benefits/benefit-factor-charts).
>
> **December 2026 corrections.** Each plan's cost-of-living rule, the NYSTRS Tier 6 early-retirement rule (6.5% a year before 63) and the "does this job pay into Social Security" flags were read at the plans' own sites and now live in the parameter registry, with one source record each: see [docs/data/sources.md](data/sources.md) and `data/params/pensions/`.

Sources behind the `pensionType` formulas in `src/finance/pension.js` and their constants in
`src/retirementData.js` (FERS_*, CALSTRS_*, CALPERS_*, TX_TRS_*, NYSTRS_*, OHIO_STRS_*,
MILITARY_*), landed across the `pension-location-data` autopilot pipeline phases 0–3. Full
cited research brief, including what each system's phase-0 research could NOT source: see
`docs/research/pension-systems-data.md`.

- **[OPM — FERS Computation](https://www.opm.gov/retirement-center/fers-information/computation/)** **(primary)** — 1%/1.1% multiplier, High-3 definition.
- **[OPM — FERS Eligibility](https://www.opm.gov/retirement-center/fers-information/eligibility/)** **(primary)** — MRA-by-birth-year table, immediate-retirement paths.
- **[CalSTRS — The Age Factor (PDF)](https://www.calstrs.com/files/27c793b44/theagefactor.pdf)** **(primary)** — 2%-at-60 and 2%-at-62 (PEPRA) age-factor tables, career factor.
- **[CalSTRS Member Handbook 2025 (PDF)](https://www.calstrs.com/files/6a92c8677/MemberHandbook2025.pdf)** **(primary)** — final-compensation basis, COLA, survivor options.
- **[CalPERS — Benefit Factor Charts index](https://www.calpers.ca.gov/members/retirement-benefits/benefit-factor-charts)** **(primary)** — confirms CalPERS has no single canonical formula; representative-tier caveat.
- **[CalPERS — Local Miscellaneous 2% at 55 Benefit Factors (PDF)](https://www.calpers.ca.gov/documents/benefit-factors-local-misc-2-at-55/download?inline=)**, **[CalPERS — State Misc & Industrial 2% at 62 Benefit Factors (PDF)](https://www.calpers.ca.gov/documents/state-miscellaneous-industrial-member-2-at-62-benefit-factors-pdf/download?inline=)** **(primary)** — the two representative age-factor tables modeled.
- **[Texas TRS — Retirement Eligibility Requirements](https://trs.texas.gov/pension-benefits/active-member-resources/plan-retirement/retirement-eligibility-requirements)**, **[Texas TRS — Membership Tiers](https://trs.texas.gov/pension-benefits/know-benefits/understand-benefits/membership-tiers)** **(primary)** — 2.3% multiplier, Rule of 80, tier-dependent eligibility and reduction.
- **[Texas TRS — Benefits Tier Guide (PDF)](https://www.trs.texas.gov/TRS%20Documents/benefits-tier-guide.pdf)**, **[Texas TRS — Benefits Handbook (PDF)](https://trs.texas.gov/TRS%20Documents/benefits_handbook.pdf)**, **[TRS early-age reduction factors, 34 TAC §29.11(b), as republished by Cornell LII](https://www.law.cornell.edu/regulations/texas/34-Tex-Admin-Code-SS-29-11) (the Texas Register file this was read from, `texreg.sos.state.tx.us/fids/202302757-1.pdf`, stopped answering in December 2026; no new official address found)** **(primary)** — Tier 5 eligibility and reductions, the standard annuity example, and the early-age percentage table (47% at 55 to 93% at 64).
- **[NYSTRS — New Law Impacts Tier 6 Members](https://www.nystrs.org/about-us/press-room/news/new-law-impacts-tier-6-members/)**, **[NYSTRS — 2026 Legislation](https://www.nystrs.org/legislation/2026-legislation/)** **(primary)** — unreduced retirement at 58 with 30 years (Chapter 58 of the Laws of 2026).
- **[Washington DRS — TRS Plan 3](https://www.drs.wa.gov/plan/trs3/)** and the TRS Plan 2 page in section 9 **(primary)** — early-retirement factor tables and worked examples.
- **[Department of Defense — Military Compensation: Retirement](https://militarypay.defense.gov/pay/retirement)** **(primary)** — multipliers and the cost-of-living rule for Final Pay, High-36, BRS and REDUX.
- **[NYSTRS Tier 6 Overview (PDF)](https://www.nystrs.org/getmedia/be2ff65e-2f8e-4e5d-8b66-cc14a4e3ac11/tier_6.pdf)** **(primary)** — tiered pension factor, unreduced age.
- **[NYSTRS — Cost-of-Living Adjustment, Wayback-archived](https://web.archive.org/web/20251116205005/https://www.nystrs.org/retirees/cost-of-living-adjustment/)** — COLA formula (nystrs.org blocks live automated access).
- **[STRS Ohio — Eligibility Requirements](https://www.strsoh.org/during-your-career/eligibility-requirements.html)**, **[STRS Ohio: Plan Summary (PDF)](https://www.strsoh.org/_pdfs/20-101.pdf)** **(primary)** — 2.2% multiplier, unreduced-only eligibility (no published early-reduction table — not modeled, see pension.js `ohioStrsPensionAnnual`).
- **[Army — Retired Pay Benefit Fact Sheet](https://myarmybenefits.us.army.mil/Benefit-Library/Federal-Benefits/Retired-Pay?serv=122)**, **[Army — Blended Retirement System](https://myarmybenefits.us.army.mil/Benefit-Library/Federal-Benefits/Blended-Retirement-System?serv=122)** **(primary)** — Legacy High-3 and BRS formulas, the hard 20-year vesting cliff (militarypay.defense.gov/dfas.mil block automated access; the Army's benefits portal is the alternate official source used).

---

## 23. New International Locations — Latin America, Southeast Asia, Oceania, Africa

Sources behind the 13 `LOCATIONS`/`INTL_TAX` entries landed across the `pension-location-data`
autopilot pipeline phases 4-6 (Mexico, Panama, Costa Rica, Thailand, Vietnam, Malaysia,
Philippines, Australia, Uruguay, South Africa, Colombia, New Zealand, Japan). Full cited
research brief, including cost-basket bases, exchange rates, and what could NOT be
portal-verified: see `docs/research/location-cost-of-living-data.md`. Refresh process:
`docs/location-data-refresh.md`.

- **[Mexperience — Financial Criteria for Residency](https://www.mexperience.com/financial-criteria-for-residency-in-mexico/)**, **[Taxes for Expats — Mexico](https://www.taxesforexpats.com/country-guides/mexico/us-tax-preparation-in-mexico.html)** — Residente Temporal visa thresholds, IRA/401(k) treaty ambiguity.
- **[Global Citizen Solutions — Pensionado Visa Panama](https://www.globalcitizensolutions.com/pensionado-visa-panama/)**, **[Country Tax Calc — Panama Tax Guide](https://www.countrytaxcalc.com/tax-guides/usa/moving-to-panama-tax-guide-2026/)** — territorial tax exemption, Pensionado visa terms.
- **[Fragomen — Costa Rica Retirement Visa](https://www.fragomen.com/insights/costa-rica-retirement-visa-pensionado.html)**, **[Country Tax Calc — Costa Rica Tax Guide](https://www.countrytaxcalc.com/tax-guides/usa/moving-to-costa-rica-tax-guide-2026/)** — territorial tax exemption, Pensionado visa terms.
- **[ExpatTax Thailand — Assessable Foreign-Sourced Income](https://www.expattaxthailand.com/understanding-assessable-foreign-sourced-income-in-thailand/)** — remittance-basis taxation (Por.161/2566), the closed-loophole rule.
- **[Taxes for Expats — Retire in Vietnam](https://www.taxesforexpats.com/country-guides/vietnam/retire-in-vietnam.html)** — worldwide taxation, no US-Vietnam tax treaty.
- **[Melbourne Capital Group — New MM2H Rules](https://www.melbournecapitalgroup.com/post/new-mm2h-rules-june-2024-key-changes-and-comparisons)** — Malaysia's MM2H visa tiers, individual foreign-source-income exemption.
- **[PRA — SRRVisa](https://pra.gov.ph/SRRVisa)** **(primary)** — Philippines SRRV retiree visa terms, portal-verified.
- **[Taxes for Expats — Retire in Australia](https://www.taxesforexpats.com/country-guides/australia/retire-in-australia.html)**, **[Aged Care Decisions — Nursing Home Cost Australia](https://agedcaredecisions.com.au/how-much-does-a-nursing-home-cost-in-australia/)** — worldwide taxation, the no-general-retirement-visa product-honesty flag.
- **[Global Citizen Solutions — Uruguay Independent Means Visa](https://www.globalcitizensolutions.com/independent-means-visa-uruguay/)** **(primary)** — visa terms, portal-verified.
- **[SA Consulate New York — Retired Person's Visa](https://www.southafrica-newyork.net/retired-persons-visa/)** **(primary)**, **[KPMG — Flash Alert 2025-169](https://kpmg.com/xx/en/our-insights/gms-flash-alert/flash-alert-2025-169.html)** — Retired Person's Visa income threshold, 2025 foreign-pension-exemption removal.
- **[PwC — Colombia Income Determination](https://taxsummaries.pwc.com/colombia/individual/income-determination)** — Law 2381 of 2024 foreign-pension exemption.
- **[Immigration NZ — Temporary Retirement Visitor Visa](https://www.immigration.govt.nz/visas/temporary-retirement-visitor-visa/)** **(primary)**, **[IRD — Tax-Exempt Overseas Pensions](https://www.ird.govt.nz/income-tax/income-tax-for-individuals/adjust-your-income/types-of-income/tax-exempt-overseas-pensions)** — the high-barrier investor-visa product-honesty flag, 4-year transitional tax exemption.
- **[Taxes for Expats — US-Japan Tax Treaty](https://www.taxesforexpats.com/country-guides/japan/us-japan-tax-treaty.html)**, **[Japan Finance Wiki — 401(k)s and IRAs Under Tax Treaty](https://wiki.japanfinance.org/countries/us/401ks-and-iras-under-tax-treaty/)**, **[Migaku — Retirement Visa Options in Japan](https://migaku.com/blog/language-fun/retirement-visa-options-in-japan-whats-actually-available)** — no US-recognized tax-deferred IRA/401(k) status, no dedicated retirement visa (the strongest product-honesty flag in this dataset).
- **[Numbeo](https://www.numbeo.com/cost-of-living/)** — the cost-basket source (rent/groceries/utilities/transport/dining/entertainment/misc) for every major city cited in `docs/research/location-cost-of-living-data.md`; per-city URLs are in that document, not repeated here.

---

*Compiled for the current build of the calculator. Cost‑of‑living and tax figures are planning estimates aggregated from the sources above; confirm Social Security with your SSA statement, the pension with a Washington DRS estimate, and all cross‑border tax questions with a qualified specialist before acting.*
