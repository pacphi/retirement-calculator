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
4. **The workflow rebuilds and tests**, runs the impact report, and opens a pull
   request with the change log, the evidence and the impact table.
5. **A person merges.** The workflow never merges anything.

If a fetch fails, or a value fails a check, **nothing changes**. The old value
stays. It is reported in the run, and once its review date passes it appears in
the weekly health report.

### Which changes need a careful look

The pull request carries one of two labels.

| Label         | Meaning                                                                                                                                  | What to do                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `data:auto`   | Every change is the newest value of an official data series (tier A), inside its bounds. Or only verification dates moved.               | Skim the table and merge.                                     |
| `data:review` | At least one change is a law or yearly release (tier B), a curated rule (tier C), a revised older value, or a job failed during the run. | Open the source, compare each value with the evidence, merge. |

A value for a date already on file that now differs is a **revision**.
Publishers do revise figures. A revision always needs a person, even in tier A.

## What is automated today, and what is not

This table is the honest state on 25 December 2026. "Recorded response" means a
real reply from the service, saved under `tools/refresh/fixtures/`, that the
job's tests run against.

| Source                                          | Job                         | How far it is proven                                                        |
| ----------------------------------------------- | --------------------------- | --------------------------------------------------------------------------- |
| Treasury reporting rates of exchange            | `treasury-fx.mjs`           | Tested against a recorded response. Not yet run live from GitHub.           |
| Eurostat price level indices                    | `eurostat-price-levels.mjs` | Tested against a recorded response. Not yet run live from GitHub.           |
| FRED 10-year real yield                         | none                        | Needs a key. Value typed from the series page.                              |
| BLS consumer prices                             | none                        | No response obtained (daily limit reached without a key). No value entered. |
| HHS poverty guidelines                          | none                        | The API refused the browser used (HTTP 403). No value entered.              |
| BEA regional prices, HUD rents, CMS Marketplace | none                        | Need keys. Documentation read; APIs not called.                             |
| IRS, SSA and CMS yearly releases                | none                        | Published as web pages. Read by a person using the source's prompt.         |
| Pension plans, treaties, place costs            | none                        | Curated. Read by a person using the source's prompt.                        |

The full list, with terms and keys, is generated at
[`docs/data/sources.md`](data/sources.md).

None of the three workflows has run yet. They are valid files and their rules
are tested, but the first real run on GitHub is the first live test. Run each
once by hand (Actions tab, "Run workflow"), with "dry run" ticked for the
refresh, and read the output before trusting the schedule.

## First-time setup on GitHub

1. **Secrets.** Add a secret for each key you have (Settings, Secrets and
   variables, Actions). A source with no secret is skipped and reported. Nothing
   fails.

   | Secret                    | For                  | Where to get it                            | Renewal                                            |
   | ------------------------- | -------------------- | ------------------------------------------ | -------------------------------------------------- |
   | `BLS_API_KEY`             | BLS Public Data API  | Register on the BLS developers pages       | At least once a year                               |
   | `FRED_API_KEY`            | FRED                 | Your FRED account, API keys page           | Not stated                                         |
   | `BEA_API_KEY`             | BEA (their "UserID") | BEA API signup                             | Not stated                                         |
   | `HUD_API_TOKEN`           | HUD User             | Create an account, then "Create New Token" | Not stated                                         |
   | `CMS_MARKETPLACE_API_KEY` | CMS Marketplace API  | CMS key request form                       | Every 60 days. CMS emails a new key automatically. |

2. **Branch protection.** Require a review from code owners on the main branch.
   `.github/CODEOWNERS` already names the owner for `data/`, `tools/` and
   `.github/`.
3. **Allow the workflow to open pull requests.** Settings, Actions, General:
   "Allow GitHub Actions to create and approve pull requests".
4. **Know the limit.** A pull request opened by a workflow does not start the
   normal CI run. The refresh workflow therefore runs the data checks and the
   logic tests itself before it opens the pull request. To get the CI badge as
   well, close and reopen the pull request.

Keys are never stored in the repository and never reach the browser. A source
file only names the secret (`auth.env`).

## Rotating a key

1. Get the new key from the publisher (see the table above).
2. Replace the secret's value on GitHub. The name stays the same.
3. Run the refresh workflow by hand with "dry run" ticked, for that one source
   id.
4. If the publisher's rules changed, update `auth.renewal` and `limits` in the
   source file and run `pnpm data:docs`.

The CMS Marketplace key changes every 60 days. If a job is ever written for it,
put the renewal in your calendar: an expired key shows up as a skipped or failed
job, not as wrong data.

## The release calendar

When each publisher puts out new figures. Dates in brackets are the last
releases found.

