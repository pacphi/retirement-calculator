# The data behind the calculator

Every sourced number the calculator uses lives in this folder. Code never holds
a tax bracket, a benefit rule or a cost figure; it asks the registry for it.

This page is the maintainer's guide: how the files are laid out, what each field
means, and how to change a number safely.

## The five-minute version

1. Find the number in `data/params/`. File names say what is inside
   (`us/federal-income-tax.yaml`, `pensions/nystrs.yaml`,
   `places/portugal.yaml`).
2. Add a new dated line under `values:`. Do not edit an old line unless it was
   wrong.
3. Update `last_verified` to today and move `review_by` forward.
4. Run `pnpm data:build`, then `pnpm test:data`.
5. Open a pull request. The diff is the review.

Nothing reaches the app without a change to a file in this folder and a rebuild.

## Layout

```text
data/
  meta.yaml              data version and the base year
  params/                the numbers, grouped by topic (one YAML map per file)
  sources/               one file per source: where it is, its terms, and its review prompt
  refresh-settings.yaml  the refresh's tunable choices: the automatic-merge switch words, review windows
  sample-households.yaml the app's built-in households and named variations, run before and after a change
  CHANGELOG.md           every value change: was, now, date, source, evidence
  releases/              one small snapshot per data version; the delta report compares them
  .watch/                page hashes written by the page watch (not data; safe to delete)
  formulas/              one file per calculation: what it does, what it leaves out, who referees it
  README.md              this guide
```

How refreshes run, how to add a source or a fetch job, and what to do when one
fails is in [`docs/data-operations.md`](../docs/data-operations.md).

Generated from these files (do not edit by hand):

| File                             | Made by                                | What it is                                                        |
| -------------------------------- | -------------------------------------- | ----------------------------------------------------------------- |
| `src/data/params.generated.json` | `pnpm data:build`                      | The single file the app imports                                   |
| `docs/data/parameters.md`        | `pnpm data:docs`                       | Every number, its source and review date                          |
| `docs/data/sources.md`           | `pnpm data:docs`                       | Every source and API, with terms                                  |
| `docs/data/assumptions.md`       | `pnpm data:docs`                       | Every assumption and estimate, with why                           |
| `docs/data/formulas.md`          | `pnpm data:docs`                       | "How we calculate": every formula                                 |
| `docs/data/keys.md`              | `pnpm data:docs`                       | Every key: who gives it, how to get it                            |
| `docs/data/changes.md`           | `pnpm data:docs`                       | What changed since the previous release                           |
| `docs/data/bounds.md`            | `pnpm data:docs`                       | Where each official series' bounds come from, with the arithmetic |
| `.env.data-keys.example`         | `pnpm data:secrets -- --write-example` | The key names to fill in, no values                               |

## A parameter, field by field

```yaml
us.fed.ss_benefit_tax.thresholds.married: # the id code uses to ask for this number
  label: Income lines where Social Security starts being taxed (married)
  unit: USD pair # what the value is measured in
  tier: B # how it refreshes (see "Tiers")
  confidence: law # how far to trust it (see "Confidence")
  indexation: none # how it moves with inflation (see "Indexation")
  cadence: on-law-change # how often the source changes
  next_expected: null # date the next release is due, if known
  review_by: 2027-12-31 # a person must look again by this date
  last_verified: 2026-12-25 # last time someone compared it with the source
  source:
    id: ssa.benefit-taxation # a file in data/sources/
    title: Income taxes on Social Security benefits
  notes: Fixed dollars since 1984 and 1994. Never indexed.
  values:
    1994-01-01: [32000, 44000] # effective date: value
```

