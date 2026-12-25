# Keeping the data current: the maintainer runbook

This page explains how numbers get into the calculator, how they are refreshed,
and what to do when something breaks. It is written for the person who looks
after the project, not for a programmer. The field-by-field guide to the data
files is [`data/README.md`](../data/README.md).

## The one rule

**Nothing is entered that was not read at its source.** A fetch job only writes
a value it actually received. A person only types a value they actually read. If
a value cannot be checked, it stays as it is and is reported as stale. Nobody,
human or AI, fills a gap with a plausible number.

Everything below exists to make that rule easy to keep.

## The moving parts

| Part             | Where                                                                      | What it does                                                                      |
| ---------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Numbers          | `data/params/`                                                             | Every sourced value, with its dates, source and review date                       |
| Sources and APIs | `data/sources/`                                                            | One file per source: address, key, limits, terms, and its review prompt           |
| Fetch jobs       | `tools/refresh/jobs/`                                                      | One small program per source that has a usable API                                |
| Runner           | `pnpm data:refresh`                                                        | Runs the jobs, checks what they propose, writes what passes                       |
| Impact report    | `pnpm data:impact`                                                         | Shows what a data change does to the sample households                            |
| Page watch       | `pnpm data:watch`                                                          | Notices when a source page changes, so a person re-reads it                       |
| Staleness report | `pnpm data:stale`                                                          | Lists numbers past their review date or never verified                            |
| Change log       | `data/CHANGELOG.md`                                                        | Every value change: was, now, date, source, evidence                              |
| Generated pages  | `docs/data/`                                                               | Every number, every source and API, every assumption. Rebuilt by `pnpm data:docs` |
| Scheduled runs   | `.github/workflows/data-refresh.yml`, `data-stale.yml`, `links-online.yml` | Monthly refresh, weekly health report, weekly link check                          |

## How a refresh works

1. **A job reads one source.** It returns proposals: parameter, effective date,
   value, and the evidence (address, date read, and the text the value came
   from). A job cannot write a file.
2. **The runner checks each proposal** against the parameter's own rules:
   - the parameter must already exist in `data/params/` (a job cannot invent
     one);
   - it must be fed by that source;
   - the value must be the right kind (a number stays a number);
   - it must sit inside `bounds.min` and `bounds.max`;
   - it must not move more than `bounds.max_change_pct` from the value before
     it;
   - it must carry evidence.
3. **Only what passes is written**, as a new dated line. Older lines are kept.
   The data version goes up by one and the change is added to
   `data/CHANGELOG.md`.
4. **The workflow rebuilds and tests**, builds the "what changed since last
   time" report, and opens a pull request with the evidence and that report.
5. **The pull request merges by itself only when a tested rule allows it.**
   Everything else waits for a person. See "Automatic merging" below.

If a fetch fails, or a value fails a check, **nothing changes**. The old value
stays. It is reported in the run, and once its review date passes it appears in
the weekly health report.

### Which changes need a careful look

The pull request carries one of two labels.

| Label         | Meaning                                                                                                                                                             | What happens                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `data:auto`   | Every touched number is an official data series (tier A), every new value is the newest for its series and passed every check, no job failed, nothing was rejected. | It merges by itself once its checks pass. The change log records it.      |
| `data:review` | Anything else: a law or yearly release (tier B), a curated rule (tier C), an assumption (tier D), a revised or back-filled value, a rejected value, a failed job.   | A person opens the source, compares each value with the evidence, merges. |

A value for a date already on file that now differs is a **revision**.
Publishers do revise figures. A revision always needs a person, even in tier A.

### Automatic merging

The owner's rule: an in-bounds update of an official data series may merge
without a person, because every change is on record in git, in
`data/CHANGELOG.md` and in the delta report. Laws, plan rules, estimates and
assumptions always wait for a person.

The decision is one function, `mergePlan()` in `tools/refresh/lib.mjs`, with
tests in `tools/refresh/merge-record.test.js`. The workflow only carries out
what it answers. It answers "auto" when **all** of these hold:

- every number the run touched is tier A, including numbers whose value did not
  change and only had their verification date moved;
- every new value is newer than everything on file for its series;
- every value passed its checks (bounds, largest believable move, shape);
- no proposed value was rejected and no job failed;
- the switch is not off.

**The switch.** Set the repository variable `DATA_AUTO_MERGE` to `off` and every
refresh pull request waits for a person. Remove it, or set it to `on`, to allow
automatic merging again. No file changes.

