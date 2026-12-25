# Numbers still written in code

Every sourced number is meant to live in the registry (`data/params`), where it
has a source or a rationale, a review date and a line in
[docs/data/parameters.md](data/parameters.md). This page lists the numbers that
are still written in the engine's code (`src/finance`) on 2026-12-25, says what
each one is, and names the registry record proposed for it. It is the inventory
for issue #111.

Nothing on this page was re-read at its source when the page was written. The
values are the ones the engine already used. "Proposed id" is a suggestion; no
such record exists yet.

## How new numbers are kept out

`test/literals/literals.test.js` scans `src/finance` and fails when a file gains
a number that is not on the allow-list (`test/literals/allowed.json`). The
numbers 0, 1, 2, 12 and 100 are treated as arithmetic and ignored. One file is
exempt by design: `src/finance/ruleConstants.js`.

When the test fails, the number is one of three things:

1. **A law, a plan rule, an official figure or a choice.** Put it in the
   registry (see `data/README.md`) and read it with `param()`.
2. **A rule figure that must wait for a registry record.** Name it in
   `src/finance/ruleConstants.js` and add a row below.
3. **Plain arithmetic** (a loop limit, a rounding step). Run
   `node test/literals/write-allowed.mjs` and say why in the commit.

## 1. Rule figures gathered in `ruleConstants.js`

These are the eight items in issue #111. Each now has one name in one file, so
moving it to the registry changes one line. Behavior is unchanged: the engine
and referee tests pass as before.

| Name in code | Value | What it is | Kind | Proposed id and file |
| --- | --- | --- | --- | --- |
| `SS_EARLIEST_CLAIM_AGE` | 62 | Earliest age a retirement benefit can start | Law | `us.ss.claiming.earliest_age` in `data/params/us/social-security.yaml` |
| `SS_EARLY_FIRST_MONTHS`, `SS_WORKER_EARLY_PCT_PER_MONTH`, `SS_EARLY_PCT_PER_MONTH_BEYOND` | 36, 5/9, 5/12 | Worker's reduction for claiming early: 5/9 of 1% a month for 36 months, then 5/12 of 1% | Law | `us.ss.claiming.early_reduction` (same file) |
| `SS_DELAYED_CREDIT_PCT_PER_MONTH`, `SS_DELAYED_CREDIT_MAX_MONTHS` | 2/3, 36 | Credit for waiting: 2/3 of 1% a month, for at most 36 months | Law | `us.ss.claiming.delayed_credit` (same file) |
| `SS_SPOUSE_SHARE` | 0.5 | Spouse's benefit at full age, as a share of the worker's | Law | `us.ss.spouse.share` (same file) |
| `SS_SPOUSE_EARLY_PCT_PER_MONTH` | 25/36 | Spouse's reduction for claiming early: 25/36 of 1% a month for 36 months, then 5/12 of 1% | Law | `us.ss.spouse.early_reduction` (same file) |
| `MEDICARE_ELIGIBILITY_AGE` | 65 | Age the engine switches from before-65 to after-65 health costs | Law | `us.health.medicare.eligibility_age` in `data/params/us/health-facts.yaml` |
| `DRS_MULTIPLIER_PLAN2`, `DRS_MULTIPLIER_PLAN3` | 0.02, 0.01 | Washington DRS benefit multipliers | Plan rule | `pension.wa-drs.multiplier` in `data/params/pensions/wa-drs.yaml` |
| `FERS_UNREDUCED_PATHS`, `FERS_MRA_YEARS` | 62 with 5, 60 with 20; 30 | FERS age and service tests for an immediate pension | Plan rule | `pension.fers.eligibility` in `data/params/pensions/fers.yaml` |
| `FERS_ENHANCED_FROM` | 62 with 20 | Where the higher FERS multiplier starts | Plan rule | `pension.fers.enhanced_from` (same file) |
| `CALPERS_MIN_YEARS` | 5 | CalPERS service minimum | Plan rule | `pension.calpers.min_years` in `data/params/pensions/calpers.yaml` |
| `STRESS_EARLY_YEARS`, `STRESS_LATER_YEARS`, `STRESS_LATER_HAIRCUT` | 3, 3, 0.02 | Shape of the "bad early years" stress test | Our choice | `model.stress.early_years`, `model.stress.later_years`, `model.stress.later_haircut` in `data/params/model/assumptions.yaml` (tier D, with a rationale) |
| `DEFAULT_UPKEEP_SHARE` | 0.01 | Upkeep as a share of the home's value, when the plan gives none | Our choice | `model.housing.upkeep_share` (same file, tier D) |