| Field           | Required | Meaning                                                                                                                                                                                                                    |
| --------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id (the key)    | yes      | Lower-case words joined by dots. Never rename one without changing the code that reads it.                                                                                                                                 |
| `label`         | yes      | Plain words. This text is shown to users.                                                                                                                                                                                  |
| `unit`          | yes      | `USD`, `rate`, `share`, `age`, `year`, or a short description for tables.                                                                                                                                                  |
| `tier`          | yes      | `A`, `B`, `C` or `D`. Decides who must approve a change.                                                                                                                                                                   |
| `confidence`    | yes      | `law`, `official`, `plan-rule`, `estimate`, `assumption` or `placeholder`.                                                                                                                                                 |
| `indexation`    | yes      | `none`, `cpi`, `wage`, `statute` or `n/a`.                                                                                                                                                                                 |
| `cadence`       | yes      | `daily`, `monthly`, `quarterly`, `twice-yearly`, `yearly`, `on-law-change` or `ad-hoc`.                                                                                                                                    |
| `review_by`     | yes      | After this date the number is reported as stale.                                                                                                                                                                           |
| `values`        | yes      | A map of `YYYY-MM-DD: value`, oldest first. The app uses the last entry dated on or before the year it needs.                                                                                                              |
| `source`        | see note | `id` of a file in `data/sources/`. Optional `title` and `url` point at a more specific page.                                                                                                                               |
| `rationale`     | see note | One or two sentences on why this value was chosen.                                                                                                                                                                         |
| `last_verified` | no       | Leave `null` if nobody has compared the value with its source. Do not guess a date.                                                                                                                                        |
| `next_expected` | no       | When the publisher is due to release the next value.                                                                                                                                                                       |
| `notes`         | no       | Anything a maintainer should know, such as what is not modeled.                                                                                                                                                            |
| `bounds`        | no       | `min`, `max`, `max_change_pct`. A value outside them fails the build or blocks an automatic refresh. For a tier A number also `basis` (`derived` or `judgment`) and `why`, one sentence saying where the bounds come from. |
| `second_source` | no       | The id of a second source that must confirm this number before a fetch job may write it. See "A second source" in `docs/data-operations.md`.                                                                               |

Note on `source` and `rationale`: a value marked `law`, `official` or
`plan-rule` must have a `source`. A value marked `estimate`, `assumption` or
`placeholder` must have a `rationale`, and a tier D value must have one even
when it also cites a source. The build refuses anything else. This is how the
project keeps facts and choices apart.

### Tiers: who approves a change

| Tier | What it holds                                     | How it changes                                          | Who approves             |
| ---- | ------------------------------------------------- | ------------------------------------------------------- | ------------------------ |
| A    | Number series from stable public APIs             | A scheduled job fetches, checks bounds, opens a request | Nobody, if inside bounds |
| B    | Values a government publishes once a year         | A job or a person reads the release                     | A person                 |
| C    | Rules read from handbooks, statutes, treaties     | A person or research assistant, using the source prompt | A person, source open    |
| D    | Assumptions: choices this project made, not facts | Reviewed yearly against the written rationale           | The maintainer           |

### Confidence: how far to trust a number

| Value         | Use it when                                                                    |
| ------------- | ------------------------------------------------------------------------------ |
| `law`         | A statute or regulation sets the number.                                       |
| `official`    | A government body projects or measures it (for example the Trustees report).   |
| `plan-rule`   | A pension plan's own published rule.                                           |
| `estimate`    | Derived or approximated. Say how in `rationale`.                               |
| `assumption`  | A modeling choice. Say why in `rationale`.                                     |
| `placeholder` | A stand-in because no source was found. The app labels it. Replace when found. |

### Indexation: how a number moves with inflation

The calculator works in today's dollars. A number that rises with prices stays
flat in that view; a number fixed in law shrinks.

| Value     | Meaning                                                | In today's dollars     |
| --------- | ------------------------------------------------------ | ---------------------- |
| `cpi`     | Adjusted for inflation each year (tax brackets)        | Flat                   |
| `wage`    | Adjusted for wage growth (Social Security bend points) | Rises slowly           |
| `none`    | Fixed dollars in law (Social Security tax lines)       | Shrinks by inflation   |
| `statute` | Changes only on dates written in law                   | Follows the dated list |
| `n/a`     | Not a dollar amount, or a table that does not scale    | Flat                   |