**What the workflow does when the answer is "auto".** It opens the pull request,
then asks GitHub to merge it once the branch's requirements are met
(`gh pr merge --auto --squash`). If GitHub has nothing to wait for, it merges
straight away; the workflow has already run the data checks and the logic tests
before opening the pull request. If GitHub will not merge, the workflow leaves a
comment on the pull request and it waits for a person.

**Repository settings this needs.** None of these can be set from a file.

1. Settings, General, Pull Requests: tick **Allow auto-merge**.
2. Settings, Actions, General, Workflow permissions: tick **Allow GitHub Actions
   to create and approve pull requests**. Without it the workflow cannot open
   the pull request at all.
3. If the main branch **requires status checks**: GitHub holds the CI run of a
   pull request opened with a workflow's built-in token until a person clicks
   "Approve workflows to run", so the checks never finish by themselves and the
   pull request never merges. Either add the secret `DATA_REFRESH_TOKEN` (a
   GitHub App token or a personal access token with permission to write contents
   and pull requests on this repository; the workflow then opens the pull
   request with it and CI starts by itself), or do not require status checks for
   this path.
4. If the main branch **requires a review from code owners**:
   `.github/CODEOWNERS` names the owner for `data/`, so GitHub will wait for
   that review and the pull request will not merge by itself. To let tier A
   updates through, add the workflow's identity (GitHub Actions, or the GitHub
   App behind `DATA_REFRESH_TOKEN`) to the bypass list of that rule. The safer
   alternative is to leave the review in place: the pull request is then
   prepared, labeled `data:auto` and waits for one approval, after which GitHub
   merges it without further action.

What to expect if a setting is missing: the pull request is still opened and
labeled. It simply does not merge, and the workflow run says why.

Not yet proven: this workflow has not run on GitHub. The rule is tested; the
`gh` commands and the settings above are not. Do the first run by hand and watch
it.

### The delta report: what changed since last time

Every refresh pull request, and the weekly health issue, carries a delta report.
You can also run it yourself.

| Command                                  | Compares today's data with                      |
| ---------------------------------------- | ----------------------------------------------- |
| `pnpm data:delta`                        | the previous data release                       |
| `pnpm data:delta -- --since 2026.2`      | a named data version                            |
| `pnpm data:delta -- --since 2026-11-01`  | the release in force on that date               |
| `pnpm data:delta -- --since origin/main` | any git branch, tag or commit                   |
| `pnpm data:delta -- --json`              | the same, as JSON                               |
| `pnpm data:delta -- --no-impact`         | the same, without running the sample households |

It lists, in plain words: values that changed (was, now, in effect from, source,
tier, who must approve), numbers added and removed, numbers whose tier, trust
level or source changed, numbers checked against their source, numbers that
passed their review-by date, sources added, removed or changed (status, terms,
address, key, job), and what moved for the sample households.

The page [`docs/data/changes.md`](data/changes.md) is the same report for "today
against the previous release", regenerated by `pnpm data:docs`.

**Release snapshots.** `data/releases/<version>.json` is a small record of one
data version: each number's dated values (long tables as a fingerprint), tier,
source and review dates, and each source's status, terms and address. No key is
ever in it. Because of these files the delta needs no git history.

- The refresh runner writes them: one for the version it replaces (if missing),
  one for the new version.
- After a hand change that bumps `data_version`, run `pnpm data:release`.
- A snapshot of the current version, if one is on file, must match today's data.
  A test fails otherwise, with the fix in its message.
- Old snapshots are safe to delete. Keep at least the previous one.

The sample-household table needs a git commit to run the calculator on, so it
appears with `--since <git ref>` and, when history is available, with a version
or date. When code and data changed together, today's calculator may not run on
the older data; the report then says so and gives no table.

## What is automated today, and what is not

This table is the honest state on 25 December 2026. "Recorded response" means a
real reply from the service, saved under `tools/refresh/fixtures/`, that the
job's tests run against.