| When      | Release                                                                                               | What to update                                         | How                        |
| --------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------- |
| Daily     | 10-year real Treasury yield (FRED)                                                                    | `econ.us.tips_10y_real_yield`                          | By hand until a key is set |
| Monthly   | Consumer prices (BLS); SEC fund data sets                                                             | Nothing yet                                            | No job yet                 |
| Quarterly | Treasury rates of exchange (next data expected 11 Jan 2027)                                           | `econ.fx.*`                                            | Job                        |
| January   | SSA Detailed Calculator update (2 Jan 2026); HHS poverty guidelines                                   | Test cases; nothing in the registry yet                | By hand                    |
| March     | CareScout cost of care (2 Mar 2026)                                                                   | Long-term care costs in the US places                  | By hand                    |
| June      | Social Security Trustees report (9 Jun 2026); CMS health spending projections (24 Jun 2026); Eurostat | `us.ss.trust_fund.*`; `econ.eu.price_level.*`          | By hand; job for Eurostat  |
| October   | SSA cost-of-living adjustment, wage base and bend points (14 Oct 2026); HUD rents take effect 1 Oct   | `us.ss.pia.bend_points`, `us.ss.wage_base`             | By hand                    |
| November  | IRS tax adjustments and plan limits (13 Nov 2025); Medicare Part B premium (17 Nov 2026)              | `us.fed.*`, `us.ret.limits.*`; then roll the base year | By hand                    |
| December  | BEA regional price parities (10 Dec 2026; next 15 Dec 2027); Eurostat                                 | `econ.eu.price_level.*`                                | Job for Eurostat           |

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

## Adding a source

1. Copy an existing file in `data/sources/` and rename it to the new id.
2. Fill every field from the publisher's own pages. If a detail is not stated
   there, write `null` and say so in `checked_how`. Do not guess an endpoint, a
   limit or a licence.
3. Set `status: documented` unless you read the source today, in which case
   `verified` with today's date.
4. Write the `prompt`: what to open, what to find, and the standard rules.
5. If it needs a key, pick a secret name, add it to the `env` list in
   `.github/workflows/data-refresh.yml`, and to the table above. A test fails if
   you forget.
6. Run `pnpm data:build` and `pnpm data:docs`.

## Adding a fetch job

Only write a job when you hold a **real response** from the service.

1. Call the service and save the reply, unedited, under
   `tools/refresh/fixtures/`. Add a row to the table in that folder's README:
   address, date, and any trimming.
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

| What you see                                      | What it means                                             | What to do                                                                                                  |
| ------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A job is "failed" in the refresh report           | The service was down, or its reply changed shape          | Nothing changed. Re-run later. If it fails twice, call the service yourself and compare with the recording. |
| A job is "skipped: no key configured"             | Its secret is missing or empty                            | Add or renew the secret.                                                                                    |
| A value is "rejected: above bounds" or "moved N%" | The value is outside what the parameter allows            | Open the source. If the value is right, widen the bound in the YAML in its own pull request, then re-run.   |
| A value is "revised"                              | The publisher changed a figure for a date already on file | Compare with the source and merge if right.                                                                 |
| "second source disagrees"                         | A cross-check was wired up and did not match              | Do not merge. Find out which is wrong.                                                                      |
| The health issue lists a number as overdue        | Its `review_by` date has passed                           | Re-read the source with its prompt. Update the value or just `last_verified` and `review_by`.               |
| The health issue lists a page as changed          | The page's wording changed                                | Re-read it. Often it is a banner or date. If the numbers moved, update them by hand.                        |
| The link check reports a broken link              | A source page moved or was removed                        | Find the new address, update `url` in the source file, re-read the source.                                  |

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
- **FRED.** Any product that uses the API must show: "This product uses the
  FRED® API but is not endorsed or certified by the Federal Reserve Bank of St.
  Louis." For third-party series the terms say anything beyond personal use
  needs the data owner's permission.

The app reads each source's `attribution` from the built registry, so required
wording is entered once, in the source file.

## Commands

| Command                                  | What it does                                           |
| ---------------------------------------- | ------------------------------------------------------ |
| `pnpm data:refresh -- --dry-run`         | Run every job, check, report. Write nothing.           |
| `pnpm data:refresh -- --source <id>`     | Run one job.                                           |
| `pnpm data:impact`                       | Compare the last commit's data with your working copy. |
| `pnpm data:impact -- --base origin/main` | Compare with another branch.                           |
| `pnpm data:watch`                        | Check source pages for changes.                        |
| `pnpm data:stale`                        | List what needs a look.                                |
| `pnpm data:build` / `pnpm data:docs`     | Rebuild the registry file and the generated pages.     |
| `pnpm test:data`                         | Check the live data.                                   |