## Value shapes worth knowing

Most values are a number or a small table. Three kinds carry a rule instead, and
the engine reads these exact field names.

**A pension's cost-of-living rule** (`pension.<system>.cola`): what happens to
the pension's buying power after it starts.

| Field                  | Used by              | Meaning                                                                                   |
| ---------------------- | -------------------- | ----------------------------------------------------------------------------------------- |
| `type`                 | all                  | `full`, `none`, `compound`, `simple`, `fers` or `user` (see below).                       |
| `summary`              | all                  | One or two plain sentences. Shown to users in the Pension step.                           |
| `cap`                  | `compound`, `simple` | The most the yearly adjustment can be (0.03 = 3%).                                        |
| `floor`                | `compound`, `simple` | The least it can be.                                                                      |
| `share`                | `compound`, `simple` | The part of inflation passed through (0.5 = half). Default 1.                             |
| `fixedRate`            | `compound`, `simple` | A fixed yearly percent that ignores inflation.                                            |
| `firstYear`            | `compound`, `simple` | Whole years after the pension starts when the first adjustment shows up. Default 1.       |
| `baseLimit`            | `simple`             | Only this many dollars of the starting benefit earn the adjustment.                       |
| `eligibility`          | `simple`             | List of `{ minAge, minYearsRetired }`. Any one being met is enough.                       |
| `purchasingPowerFloor` | `simple`             | The pension never buys less than this share of its first year. Set `null` to turn it off. |
| `startAge` and tiers   | `fers`               | No adjustment before `startAge`; then `fullUpTo`, `flatUpTo`, `flatRate`, `reduction`.    |

- `full`: keeps pace with prices. `none`: never rises.
- `compound`: each adjustment builds on the last. `simple`: each adjustment is a
  share of the _starting_ benefit, so the pension rises by the same dollars each
  year.
- `user`: the yearly increase the user types into the app.

To tune a plan, change the numbers, not the code. For example, a CalPERS agency
that contracts for a 3% adjustment is `cap: 0.03`. Anything a rule leaves out
goes in the record's `notes`.

**A job that does not pay into Social Security**
(`pension.<system>.social_security_covered`): `true` or `false`. It is only the
starting answer to a question the app asks; the user can change it. Add a record
only for a plan you have checked at the source.

**A state or country tax profile** (`us.state.<xx>.tax_profile`,
`place.<slug>.residence_tax`): `wageRate`, `retireRate`, `taxesSS`,
`pensionExclusion` (`full` or a dollar amount), `taxesTradWithdrawal`,
`propertyTaxRate`, and the optional `ssExemptFromAge` (Social Security is not
taxed for a person at or over this age).

## State tax tables

Most numbers here are typed in by a person who read them at a source. State
income tax is different: the app holds, for each state, a **table computed by a
tax model**. The files under `data/params/us/states/` are generated. Do not edit
them.

**Why a table.** No state publishes its income tax in a form an app can read.
PolicyEngine US, an open-source tax model, can compute it for any household. So
a script asks the model about a fixed set of standard households and saves the
answers. The app reads between those answers for a user's own income.

**What is in a state file** (`us.state.<xx>.tax_profile`):

| Field                    | Meaning                                                                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `basis`                  | `model` (computed) or `curated` (an older hand-set flat rate, in `us/state-tax.yaml`).                                                                                           |
| `model`                  | Model name, version, the date it was run, and the newest dated rule in the model's files for that state.                                                                         |
| `table`                  | State income tax by filing status, age band and kind of income, at each income level. One row per Social Security level. `=name` means "the same figures as that earlier block". |
| `ssLevels`               | The Social Security levels the rows stand for. `[0]` when Social Security never moves that state's tax.                                                                          |
| `examples`               | The model's exact answer for each named example household. These are the figures shown on screen.                                                                                |
| `socialSecurityAdds`     | What Social Security adds to two example households' tax. The app shows this amount, not a yes or no.                                                                            |
| `taxes65plus`            | For each kind of income: `false` only when the model charges nothing on it, alone, at every level, at 65+.                                                                       |
| `wageRate`, `retireRate` | The example worker's and the example retired couple's tax as a share of their total income. Display only.                                                                        |