| Source                               | Job                         | How far it is proven                                                     |
| ------------------------------------ | --------------------------- | ------------------------------------------------------------------------ |
| Treasury reporting rates of exchange | `treasury-fx.mjs`           | Tested against a recorded response. Not yet run live from GitHub.        |
| Eurostat price level indices         | `eurostat-price-levels.mjs` | Tested against a recorded response. Not yet run live from GitHub.        |
| Treasury daily real yield curve      | `treasury-real-yield.mjs`   | Tested against a recorded response. Not yet run live from GitHub.        |
| FRED 10-year real yield              | none                        | Not used: the same figure now comes from Treasury, which needs no key.   |
| BLS consumer prices                  | none                        | Needs a key. Sign-up steps and one request to record are on file.        |
| HHS poverty guidelines               | none                        | The API refused the browser used (HTTP 403). No value entered.           |
| BEA regional prices, HUD rents       | none                        | Need keys. Sign-up steps and one request to record each are on file.     |
| CMS Marketplace                      | none                        | Needs a key that expires every 60 days. Optional; nothing depends on it. |
| IRS, SSA and CMS yearly releases     | none                        | Published as web pages. Read by a person using the source's prompt.      |
| Pension plans, treaties, place costs | none                        | Curated. Read by a person using the source's prompt.                     |

The full list, with terms and keys, is generated at
[`docs/data/sources.md`](data/sources.md).

None of the workflows has run yet. They are valid files and their rules are
tested, but the first real run on GitHub is the first live test. Run each once
by hand (Actions tab, "Run workflow"), with "dry run" ticked for the refresh,
and read the output before trusting the schedule.

## First-time setup on GitHub

Do these once, in this order.

1. **Register the keys you want.** [`docs/data/keys.md`](data/keys.md) lists
   every service that needs a key, with the publisher's own sign-up steps. The
   owner's choice is BLS, BEA and HUD first; FRED and CMS are optional. **The
   app itself needs no keys**: they only let the refresh jobs read more
   services.
2. **Load them into GitHub Actions secrets** with one command:

   ```bash
   cp .env.data-keys.example .env.data-keys   # ignored by git
   # paste each key after its name; leave the others empty
   chmod 600 .env.data-keys
   gh auth login                              # once
   pnpm data:secrets -- --dry-run             # names only, never values
   pnpm data:secrets
   pnpm data:secrets -- --check
   ```

   The script accepts only names that a file under `data/sources/` declares,
   refuses a keys file that git tracks or that other users can read, and hands
   each value to the GitHub CLI on standard input, so a key never appears on a
   command line or in a log. A source with no secret is skipped and reported.
   Nothing fails.

3. **Record a real response for each new key**, so a fetch job can be written
   against it (a job is never written against a guessed response):

   ```bash
   pnpm data:refresh --source bls.public-data-api --record-fixture
   pnpm data:refresh --source bea.regional-price-parities --record-fixture
   pnpm data:refresh --source hud.fair-market-rents --record-fixture
   ```

   Each command reads the key from `.env.data-keys`, sends the request(s) listed
   under `probes` in that source's file, and saves the reply under
   `tools/refresh/fixtures/` with the key replaced by `REDACTED`. It changes no
   data. Commit the recordings; the job's parser and tests are written next (see
   "Adding a fetch job").

4. **Allow the workflow to open pull requests.** Settings, Actions, General:
   "Allow GitHub Actions to create and approve pull requests".
5. **Decide on automatic merging** and set the repository settings listed under
   "Automatic merging" above. To keep every change waiting for you, set the
   repository variable `DATA_AUTO_MERGE` to `off`.
6. **Run each workflow once by hand** (Actions tab, "Run workflow"), the refresh
   with "dry run" ticked, and read the output.

Keys are never stored in the repository and never reach the browser. A source
file only names the secret (`auth.env`), and the runner hands each job only the
one secret its own source names.

## Rotating a key

1. Get the new key from the publisher (steps in
   [`docs/data/keys.md`](data/keys.md)).
2. Put it in your local `.env.data-keys` and run
   `pnpm data:secrets -- --only NAME`. The secret's name stays the same.
3. Run the refresh workflow by hand with "dry run" ticked, for that one source
   id.
4. If the publisher's rules changed, update `signup`, `auth.renewal` and
   `limits` in the source file and run `pnpm data:docs`.

Renewals to put in your calendar: BLS asks for re-registration at least once a
year. The CMS Marketplace key changes every 60 days. An expired key shows up as
a skipped or failed job, not as wrong data.

## The release calendar

When each publisher puts out new figures. Dates in brackets are the last
releases found.

