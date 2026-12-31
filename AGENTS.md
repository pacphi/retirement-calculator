# retirement-calculator

## What this is

"Nest & Next" is a React retirement planning tool for a U.S. household. Tagline: "This is about your money, your home, and what comes next." It projects annual cash flow to age 95, including Social Security, a pension (eight public systems or one the user enters), portfolio withdrawals, healthcare before and after 65, inherited real estate, federal tax, and location-based cost of living.

The app is still planning-grade, not advice-grade. Keep the in-app disclaimer and source links visible.

## Current structure

- `RetirementCalculator.jsx` - React UI and chart/table rendering.
- `src/components/theme.js` - the only source of UI color. Light and dark palettes live as CSS variables (`THEME_CSS`); every exported color is a `var(--…)` reference, so never concatenate hex alpha onto them — use the `tint()` helper instead. The header toggle stamps `data-theme` on `<html>`; the default follows `prefers-color-scheme`, and print always forces light. Categorical series colors are entity-fixed (salary blue, pension aqua, Social Security yellow/green, portfolio withdrawal violet, rental orange) and validated for colorblind separation in both modes.
- `data/` - the parameter registry: every sourced number (`data/params/**/*.yaml`) and every source or API it comes from (`data/sources/*.yaml`, each with its review prompt). `data/README.md` is the maintainer guide. Built to `src/data/params.generated.json` by `pnpm data:build`; never edit the built file.
- `src/data/registry.js` - the resolver: `param(id, year)` returns the value in effect, `paramMeta(id)` its source, tier and review date.
- `src/retirementData.js` - the names the app imports; every sourced value is read from the registry. UI defaults (travel, life events, housing) still live here.
- `tools/registry/` - build, validation, generated docs (`docs/data/`), and the staleness report.
- `tools/refresh/` - the data refresh: fetch jobs that only propose values (`jobs/`), the runner that checks and writes them (`run.mjs`, rules in `lib.mjs`), the change report (`delta.mjs`), the effect on sample households (`impact.mjs`), the page watch (`watch.mjs`), and the key loader (`secrets.mjs`). Runbook: `docs/data-operations.md`.
- `data/formulas/` - one record per calculation (statement, code exports, parameters, simplifications, referee); checked by the registry build and published as `docs/data/formulas.md`.
- `tools/oracles/` - scripts that ask outside calculators for answers. `policyengine_state.py` computes the state income tax tables (settings in `state_tax_grid.yaml`) and saves one answer file per tax year (`test/oracles/state-tax/model-output.<year>.json`); `state_tax_to_registry.mjs` (`pnpm data:state-tax`) turns all of them into the generated state files. The other scripts produce referee test vectors under `test/oracles/`; the two federal ones read the tax year from `base_year`.
- `src/components/provenance/` - what the user sees about the data: the "Data version" line (`DataAsOf`), the "where this number comes from" control (`WhereFrom`), the estimate / assumption / placeholder label (`TrustBadge`), the stale-data notice (`StaleBanner`), and the report's "Sources" and "Assumptions and estimates in this plan" lists (`SourcesAndAssumptions`, driven by `planParamIds(s)`). The only place the app reads the clock is `today.js`: `currentDateISO()` for the stale-data check and `currentTimestampISO()` for the time a profile was saved (both return a fixed value built from the data release date under test).
- `src/profiles/` - saved profiles. `builtin.js` holds the two built-in households: the **Example household** the app opens on (its pay and savings are published medians read from the registry, `data/params/model/example-household.yaml`; its other figures are plain choices recorded there as our assumption) and the **sample** couple retiring abroad. `profileFile.js` is the pure part (the profile file format, the check every loaded plan goes through, the data-version notice); `storage.js` is the device store (browser `localStorage` under one key, guarded so the app still runs when storage is refused); `useProfiles.js` and `ProfileControl.jsx` are the header control and its in-page dialogs. Nothing is sent anywhere.
- `src/defaultPlan.js` - the sample household (`DEFAULT_PLAN` / `makeDefaultPlan`, also exported as `SAMPLE_ABROAD_PLAN` / `makeSampleAbroadPlan`). It is no longer what the app opens on, but every engine golden test is pinned to it, and it is the list of fields a saved plan may hold: every new plan field needs a starting value here. Its dates are counted from the base year (`TAX_YEAR + n`), like its ages, so a base-year roll alone moves no pinned result.
- `src/calculatorCore.js` - pure calculation engine.
- `src/investmentData.js` - curated, source-cited investment fund dataset (no runtime network calls); refresh process in `docs/investment-data-refresh.md`.
- `src/investmentAdvisor.js` - pure fund-recommendation logic (phase derivation, allocation, per-account split).
- `src/calculatorCore.test.js` - deterministic formula and simulation tests.
- `RetirementCalculator.test.jsx` - user-facing UI checks with React Testing Library.
- `test/` - test setup (`setup.js`), the frozen data fixture, live-data checks (`test/data/`), referee test cases (`test/oracles/`), and the speed guard (`test/work/`).
- `docs/` - product, logic, source, and audit documentation.