The income levels, age bands, example households, and the list of states that
were **not** filled are in one shared record, `us.state.tax_model` (file
`us/state-tax-model.yaml`, also generated). Its `assumptions` list says, in
plain words, every choice the tables rest on.

**How to tune it.** Everything a maintainer can change is in one readable file,
`tools/oracles/state_tax_grid.yaml`: the tax year, the income levels, the age
bands, the kinds of income and which model inputs they set, the example
households, and which states to trust the model for. After a change:

```bash
~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_state.py   # asks the model (minutes)
pnpm data:state-tax                                                    # writes the state files, rebuilds
pnpm test                                                              # includes the accuracy check
```

The first command needs Python and the `policyengine-us` package (see the
script's header). It writes
`test/oracles/state-tax/model-output.<tax year>.json`, the model's raw answers
for the `tax_year` in the grid file. One file is kept per tax year. The second
command turns all of them into the state files: a state gets one dated table for
each year it was filled. A test fails if the files and the model output ever
disagree.

**Which states are filled.** For each state the script records the newest dated
rule in the model's own files. A state is filled only when that year is at least
`require_rule_year` (today: the tax year). States with no income tax are always
filled; the model returns zero. Any other state gets no numbers for that year.
If an earlier year filled it, it keeps that table: the app shows the table's own
tax year beside the figures, and `us.state.tax_model` lists the state under
`carried` with the reason. For 2027 that is 13 states. To accept an older state,
confirm at that state's revenue department that the law has not changed, write
the reason, date and page under `accepted_older` in the grid file, and re-run.

**What the table cannot do.** It is an estimate of an estimate. The list is in
`data/formulas/tax.residence.yaml` and on the "How we calculate" page. The
measured gap between the app's reading and the model, on 1,840 mixed-income
households, is in `test/oracles/state-tax/README.md`.

**Property tax** is separate: `us.state.property_tax_rates` in
`us/state-tax.yaml` holds an unverified rate for 15 states. Other states have
none and the app says so.

## A source, field by field

Each file in `data/sources/` describes one place numbers come from: a web page,
a file or an API. This is the record of every outside service the project
touches.

| Field            | Meaning                                                                                                                                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`             | Must match the file name. Parameters point at it.                                                                                                                                                                                                                    |
| `publisher`      | Who publishes it. Shown to users.                                                                                                                                                                                                                                    |
| `name`           | What it is called.                                                                                                                                                                                                                                                   |
| `kind`           | `api`, `web-page`, `file` or `manual`.                                                                                                                                                                                                                               |
| `url`            | The page a person would open.                                                                                                                                                                                                                                        |
| `docs`           | The API's documentation page (required for an API).                                                                                                                                                                                                                  |
| `endpoint`       | The API address the job calls (required for an API).                                                                                                                                                                                                                 |
| `auth`           | `type`: `none`, `api-key` or `token`. `env`: the name of the secret. `renewal`: how often.                                                                                                                                                                           |
| `limits`         | Rate limits, in the publisher's words.                                                                                                                                                                                                                               |
| `terms`          | Licence or terms of use.                                                                                                                                                                                                                                             |
| `attribution`    | Exact wording the publisher requires, if any. The app prints it.                                                                                                                                                                                                     |
| `tier`           | Default tier of the numbers it feeds.                                                                                                                                                                                                                                |
| `cadence`        | How often it changes.                                                                                                                                                                                                                                                |
| `release_timing` | When in the year it is published.                                                                                                                                                                                                                                    |
| `job`            | Path of the fetch job under `tools/refresh/`, or `null` when a person does the reading.                                                                                                                                                                              |
| `job_status`     | `live-tested`, `fixture-tested` or `untested`. Required when `job` is set.                                                                                                                                                                                           |
| `job_live_run`   | Required when `job_status` is `live-tested`: `date`, `run` (the address of the workflow run) and `result` (what the job did in it). Not allowed otherwise.                                                                                                           |
| `job_config`     | Settings the job reads: which series or countries to fetch and the parameter each one feeds.                                                                                                                                                                         |
| `cross_check`    | Optional, only with a `job`. A second place the same figures can be read: `what`, `url`, optionally `source` (a source id) and `tolerance_pct` with a `rationale`. The job file must then export `crossCheck()`. The runner refuses a value the two do not agree on. |
| `watch`          | Optional. `content` (the default): the weekly page watch reads the page. `manual`: a program cannot read it; a person does.                                                                                                                                          |
| `watch_reason`   | Required with `watch: manual`: what happened when a program tried, and on which date.                                                                                                                                                                                |
| `watch_url`      | Optional. The address the page watch reads when `url` is a dated page that never changes (one year's release).                                                                                                                                                       |
| `signup`         | How to get the key. Required when `auth.type` is not `none`. See "A key, field by field".                                                                                                                                                                            |
| `probes`         | Optional. Documented requests to send once, to record a real response before a job is written.                                                                                                                                                                       |
| `paid_api`       | Optional. One plain sentence when the publisher sells an API this project does not use.                                                                                                                                                                              |
| `notes`          | Anything a maintainer should know: quirks, open decisions, what the source is not good for.                                                                                                                                                                          |
| `status`         | `verified` (read and compared on the `checked` date) or `documented` (link recorded, not read).                                                                                                                                                                      |
| `checked`        | Date of the last check. Required when `status` is `verified`.                                                                                                                                                                                                        |
| `checked_how`    | One sentence saying what was actually checked. Be exact about what was not.                                                                                                                                                                                          |
| `prompt`         | The instruction to give a research assistant, human or AI, when this source is reviewed.                                                                                                                                                                             |
| `federation`     | Optional, for cost-of-living sources: `level` (country, city, region), `coverage`, `measures`, `for_whom`, `role` (primary, cross-check, not usable) and `basket_use`. See `docs/design/cost-of-living-federation.md`.                                               |

`job_status` says how far a job has been proven, and it must be true:

- `live-tested`: the job itself has run against the real service.
- `fixture-tested`: its parser is tested against a real response saved in
  `tools/refresh/fixtures/`.
- `untested`: neither. Do not schedule it.

`job_status` is about the job. It does not move to `live-tested` because the
service was opened in a browser, or because a recording was refreshed. It moves
only after a run of the Data refresh workflow in which the job answered, and the
record must then carry that run as `job_live_run` (date, the run's address, what
the job did). The build refuses `live-tested` without it.

To put a service's raw replies on file, run the **Data recordings** workflow by
hand (or `pnpm data:record` on a machine that can reach the services). It runs
each job's own requests, saves every reply unedited under
`tools/refresh/fixtures/live/` with a `.meta.json` beside it, and opens a pull
request. It changes no data.

To change what a job fetches, edit `job_config` in the source file, not the
job's code. For example, to follow another currency, add its parameter under
`data/params/econ/` and then one line under `job_config.series` in
`data/sources/treasury.fiscal-data-fx.yaml`.

Keys are never stored here. `auth.env` only names the secret; the value lives in
the repository's GitHub Actions secrets and never reaches the browser. The app
needs no keys.

### A key, field by field

Every source that needs a key says how to get it, in a `signup` block. The build
refuses a keyed source without one, and refuses one on a source that needs no
key. `pnpm data:docs` turns these blocks into
[`docs/data/keys.md`](../docs/data/keys.md).

| Field          | Meaning                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------- |
| `url`          | The publisher's sign-up page (`https://`), or `null` if it was not found.                     |
| `priority`     | `first` (register now) or `later` (optional; nothing depends on it yet).                      |
| `steps`        | The steps a person follows, in order, as the publisher's page gives them. `null` if not read. |
| `what_you_get` | What arrives and how (for example "a key by email"). `null` if the page does not say.         |
| `cost`         | What it costs, in the publisher's words. `null` if the page does not say.                     |
| `renewal`      | When the key expires or must be renewed. `null` if the page does not say.                     |
| `where_used`   | How the key is sent: the parameter or header name. `null` if not read in the documentation.   |
| `unlocks`      | What the project gains from this key, in one plain sentence. Required.                        |
| `read_from`    | Which pages these facts were read from, and when. Say what the pages do not state. Required.  |

Write only what the publisher's own pages say. Where a page is silent, write
`null` and say so in `read_from`. Do not guess a cost or an expiry.

A `probes` entry is one documented request: `name` (lower-case, used in the file
name), `method` (`GET` or `POST`), `url` (`https://`), optional `headers` and
`body`, and `read_from` (where the request shape was read). Write `{KEY}` where
the key goes. Optional `error_when_contains`: the text that marks an error
answer for a service that replies HTTP 200 with an error message inside (BEA's
`APIErrorCode`); the recording is then reported as failed, and still saved.
Optional `pending: true`: a request the source's job does not make yet. The
recorder sends it even though the source has a job, so the reply is on file
before the job is extended; take the mark off once the job reads it.
`pnpm data:refresh --source <id> --record-fixture` sends each probe with your
local key and saves the reply under `tools/refresh/fixtures/` with the key
replaced by `REDACTED`. It changes no data.

To load keys into GitHub: copy `.env.data-keys.example` to `.env.data-keys`
(ignored by git), fill in the values, run `chmod 600 .env.data-keys`, then
`pnpm data:secrets`. The script accepts only names a source file declares and
never prints a value. The steps are in
[`docs/data/keys.md`](../docs/data/keys.md).

### Tuning a prompt

A prompt has three parts: what to open, what to find, and the rules. Change the
"Find" line when the source starts publishing something new. Keep the rules.
They are what stops an assistant from filling a gap with a plausible number:

- copy values exactly;
- quote the text each value came from;
- write `NOT FOUND` when a value is missing;
- stop and report when the page has moved.

## A formula, field by field

Each file in `data/formulas/` describes one calculation the app performs. The
numbers a calculation reads live in `data/params/`; this record is about the
calculation itself. The build checks every record against the code, so the "How
we calculate" page cannot drift.

```yaml
id: us.taxable-social-security # must match the file name
name: How much of Social Security is taxed
statement: Add half of the year's Social Security to the other income. ... # shown to users
code:
  - file: src/finance/tax.js # the file must exist ...
    exports: [taxableSS] # ... and must export these names
inputs: [other income, Social Security for the year, filing status]
parameters: # registry ids it reads; each must exist
  - us.fed.ss_benefit_tax.thresholds.single
basis: rule # rule | method | assumption
rule_source:
  id: ssa.benefit-taxation # a file in data/sources/ (and/or a url)
simplifications: # what is NOT modeled. At least one. Be blunt.
  - Tax-exempt interest is not modeled.
tests: [src/calculatorCore.test.js] # each file must exist
referee:
  name: PolicyEngine US
  status: run # run | partly-run | not-run | none-exists
  vectors: test/oracles/federal-tax/vectors.json
  test: test/oracles/federal-tax.test.js
  note: Matches within $1 for all 204 households.
last_verified: 2026-12-25 # null unless someone compared code with the rule
verified_how: Read line by line in the audit; matches the referee.
known_issues:
  - audit: issue 2
    summary: The fixed-dollar income lines are not shrunk for inflation.
```

| Field             | Required  | Meaning                                                                                                    |
| ----------------- | --------- | ---------------------------------------------------------------------------------------------------------- |
| `id`              | yes       | Must match the file name.                                                                                  |
| `name`            | yes       | A short title in plain words.                                                                              |
| `statement`       | yes       | What the calculation does, at an 8th-grade reading level. Shown to users.                                  |
| `code`            | yes       | Files and the exported names that do the work. The build fails if a file or name is gone.                  |
| `inputs`          | yes       | What the user or the plan supplies, in plain words. May be empty.                                          |
| `parameters`      | yes       | Registry ids the calculation reads. May be empty. The build fails on an unknown id.                        |
| `basis`           | yes       | `rule` (an outside rule), `method` (our own arithmetic) or `assumption` (our choice).                      |
| `rule_source`     | for rule  | `id` of a file in `data/sources/`, a `url`, or both.                                                       |
| `rationale`       | otherwise | Why the method or assumption is what it is. Required when `basis` is not `rule`.                           |
| `simplifications` | yes       | Everything the calculation leaves out. At least one entry.                                                 |
| `tests`           | yes       | Test files that cover it. Each must exist.                                                                 |
| `referee`         | yes       | The outside check. See "Referees" below.                                                                   |
| `last_verified`   | no        | The date someone compared the code with its rule source. Leave `null` otherwise. Never guess.              |
| `verified_how`    | with date | One or two sentences on exactly what was compared. Required with a date, forbidden without one.            |
| `known_issues`    | yes       | Open problems, each with a `summary` and, when it came from the audit, an `audit` reference. May be empty. |

When a formula's rule changes, change the code, the tests and this record in the
same pull request. When you close a known issue, delete it from `known_issues`.

### Referees

A referee is an independent calculator or a worked example printed by the
authority that owns the rule. Its answers are stored under `test/oracles/` and
the app's code is tested against them. `test/oracles/README.md` lists every
referee and how to refresh it.

| Status        | Meaning                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------- |
| `run`         | Answers are stored and the code is tested against them. `vectors` and `test` must exist.  |
| `partly-run`  | Part of the calculation is refereed. The `note` says which part is not.                   |
| `not-run`     | A referee exists and has not been run. The `note` says why.                               |
| `none-exists` | Nothing outside can check it: a user input, a display step, or this project's own choice. |

Two kinds of answer file exist, and neither is ever edited by hand:

- **Generated** (`vectors.json`, `annual-real-stock-returns.json`): written by a
  script under `tools/oracles/`. To change one, re-run the script and commit
  what it writes.
- **Published** (`published.json`): numbers transcribed from a publisher's page,
  each with the page address and the text it came from. To change one, re-read
  the page.

A test that is known to fail because of an open issue is written with `it.fails`
and a comment naming the issue. When the fix lands, change `it.fails` to `it` in
the same pull request.

## Rules that keep the data honest

1. **Never enter a number you did not read at the source.** If you cannot verify
   it, leave `last_verified: null` and say so in `notes`.
2. **A missing value stays missing.** A failed fetch never changes data. The old
   value stays and is reported as stale.
3. **Label every choice.** If a number is a judgment call, it is tier D with a
   rationale.
4. **Add, do not overwrite.** A new year gets a new dated line. Old lines are
   history.
5. **Say what is not modeled.** Use `notes`.
6. **Keep the release snapshots.** `data/releases/<version>.json` is how the
   project answers "what changed since last time". The refresh runner writes
   them. After a hand change that bumps `data_version`, run `pnpm data:release`.
   Do not edit one by hand.

## Refresh settings you can tune

`data/refresh-settings.yaml` holds the choices the refresh makes that are not
facts. Each has a `rationale`; change the figure and the reason together.

| Setting                                                                                  | What it does                                                                                                            |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `auto_merge.on_words`                                                                    | The words that switch automatic merging on in the repository variable `DATA_AUTO_MERGE`. Anything else is off.          |
| `review_window_days.*`                                                                   | Days a job-fed number may go without a successful refresh before the staleness report lists it, by cadence.             |
| `network.timeout_seconds`, `network.user_agent`                                          | How long a request may take, and the name sent with every request by the jobs, the fixture recorder and the page watch. |
| `watch.blocked_statuses`, `watch.blocked_markers`, `watch.blocked_marker_window_chars`   | How the page watch tells "this site refuses a program" from "this page changed".                                        |
| `watch.noisy_after_changes`                                                              | After this many changed checks in a row, the watch says the page probably changes on every visit.                       |
| `bounds.step_margin`, `bounds.round_step_to`, `bounds.level_margin`, `bounds.min_points` | How the bounds of official series are worked out from the history on file. See "Bounds of the official series" below.   |

### Bounds of the official series

A refresh may merge a new value by itself only inside the parameter's bounds, so
the bounds of every tier A number say where they come from:

- `basis: derived`: worked out by the rule under `bounds` in
  `data/refresh-settings.yaml`. Every series of one source is pooled; the
  largest believable move is the largest move on file times `step_margin`,
  rounded up to a multiple of `round_step_to`; the lowest and highest believable
  values sit `level_margin` times beyond the lowest and highest on file.
- `basis: judgment`: the source has fewer than `min_points` values on file, so
  the bounds are our choice, and `why` says what they are meant to catch.

[`docs/data/bounds.md`](../docs/data/bounds.md) shows the arithmetic for each
source and whether the bounds on file are as the rule gives, wider, or tighter
(marked REVIEW). `pnpm data:bounds` prints the same. To change a derived bound,
change the margin in the settings file, not the parameter.

Two things to know. The history used is what is on file (two to five years per
series), not ten years from the publisher. And a refresh adds values, so a row
can turn to REVIEW by itself; nothing fails when it does. Widen the bound to
what the page says the rule gives.

A test (`tools/refresh/settings.test.js`) requires every tier A number to have a
`min` and a `max`, every value on file to sit inside them, and no step on file
to exceed `max_change_pct`.

### Sample households

`data/sample-households.yaml` lists the households the impact report runs. Each
is one of the app's two built-in profiles (`profile: example` or
`profile: sample-abroad`) or a named variation of one: `changes` lists the plan
fields that differ, and a value written `"=field"` copies that field from the
profile. `shows` says which kinds of data move it. Add a variation when a part
of the calculator has no household that would show a change to it; the build
(`tools/refresh/households.test.js`) refuses a field the plan does not have.