| When      | Release                                                                                               | What to update                                         | How                       |
| --------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------- |
| Daily     | 10-year real Treasury yield (US Treasury feed)                                                        | `econ.us.tips_10y_real_yield`                          | Job (newest day only)     |
| Monthly   | Consumer prices (BLS); SEC fund data sets                                                             | Nothing yet                                            | No job yet                |
| Quarterly | Treasury rates of exchange (next data expected 11 Jan 2027)                                           | `econ.fx.*`                                            | Job                       |
| January   | SSA Detailed Calculator update (2 Jan 2026); HHS poverty guidelines                                   | Test cases; nothing in the registry yet                | By hand                   |
| March     | CareScout cost of care (2 Mar 2026)                                                                   | Long-term care costs in the US places                  | By hand                   |
| June      | Social Security Trustees report (9 Jun 2026); CMS health spending projections (24 Jun 2026); Eurostat | `us.ss.trust_fund.*`; `econ.eu.price_level.*`          | By hand; job for Eurostat |
| October   | SSA cost-of-living adjustment, wage base and bend points (14 Oct 2026); HUD rents take effect 1 Oct   | `us.ss.pia.bend_points`, `us.ss.wage_base`             | By hand                   |
| November  | IRS tax adjustments and plan limits (13 Nov 2025); Medicare Part B premium (17 Nov 2026)              | `us.fed.*`, `us.ret.limits.*`; then roll the base year | By hand                   |
| December  | BEA regional price parities (10 Dec 2026; next 15 Dec 2027); Eurostat                                 | `econ.eu.price_level.*`                                | Job for Eurostat          |

As of 25 December 2026 the registry still holds 2026 values. The 2027 figures
have been published; some were seen in this session but not entered, because the
base year has not been rolled and the primary pages for some could not be
opened:

- Social Security wage base for 2027: $192,300 (read on SSA's contribution and
  benefit base page).
- Benefit formula bend points for 2027: $1,340 and $8,077 (from search results
  quoting the Federal Register notice; the SSA page itself was not opened).
- Medicare Part B standard premium for 2027: $209.40 (from news reports of the
  CMS fact sheet; the fact sheet itself could not be opened).

Treat these as leads to confirm, not as verified values.

## Rolling to a new year

Do this once the IRS and SSA have both published (usually by late November).

1. Run `pnpm data:stale`. The list under "Publisher's next release was due" is
   your work list.
2. For each item, open its source file, give the `prompt` to a research
   assistant (or read the page yourself), and add the new year's dated line to
   the parameter. Set `last_verified`.
3. Change `base_year` in `data/meta.yaml` and bump `data_version`.
4. Run `pnpm data:build`, `pnpm data:docs`, `pnpm test:data`, then
   `pnpm data:impact`.
5. Run `pnpm data:freeze` and update the golden test expectations. Do this in
   the same pull request, so the review shows the data change and the result
   change together.
6. Add a section to `data/CHANGELOG.md` for the hand-entered values.

## Recording what was looked at (evidence)

"Verified" should mean one thing: someone compared the value with its source on
a date, and can show what they looked at. A parameter can record that in an
optional `evidence` block next to `last_verified`:

```yaml
us.fed.capital_gains.thresholds.single:
  last_verified: 2026-12-25
  evidence:
    url: https://www.irs.gov/irb/2025-45_irb # the page or file that was read
    captured: 2026-12-25 # the day it was read; not later than last_verified
    method: summary-tool # raw-page | api-response | screenshot | summary-tool
    quote: "the one line that shows the value" # optional, at most 300 characters
  values:
    2026-01-01: [49450, 545500]
```

The example shows the shape, using a value and an address that are on file. No
record in the registry carries an `evidence` block yet (25 December 2026).

- `raw-page` and `api-response` mean the publisher's own page or reply was read.
- `screenshot` means a person captured the page.
- `summary-tool` means a tool returned a summary with quotes from a stored copy.
  Most values verified so far were read this way; say so honestly.

The block is never required and never blocks the build when it is missing. When
it is present the build checks it, and `docs/data/parameters.md` shows how the
value was read under its "Last verified" date. Keep the quote to the one line
that shows the value; do not paste a page.

## Adding a source

1. Copy an existing file in `data/sources/` and rename it to the new id.
2. Fill every field from the publisher's own pages. If a detail is not stated
   there, write `null` and say so in `checked_how`. Do not guess an endpoint, a
   limit or a licence.
3. Set `status: documented` unless you read the source today, in which case
   `verified` with today's date.
4. Write the `prompt`: what to open, what to find, and the standard rules.
5. If it needs a key: pick a secret name (`auth.env`), write the `signup` block
   from the publisher's own sign-up page (null where the page is silent, and say
   what you read in `read_from`), and add the name to the `env` list of the
   fetch step in `.github/workflows/data-refresh.yml`. Tests fail if you forget
   either. If the request to make is documented, add it under `probes` so a real
   response can be recorded.
6. Run `pnpm data:build`, `pnpm data:docs` and
   `pnpm data:secrets -- --write-example`.

