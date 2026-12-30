# Nest & Next 🪺

**This is about your money, your home, and what comes next.**

> _Nest egg + what's next._ A retirement plan you can actually check — year by year, place by place.

[![CI](https://github.com/pacphi/retirement-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/pacphi/retirement-calculator/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/pacphi/retirement-calculator/actions/workflows/deploy.yml/badge.svg)](https://github.com/pacphi/retirement-calculator/actions/workflows/deploy.yml)
[![Release](https://github.com/pacphi/retirement-calculator/actions/workflows/release.yml/badge.svg)](https://github.com/pacphi/retirement-calculator/actions/workflows/release.yml)
[![GitHub release](https://img.shields.io/github/release/pacphi/retirement-calculator.svg)](https://github.com/pacphi/retirement-calculator/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

<a href="https://pacphi.github.io/retirement-calculator" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/🚀_Try_it_online-Launch_calculator-2ea44f?style=for-the-badge" alt="Try it online"></a>

Nest & Next is an **interactive retirement planning tool** that projects a U.S. household's cash flow from today to age 95 — then shows how that plan holds up across several places to live. No spreadsheets, no logins, no data leaving your browser. It opens on a labeled example household; change the numbers to your own and, if you like, save them as a profile on your device.

🔒 **Planning-grade, source-linked, and private.** Rules that come from a law, an official publication or a pension plan link to their source. Cost-of-living baskets, foreign tax rates, return presets and a number of other inputs are **estimates or assumptions**, and the app labels them as such. See [every number](docs/data/parameters.md), [every assumption and estimate](docs/data/assumptions.md) and [every source](docs/data/sources.md). The math runs entirely in your browser, and the app makes no network calls with your numbers. The only thing it stores is a profile you choose to save, and that stays in your browser's own storage on your device.

---

## 💡 Why Nest & Next?

Most retirement calculators give you one number and a leap of faith. Nest & Next shows you the **whole arc** — and the assumptions behind it.

- 📅 **Year-by-year, not a single guess** — see income and spending for every year to age 95, so you can spot the lean years before they arrive.
- 👫 **Built for two** — models Social Security for both partners, including spousal benefits, plus a pension from one of eight public systems (Washington DRS, federal FERS, CalSTRS, CalPERS, Texas TRS, NYSTRS, Ohio STRS, military) or one you enter yourself.
- 🏠 **Your home is part of the plan** — inherited real estate you can sell, rent, or live in, with the trade-offs made explicit.
- 🌍 **Where you live changes everything** — compare cost of living across 27 places side by side. The cost figures are estimates, and each one says so.
- 🧾 **Real tax math** — one federal tax engine, on the current tax year's figures, drives both projections and headline income, with age-65 deductions applied only when they actually apply.
- ⚠️ **Stress-tested** — built-in Social Security funding-cut scenarios so you can plan for the downside, not just the brochure.
- 🎲 **Odds, not just averages** — a what-if run of 1,000 made-up futures reports how often savings lasted, with its give-or-take range, and a p10/p50/p90 spread for both sustainable spending and depletion age. Risk rises with the share in stocks.
- 💸 **Costs and health care counted** — yearly investment costs come off the return, and health and long-term care costs can rise faster than prices. Both start from a sourced figure, are labeled as assumptions, and can be changed or set to zero.
- 🪣 **Three buckets** — taxable, pre-tax, and Roth accounts drawn down in the order you choose, with SECURE 2.0 required minimum distributions. Pre-tax withdrawals are taxed as income, and each person's required withdrawals start at that person's own age. The growth part of money taken from a taxable account is taxed as a long-term capital gain at the federal 0%, 15% and 20% rates. Not counted: yearly tax on its dividends and interest, the 3.8% investment-income surtax, and state or foreign tax on the gain.
- 🎚️ **Tunable strategy** — optional glidepath returns, simple spending guardrails (one band and one step size, a simpler rule than the published Guyton-Klinger method), and spending that eases with age (a straight-line stand-in for the "retirement spending smile" research, not the published equation).
- 📈 **Counts the years before, too** — pre-retirement accumulation with your contributions and employer match, not just the drawdown.
- 👤 **Profiles that stay with you** — the app opens on an **Example household** (an example to learn from, not a typical result) and also ships a fuller sample of a couple retiring abroad. Save your own plans as named profiles, switch between them, and export or import a profile as a file stamped with the data version. Saved profiles are kept in your browser on your device; nothing is sent anywhere.
- 🧭 **Guided, then printable** — a step-by-step wizard to build the plan, then a sectioned report you can read on screen or print / save to PDF.
- 🔗 **Show your work** — a "where this number comes from" control on the main figures, a label on every estimate and assumption, a list of the sources and assumptions your own plan uses, and a "data version" line on every screen and printed report.

> ⚖️ This is a planning tool, **not** financial, tax, or legal advice.

---

## 📚 Documentation

### 👤 For Users — _understand and trust the numbers_

| Doc | What you'll find |
| --- | --- |
| 🚀 [Try it online](https://pacphi.github.io/retirement-calculator) | Launch the live calculator in your browser |
| 📖 [Use Cases & Logic](docs/use-cases.md) | Every capability explained, with the formulas behind it |
| 🔍 [Sources & References](docs/sources.md) | The public sources behind each number, primary sources flagged |
| 🔢 [Every number](docs/data/parameters.md) | Each value the calculator uses, its source, and when it was last checked |
| 🧩 [Assumptions & estimates](docs/data/assumptions.md) | The numbers that are choices, not facts, and why each has its value |
| 🆚 [vs. NerdWallet](docs/vs-nerdwallet.md) | How our logic compares to NerdWallet's calculator |
| 🆚 [vs. Vanguard](docs/vs-vanguard.md) | How our logic compares to Vanguard's Retirement Income tool |

### 🛠️ For Maintainers — _build, extend, and ship_

| Doc | What you'll find |
| --- | --- |
| 📋 [Product Requirements](docs/prd.md) | Scope, requirements (FR-\*), and product intent |
| 🧮 [Use Cases & Logic](docs/use-cases.md) | Computational spec — inputs, processing, outputs, edge cases |
| 📦 [Release Process](docs/release.md) | How to cut a versioned `vX.Y.Z` release |
| 🗃️ [Data maintainer guide](data/README.md) | How the numbers are stored, how to change one safely, and the rules that keep them honest |
| 🌐 [Sources & APIs](docs/data/sources.md) | Every outside page and service the project reads, with terms and review prompts |
| 🧾 [Formulas](docs/data/formulas.md) | Each calculation in plain words: what it does, what it leaves out, and what it was checked against |
| 🔄 [Data operations](docs/data-operations.md) | The runbook: refreshing data, keys, the scheduled jobs, and rolling to a new year |
| ⏱️ [Engine speed](docs/performance.md) | How speed is watched without a clock, and how to change the limits |

---

## 🚀 Run Locally

Prerequisites: **Node ≥ 24** and **pnpm 11.29.0** (the version named in `packageManager` in `package.json`).

```bash
pnpm install
pnpm dev      # local dev server at http://127.0.0.1:5173
pnpm build    # production build → dist/
```

The live site at [pacphi.github.io/retirement-calculator](https://pacphi.github.io/retirement-calculator) is built and deployed to GitHub Pages from `main`.

## ✅ Test

```bash
pnpm test
```

Tests cover the high-risk logic: federal tax, senior deductions, Social Security spousal rules, Washington DRS early-retirement factors, Social Security cuts by year, and how long savings last after the taxes the model counts. `pnpm test` runs against a frozen copy of the data; `pnpm test:data` checks the live data. Run the full quality gate with `pnpm check`: lint, types, markdown, links, the data checks (`data:check`, `data:docs:check`, `data:state-tax:check`), then both test suites. Coverage (`pnpm test:coverage`), mutation testing (`pnpm test:mutation`), the outside-referee tests alone (`pnpm test:oracles`) and engine timings (`pnpm bench`, which prints and sets no limit) are available too.

## 🗂️ Project Layout

| Path | Role |
| --- | --- |
| `src/App.jsx` | App shell / entry point (mounts the calculator) |
| `RetirementCalculator.jsx` | Top-level UI — orchestrates the wizard and report |
| `src/calculatorCore.js` | Engine entry point (re-exports `src/finance/`) |
| `src/finance/` | Pure calculation engine — tax, Social Security, pension, buckets, RMDs, returns, guardrails, Monte Carlo |
| `src/components/` | UI atoms, charts, result sections, and wizard steps |
| `src/nav/`, `src/hooks/`, `src/report/` | Navigation, memoized derivations, and print/PDF export |
| `data/` | The parameter registry: every sourced number (`params/`) and every source (`sources/`). Start with `data/README.md` |
| `src/data/registry.js` | Reads the registry: `param(id, year)` for a value, `provenance(id)` for where it came from |
| `src/retirementData.js` | The names the app imports; each sourced value is read from the registry |
| `src/components/provenance/` | "Data as of" line, source popovers, estimate and assumption labels, stale-data notice |
| `data/formulas/` | One record per calculation: its statement, the code behind it, what it simplifies, and its referee |
| `src/profiles/` | The two built-in households, saved profiles on the device, and profile export and import |
| `tools/registry/` | Validates the data, builds it for the app, and generates `docs/data/` |
| `tools/refresh/` | The data refresh: fetch jobs, checks, the change report, the page watch, and loading keys into GitHub secrets |
| `tools/oracles/` | Scripts that ask outside calculators for answers; the state tax tables are built from one of them |
| `tools/bench/` | `pnpm bench`: engine timings for a person to read |
| `*.test.js` / `*.test.jsx` | Co-located formula, simulation, UI, and accessibility tests |
| `test/` | Test setup, the frozen data the logic tests read, the live-data checks, the referee test cases, and the work-budget speed guard |
| `docs/` | Product, logic, sources, and release notes |

---

## 📄 License

MIT © 2026 Chris Phillipson. See [LICENSE](LICENSE).

**Data credit.** The project's data refresh reads rents from HUD. This product uses the HUD User Data API but is not endorsed or certified by HUD User.