## Rolling to a new year

`data/meta.yaml` holds `base_year`, the tax year the model treats as "today". To
roll it:

1. Add the new year's dated values for every yearly parameter (`pnpm data:stale`
   lists them).
2. Change `base_year` and set `data_version` to `<new year>.1` (the part before
   the dot is the base year).
3. Run `pnpm data:build`. Run `pnpm test:data`.
4. Re-run the outside calculators for the new year and run
   `pnpm data:state-tax`.
5. Run `pnpm data:freeze` and update the golden test expectations in the same
   pull request.

The full list, with what moved at the 2027 roll, is in `docs/data-operations.md`
("Rolling to a new year").

## Commands

| Command               | What it does                                                              |
| --------------------- | ------------------------------------------------------------------------- |
| `pnpm data:build`     | Validate numbers, sources and formula records; rebuild the built file.    |
| `pnpm data:check`     | Fail if the built file does not match the YAML (used in CI).              |
| `pnpm data:docs`      | Regenerate the pages under `docs/data/`.                                  |
| `pnpm data:stale`     | List numbers past their review date or never verified.                    |
| `pnpm data:freeze`    | Copy today's data to the frozen test fixture. Do this on purpose only.    |
| `pnpm data:refresh`   | Run the fetch jobs, check what they propose, write what passes.           |
| `pnpm data:impact`    | Show what a data change does to the sample households.                    |
| `pnpm data:bounds`    | Show where each official series' bounds come from, and which need review. |
| `pnpm data:delta`     | Report what changed since the previous release (or `-- --since <ref>`).   |
| `pnpm data:release`   | Save the snapshot of the current data version under `data/releases/`.     |
| `pnpm data:secrets`   | Load keys from `.env.data-keys` into GitHub Actions secrets.              |
| `pnpm data:watch`     | Report source pages whose wording changed since the last check.           |
| `pnpm test:data`      | Check the live data: schema, bounds, and that the engine still runs.      |
| `pnpm test:oracles`   | Run only the referee tests under `test/oracles/`.                         |
| `pnpm data:state-tax` | Rewrite the state tax files from the model's saved answers, then rebuild. |