## Wording rules

- Say what a number is: a rule set by law, an official figure, a plan rule, an estimate, or our assumption. Use `TrustBadge` / `WhereFrom` instead of typing a source or a figure into UI text.
- Published facts quoted in UI text (long-term care odds, the marketplace income limit) live in the registry (`data/params/us/health-facts.yaml`) and are read with `param()`; do not type them into components.
- Planner's notes are built from the user's answers (`buildPlannerNotes` in `src/components/provenance/plannerNotes.js`); a note appears only when its condition is true for the plan.
- The model does not yet tax withdrawals from the taxable account. The one sentence that says so is `TAXABLE_ACCOUNT_NOTE` in `src/components/provenance/facts.jsx`; update it there when that changes.
- The household on screen at first is an example. Say so (`ProfileNote`), and do not write UI text that assumes one particular household ("her pension", "your Texas home"); build such text from the plan.
- Call the features what they are: "simple guardrails" (not Guyton-Klinger) and "spending that eases with age" (not the Blanchett equation).

## Calculation rules

- Use one federal tax engine for both annual depletion and headline income.
- Treat spending needs as after-tax spending.
- Spending need defaults to income × targetPct (+ pre-65 healthcare bump). An opt-in "location" basis instead derives it from the selected location's cost-of-living basket × lifestyle %, with healthcare applied by age and a single/survivor scale (`SINGLE_COST_FACTOR`). One location applies for the whole horizon — relocation is not modeled.
- Apply age-65 deductions only to filers who are actually 65+ in the modeled year. The temporary $6,000 senior deduction phases out per eligible person (each person's $6,000 loses 6% of income over the start), not once on the couple's total.
- The engine works in today's dollars. A dollar figure the law does not index (registry `indexation: none`: the Social Security tax lines, the senior deduction and its phase-out start) shrinks by inflation each simulated year. `tax.js` reads the indexation from the registry (`realFactorFor`); never hard-code which figures erode. Callers that pass no year or no inflation get today's lines.
- A pension is flat in today's dollars only if its plan pays a full cost-of-living adjustment. Each plan's rule is a registry record (`pension.<system>.cola`, exposed as `PENSION_COLA`) applied by `pensionRealFactor()` from the first payment. The generic pension uses the yearly increase the user enters. Never treat a pension as inflation-proof without a sourced rule.
- A plan may pay a protection it does not guarantee (today only CalSTRS's 85% purchasing-power payments). It is counted by default and labeled; `calstrsFloorOn: false` shows the plan without it (`pensionColaRule(type, { unguaranteedFloor })`).
- Texas TRS is modeled for Tier 5 only, by TRS's own rules: full at 65 with five years or at 62 with the Rule of 80; 5% off for each year under 62 with the Rule of 80 or 30 years; otherwise TRS's early-age table (`pension.tx-trs.early_age_table`). Do not bring back a flat per-year cut below 65.
- STRS Ohio's service requirement for an unreduced pension is a dated schedule in the registry, looked up by the year the pension starts (`ohioStrsLongServiceYears(year)`). It could not be read on the plan's live pages, so it stays `last_verified: null` until someone reads it there.
- A pension parameter is marked verified only when it was compared with the plan's own page; `notes` says which page, and what the app leaves out.
- A spousal Social Security benefit starts at the later of the spouse's own claim and the higher earner's claim.
- The income-based Social Security estimate is $0 for a job that does not pay into Social Security (`ssJobCovered`; CalSTRS, Texas TRS and STRS Ohio start at "no"). A statement figure is always used as entered.
- Social Security funding scenarios read the Trustees figures from the registry: `trustees` (combined funds) and `oasi` (retirement fund alone). Do not type a payable share or a year into UI text.
- State income tax comes from tables computed with PolicyEngine US, not from code or hand-set rates. Each state filled from the model has a generated file (`data/params/us/states/<xx>.yaml`, `basis: "model"`); `stateTaxFromTable()` in `src/finance/residenceTax.js` reads between the table's points using the household's filing status, each person's age, and its income by kind (wages, state or local pension, federal pension, military pay, private pension, pre-tax withdrawals, other). Never edit a state file or type a state rate: change `tools/oracles/state_tax_grid.yaml`, re-run `tools/oracles/policyengine_state.py`, then `pnpm data:state-tax`. A state has one dated table per tax year the model filled it; a state not filled for the newest year keeps its last table (`carried` in `us.state.tax_model`), and `modelCreditLine()` says which year is on screen. A model profile is used in working years too. States the model was not used for keep a hand-set flat rate (`basis: "curated"`, in `data/params/us/state-tax.yaml`) or are not offered (`US_STATES_WITHOUT_PROFILE`). Every state figure is an estimate and is shown with the estimate badge and the model's name and version. Do not label a state as taxing or not taxing Social Security; show what Social Security adds for the example households (`socialSecurityAdds`).
- Rental income is part of the state or foreign residence tax base; for a model-computed state, realized gains from the taxable account are too (both read from the "other income" table). A hand-set profile may exempt Social Security from a given age (`ssExemptFromAge`).
- Property tax rates are a separate, unverified list for 15 states (`us.state.property_tax_rates`); `propertyTaxRate` is null elsewhere and the app says none is counted.
- Prefer SSA statement inputs for Social Security. The income-based PIA estimate is only a fallback.
- Spousal Social Security benefits cap at 50% of the worker PIA at FRA and do not receive delayed retirement credits.
- Use current WA DRS early-retirement factors and service-year eligibility guards.
- A DRS survivor election is never free: electing a survivor percentage applies the published TRS 2/3 joint-and-survivor factor (member−beneficiary age difference, `DRS_SURVIVOR_FACTORS`) to the benefit from day one; the survivor receives the elected share of the reduced benefit; the benefit pops back to single life if the beneficiary dies first; and a vested member's pre-retirement death pays the RCW 41.32.895 survivor annuity regardless of the election.
- Keep rental income separate from guaranteed lifetime benefits.
- Returns: each preset is a stock share times the published US record (stocks 6.6%, bonds 1.6% a year above inflation, 1900–2025) and carries the yearly swing measured for that mix; both live in the registry and are labeled assumptions. A yearly investment cost (`annualFee`, default from `model.fees.yearly_default`) comes off every return path in one place, `yearReturn()` in `src/finance/seams.js`.
- Health and long-term care costs rise faster than prices by `healthCostGrowth` (default `model.health.extra_cost_growth`), compounding from the base year (`healthCostFactor`). On the income basis only the growth above today's level is added on top of the target.
- Taxable account: the engine tracks its cost basis (starting share from `taxableBasisShare`, default `model.tax.taxable_basis_share`; contributions, sale proceeds and reinvested surplus add to it) and taxes the growth part of each withdrawal as a long-term capital gain at the 0/15/20% rates, stacked on ordinary income and counted in the Social Security test. The headline uses the same gain share as the rows. Not modeled: yearly tax on dividends and interest, the 3.8% surtax, state tax on gains.
- Required withdrawals are figured per person: each person's share of the pre-tax pool (`pretaxShareA`, default by pay) uses that person's own age and starting age.
- Contribution limits belong to a person and an account type (traditional + Roth share one limit); the Roth IRA income test is applied. In simple mode savings follow each working spouse's share of pay.
- The headline withdrawal rate comes from `resolveWithdrawalRate()`: a research estimate matched to the plan's length unless the user enters their own; the flexible-spending figure only with guardrails on.
- The what-if (Monte Carlo) result is always shown with its sampling range and described as a share of made-up futures, never as a bare probability.
- Any new default that is a choice goes in the registry as a tier D parameter with a rationale, and the UI shows a trust badge next to it. Do not add a default as a literal in code.
- `test/literals/literals.test.js` fails when `src/finance` gains a number that is not on its allow-list. A rule figure that cannot go in the registry yet is named in `src/finance/ruleConstants.js` and listed in `docs/constants-in-code.md`; nowhere else.
- Monthly views are an honest per-month rate (the year's annual figure ÷ 12); the engine has no intra-year timing, so genuinely one-time items (home sale, first RMD, age-65, survivor) are flagged as year milestones, not placed in a month. Derivation lives in `src/finance/breakdown.js` and is unit-tested; chart layout is not.
- Investment recommendations derive phase from existing ages, not a separate input: `accumulation` while both spouses are below their stop-working age, `decumulation` once both are at/above it, `both` (shown side-by-side) during the retirement-transition year one spouse crosses before the other. Each risk tier × phase maps to a target equity/bond split (`ALLOCATION_SPLIT` in `src/investmentData.js`); some funds are phase-specific (e.g. growth/tech funds are accumulation-only), so the fund list itself changes between phases, not just the weights. Accredited-only funds (`accreditedOnly: true`) are filtered in exactly one place, `recommendFunds()` in `src/investmentAdvisor.js`, and never render unless the user checks the accreditation box on the Investments step; the curated list has no such fund today, so that box stays hidden (`hasAccreditedOnlyFunds()`). Funds that track the same index share an `indexGroup` and are shown as one row with the others listed as alternatives; `coreWeight` sets each row's share of its asset class. The fund table shows what a fund holds and what it costs, never past returns.

## Test strategy

The test suite follows the current Vitest and Testing Library guidance:

- Pure financial logic is tested directly in `src/calculatorCore.test.js`.
- UI behavior is tested through accessible labels, links, and buttons, not component internals.
- Tests should remain deterministic: no dates, randomness, storage, live network calls, or dependency on chart layout.
- Name a simulated calendar year relative to the base year (`TAX_YEAR + n`), never as a literal, unless the year is fixed by law (the 2028 end of the senior deduction). A test that pins a base-year figure says which year's it is. The roll-over steps are in `docs/data-operations.md` ("Rolling to a new year").
- A test must not depend on which values are in the live `data/` folder. The refresh workflow writes new values and then runs `pnpm test` in the same job, so such a test fails the refresh itself. Compare a recording with the frozen fixture, with another recording, or with a pinned copy of `data/` (`tools/refresh/jobs/rehearsal.test.js` shows how).
- Profiles are the one feature that stores anything, so storage is passed in: `RetirementCalculator` takes `profileStorage`, `now` and `download` props, and under test the default store is a fresh in-memory one (`defaultProfileStorage()`), never the real `localStorage`. Profile tests pass `createMemoryStorage()` and a fixed `now`.
- Speed is guarded by counting work, never by a clock: `test/work/workBudget.test.js` counts registry lookups and federal tax calculations per simulated year against `test/work/budget.js`, and requires that the engine makes no provenance lookup (`paramMeta`, `provenance`). Do not add a wall-clock limit to a test. `pnpm bench` prints timings for a person. See `docs/performance.md`.
- `test/setup.js` empties every `<style>` before unmounting (`test/emptyStyles.js`): jsdom keeps the rules of unmounted pages and role queries slow down as they pile up. Keep that order, and do not give a slow test a longer time limit; find what it is waiting for.
- `RetirementCalculator.test.jsx` renders the app on the built-in sample (`initialProfileId="sample-abroad"`) because that household exercises the most features; `src/profiles/profiles.ui.test.jsx` covers the Example household the app really opens on and everything about saving, switching, exporting and importing.

Run:

```bash
pnpm test        # logic, against frozen data
pnpm test:data   # live data: schema, bounds, engine invariants
pnpm bench       # engine timings on this machine (prints only)
```

## Maintenance

When changing formulas, update the matching tests and docs.

When updating a number, edit its YAML under `data/params/` (add a new dated line; do not overwrite history), then run `pnpm data:build` and `pnpm data:docs`. Follow the rules in `data/README.md`:

- Never enter a number that was not read at its source. If it cannot be verified, leave `last_verified: null`.
- A value presented as law, an official figure or a plan rule must name a source. A choice or an estimate must carry a `rationale`. The build enforces both.
- Logic tests run against the frozen fixture `test/fixtures/params.frozen.json`; `pnpm test:data` checks the live data. Re-freeze (`pnpm data:freeze`) only in the same change that re-baselines golden tests.