Two notes for whoever moves them:

- Store the Social Security fractions as a pair, for example `[5, 9]`, not as a
  decimal. 5/9 has no exact decimal, and a rounded one would move results in the
  last digits and break the referee tests.
- A law or plan-rule record needs a source that was read. Until someone reads
  it, the record keeps `last_verified: null`.

## 2. Rule figures still written where they are used

Not part of issue #111's list, found by the scan. They are on the allow-list
today.

| Where | Numbers | What they are | Kind |
| --- | --- | --- | --- |
| `pension.js` 21 to 24, 54 to 58; `simulate.js` 318 to 323 | 65, 55, 30, 20, 10, 5 | Washington DRS: normal age, earliest age, the 30-year rule, years needed to retire early (20 in Plan 2, 10 in Plan 3), vesting (5 and 10) | Plan rule |
| `pension.js` 48 to 50 | 50, 66.67 | Washington DRS survivor options the factor table is read between | Plan rule |
| `pension.js` 124, 125, 133 | 55, 30, 5 | CalSTRS: early retirement at 50 to 54 needs 30 years; 5-year vesting; the career bonus needs 30 years | Plan rule |
| `pension.js` 237 to 239 | 20 | NYSTRS Tier 6: the formula changes at 20 years | Plan rule |
| `socialSecurity.js` 21 | 35 | Years of pay Social Security averages | Law |
| `tax.js` 93 to 102 | 0.5, 0.85 | Shares of a Social Security benefit that can be taxed | Law |
| `tax.js` 107, 108 | 65 | Age for the extra standard deduction and the senior deduction | Law |
| `contributions.js` 12 to 19 | 50, 55, 60, 63 | Ages for catch-up contributions (401(k) and IRA at 50, HSA at 55, the larger 401(k) catch-up at 60 to 63) | Law |
| `rmd.js` 4 | 1960 | Birth year from which required withdrawals start later | Law |

## 3. Choices and fall-back values in engine code

Used when a plan leaves a field empty. The same figures also appear as plan
defaults in `src/defaultPlan.js` or `src/retirementData.js`.

| Where | Numbers | What they are |
| --- | --- | --- |
| `buckets.js` 7; `contributions.js` 76 | 70, 30 | Starting split of savings: 70% pre-tax, 30% taxable |
| `plan.js` 120; `tax.js` 137 | 0.7 | Pre-tax share of a withdrawal when none is given |
| `plan.js` 57, 135, 143; `simulate.js` 247; `monteCarlo.js` 29 | 95 | Plan end age |
| `plan.js` 139, 140 | 80, 3, 15000, 15 | Long-term care start age and years; travel budget and years |
| `plan.js` 98, 159 | 2038, 20 | Year for a property with no year; relocation 20 years out |
| `plan.js` 73 | 30 | Plans longer than 30 years use the 35-year withdrawal estimate |
| `events.js` 14 | 50 | Travel spending in the slower years, as a percent |
| `housing.js` 27, 29 | 65, 57, 48 | Fall-back ages when a plan has none (the sample household's) |
| `monteCarlo.js` 63 to 106 | 0.1, 0.5, 0.9 | The 10th, 50th and 90th percentiles reported |
| `monteCarlo.js` 90 | 1.96 | Width of the sampling range (95%) |

Outside `src/finance`, for completeness: `src/retirementData.js` still holds the
travel, life-event and one-time-event presets, the what-if run's 1,000 paths and
seed, and the comfort tiers (0.8, 1.15, 1.7, 2.6 times the cost of living). The
comfort tiers also carry four color values, although `src/components/theme.js`
is meant to be the only source of color.

## 4. Plain code, not rules

| Where | Numbers | What they are |
| --- | --- | --- |
| `headroom.js` 34 to 41; `simulate.js` 222 | 200000, 28, 32 | Search range and number of halving steps in the two solvers |
| `accumulation.js` 30; `pension.js` 191 | 1e-9 | Guards against dividing by zero and rounding at a month edge |
| `plan.js` 40, 142, 209; `simulate.js` 243 | 9999 | "Never" as a year |
| `plan.js` 114 | 10 | Position in the place list used when a plan names no place |
| `housing.js` 22 | 2000 | Tells a calendar year from a count of years |
| `contributions.js` 50; `rmd.js` 36 | 0.5 | Half each, when there is no pay to split by |