## Adding a fetch job

Only write a job when you hold a **real response** from the service.

1. Call the service and save the reply, unedited, under
   `tools/refresh/fixtures/`. For a keyed service use
   `pnpm data:refresh --source <id> --record-fixture`, which does this from the
   source's `probes` and removes the key. Add a row to the table in that
   folder's README: address, date, and any trimming.
2. Add the parameters the job will feed under `data/params/` first, with bounds.
3. Write `tools/refresh/jobs/<name>.mjs`. It exports `source` (the source id)
   and `fetchLatest({ fetch, env, source, today })`, and returns proposals. Keep
   every setting a maintainer might tune (series, countries, codes) in the
   source file's `job_config`.
4. Make the parser stop with an error on anything it does not recognise. Never
   default, never skip silently, never estimate.
5. Test the parser against the recording, including that it reproduces the
   values on file.
6. In the source file set `job` and `job_status: fixture-tested`. Change it to
   `live-tested` only after the job has run against the real service from
   GitHub.

## When something goes wrong

| What you see                                      | What it means                                                | What to do                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| A job is "failed" in the refresh report           | The service was down, or its reply changed shape             | Nothing changed. Re-run later. If it fails twice, call the service yourself and compare with the recording. |
| A job is "skipped: no key configured"             | Its secret is missing or empty                               | Add or renew the secret (`pnpm data:secrets`).                                                              |
| A `data:auto` pull request did not merge          | A repository setting is missing, or a rule requires a person | Read the workflow run and "Automatic merging" above. Merge by hand if the change is right.                  |
| A value is "rejected: above bounds" or "moved N%" | The value is outside what the parameter allows               | Open the source. If the value is right, widen the bound in the YAML in its own pull request, then re-run.   |
| A value is "revised"                              | The publisher changed a figure for a date already on file    | Compare with the source and merge if right.                                                                 |
| "second source disagrees"                         | A cross-check was wired up and did not match                 | Do not merge. Find out which is wrong.                                                                      |
| The health issue lists a number as overdue        | Its `review_by` date has passed                              | Re-read the source with its prompt. Update the value or just `last_verified` and `review_by`.               |
| The health issue lists a page as changed          | The page's wording changed                                   | Re-read it. Often it is a banner or date. If the numbers moved, update them by hand.                        |
| The link check reports a broken link              | A source page moved or was removed                           | Find the new address, update `url` in the source file, re-read the source.                                  |

Second-source checks are supported by the runner but none is wired up yet.

## Licences and required wording

The generated [sources page](data/sources.md) lists the terms for every source.
Three need attention:

- **Numbeo.** The licence page says commercial use, including internal business
  use, needs a paid subscription. The app credits Numbeo for cost figures. The
  owner must either confirm the use fits the free terms, buy a licence, or
  rebuild the place baskets on official indices.
- **HUD User.** Any product that uses the API must show: "This product uses the
  HUD User Data API but is not endorsed or certified by HUD User."
- **FRED.** Not used. For third-party series its terms say anything beyond
  personal use needs the data owner's permission, so the real yield is read from
  the US Treasury's own feed instead. If a FRED series is ever added, any
  product that uses the API must show: "This product uses the FRED® API but is
  not endorsed or certified by the Federal Reserve Bank of St. Louis."

The app reads each source's `attribution` from the built registry, so required
wording is entered once, in the source file.

## Commands

| Command                                            | What it does                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm data:refresh -- --dry-run`                   | Run every job, check, report. Write nothing.                            |
| `pnpm data:refresh -- --source <id>`               | Run one job.                                                            |
| `pnpm data:refresh --source <id> --record-fixture` | Save a real response for a keyed source (key removed). Changes no data. |
| `pnpm data:delta`                                  | What changed since the previous release.                                |
| `pnpm data:release`                                | Save a snapshot of the current data version.                            |
| `pnpm data:secrets`                                | Load keys from `.env.data-keys` into GitHub secrets.                    |
| `pnpm data:secrets -- --check`                     | Compare declared keys with the secrets on GitHub.                       |
| `pnpm data:impact`                                 | Compare the last commit's data with your working copy.                  |
| `pnpm data:impact -- --base origin/main`           | Compare with another branch.                                            |
| `pnpm data:watch`                                  | Check source pages for changes.                                         |
| `pnpm data:stale`                                  | List what needs a look.                                                 |
| `pnpm data:build` / `pnpm data:docs`               | Rebuild the registry file and the generated pages.                      |
| `pnpm test:data`                                   | Check the live data.                                                    |
