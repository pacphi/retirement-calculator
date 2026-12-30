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

| Part             | Where                                                                      | What it does                                                                                              |
| ---------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Numbers          | `data/params/`                                                             | Every sourced value, with its dates, source and review date                                               |
| Sources and APIs | `data/sources/`                                                            | One file per source: address, key, limits, terms, and its review prompt                                   |
| Fetch jobs       | `tools/refresh/jobs/`                                                      | One small program per source that has a usable API                                                        |
| Runner           | `pnpm data:refresh`                                                        | Runs the jobs, checks what they propose, writes what passes                                               |
| Impact report    | `pnpm data:impact`                                                         | Shows what a data change does to the sample households                                                    |
| Bounds report    | `pnpm data:bounds`                                                         | Shows where each official series' bounds come from; flags any now tighter than the rule asks. Never fails |
| Page watch       | `pnpm data:watch`                                                          | Notices when a source page changes, so a person re-reads it                                               |
| Staleness report | `pnpm data:stale`                                                          | Lists numbers past their review date or never verified                                                    |
| Change log       | `data/CHANGELOG.md`                                                        | Every value change: was, now, date, source, evidence                                                      |
| Generated pages  | `docs/data/`                                                               | Every number, every source and API, every assumption. Rebuilt by `pnpm data:docs`                         |
| Scheduled runs   | `.github/workflows/data-refresh.yml`, `data-stale.yml`, `links-online.yml` | Monthly refresh, weekly health report, weekly link check                                                  |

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

Two more checks stop a whole job before any of its values is looked at: a reply
that is not the shape the job was built for (see "What a job refuses" below),
and a job that reads two different values for the same figure and date.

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
- the switch is on.

**The switch.** Automatic merging is off until the repository variable
`DATA_AUTO_MERGE` is set to `on` (Settings, Secrets and variables, Actions,
Variables). Not set, empty, misspelled or `off`: every refresh pull request
waits for a person. A new repository, a fork, or a variable deleted by mistake
therefore never merges data by itself. No file changes are needed to switch it.

When a run would have qualified but the switch is not on, the pull request is
labeled `data:review` and its first lines say so: "It would qualify to merge by
itself, but automatic merging is not switched on." The same note is in the
workflow's summary under "What happens to the pull request", including on a dry
run, so you can see what a run would have done before you switch anything on.

Switch it on only after two clean runs done by hand. The words that count as
"on" (`on`, `true`, `1`, `yes`) are listed in `data/refresh-settings.yaml`.

**On this repository the switch is on** (set by the owner on 27 December 2026,
after the settings below were in place).

**What the workflow does when the answer is "auto".** It opens the pull request,
then asks GitHub to merge it once the branch's requirements are met
(`gh pr merge --auto --squash`). If GitHub has nothing to wait for, it merges
straight away; the workflow has already run the data checks and the logic tests
before opening the pull request. On this repository there is something to wait
for: the ruleset on main requires the `quality` check, so the pull request
merges only after its own CI has passed. If GitHub will not merge, the workflow
leaves a comment on the pull request and it waits for a person.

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

**How this repository is set (27 December 2026).** Set by the owner; the ruleset
and "Allow auto-merge" were read back through GitHub's API, the variable and the
secret were seen on the settings pages.

| Setting                                 | Value                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Repository variable `DATA_AUTO_MERGE`   | `on`                                                                                              |
| Secret `DATA_REFRESH_TOKEN`             | Set: the owner's fine-grained token. Pull requests from the workflows are opened as the owner.    |
| Allow auto-merge                        | On                                                                                                |
| Actions may create pull requests        | On                                                                                                |
| Ruleset `main` (active, default branch) | Requires the `quality` check; not "up to date before merging"; blocks deletions and force pushes. |
| Required review, or a code-owner rule   | None, so item 4 above does not apply.                                                             |

Order matters when setting these up from nothing: the token first, then "Allow
auto-merge" and the ruleset, and the variable last. With the variable on and no
required check, a qualifying pull request merges the moment it is opened.

First runs, 26 December 2026 (UTC). A dry run by hand reached all five services
with no failure: 203 values confirmed, 29 proposed (18 revised and 9 new
Eurostat price levels, 2 older exchange-rate quarters), held for a person. The
first run that wrote data then failed at "Run the logic tests": four tests
compared recorded replies with the live `data/` folder, which the run had just
changed. Those tests now compare recordings with the frozen fixture, with each
other, or with a pinned copy of `data/`. The next run passed, opened a pull
request labeled `data:review` as `github-actions[bot]`, and a person merged it.
The five jobs are therefore marked `live-tested`, each with that run recorded on
its source record (`job_live_run`).

The same day the three other workflows ran once by hand, all without failure.
**Data recordings** opened a pull request with the five sources' raw replies
(232 figures, all equal to the file). **Data health** stored a first fingerprint
for 52 of 80 source pages, was refused by 22 (HTTP 403, among them all eight
Social Security pages), and found 2 gone and 3 unreachable. **Source links**
found 6 dead addresses and 2 timeouts among 123. What was done about each is in
"Sources a program cannot read" and in the source records' `checked_how`.

Later that day the first real run that changed no value failed at the same step
for a different reason. All eight jobs answered (382 figures, all equal to the
file), so the run moved only the verification dates and kept the data version.
It did not rewrite that version's release snapshot, a test saw that the snapshot
no longer described the data on file, and the run stopped before opening a pull
request. A run that moves only dates now rewrites the snapshot itself, as
`pnpm data:release` does by hand. The next run finished green with all eight
jobs, which is the run recorded on the BLS, BEA and HUD source records. The run
report now has one row per source (figures read, confirmed, new, revised,
rejected); the first runs gave a total only.

27 December 2026. With the token, the ruleset and the switch in place, the first
refresh run of the day was held: BEA answered HTTP 503 to one request, its job
failed, and the rule sent the pull request to a person (it was closed unmerged).
A request answered 502, 503 or 504 is now sent once more after five seconds. The
next run was the **first automatic merge**: eight jobs, none failed, 506 figures
confirmed, none changed; the pull request was opened as the owner, GitHub held
it while `quality` ran, and merged it once `quality` passed, with no person
involved.

Still not seen on GitHub: a change held because a value is out of bounds or
revises a value on file, and a page watch that reports a change (the first run
had nothing to compare with).

### Recording raw replies

The **Data recordings** workflow runs by hand only. It runs each job's own
requests against the live services, saves every reply unedited under
`tools/refresh/fixtures/live/` with capture details beside it, and opens a pull
request with those files. It writes nothing under `data/` and merges nothing.

Run it:

1. Actions, **Data recordings**, Run workflow. Leave "source" blank for all.
2. Read the run summary: one row per source (replies saved, figures read, how
   many equal the values on file, how many differ).
3. Review and merge the pull request it opens. A figure that differs from the
   file is listed; the next refresh will propose it as a revision.

A source that has no job yet is recorded too, when it has documented requests
(`probes`) in its source file and its key is set: each request is sent and every
reply is saved, including a refusal or an error message. That is how the first
real reply from BLS, BEA and HUD gets on file, so their parsers can be written
against it. The run summary marks these rows "documented requests only; no job
yet". A request whose name ends in `-trial` carries a value that was not read on
the publisher's documentation; its `read_from` says what the guess is and which
other reply in the same run settles it.

To extend a job that already exists (a new table, a new line), add the new
request to the source's `probes` with `pending: true`. The workflow then sends
it alongside the job's own requests and saves the reply, and the job is extended
against that reply. Take the mark off once the job reads it. BEA's rents line
was added this way on 27 December 2026.

The key is used for the call only. It is taken out of every address and reply
before anything is saved, in any letter case, and if any copy is still found
after that, nothing is saved for that source and the row says so.

Run it again whenever a job fails with "the shape has changed", so the new reply
is on file before the parser is touched. On a machine that can reach the
services, `pnpm data:record` does the same without the pull request.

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

### What a job refuses

Each job is tested against a recorded reply and against copies of it with one
thing changed (`tools/refresh/jobs/hardening.test.js`). In every case the job
stops and its message says what it saw:

| What comes back                                                    | What the job does                                                       |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| An HTTP error                                                      | Stops with the status and the start of the service's own message        |
| HTTP 200 with a page of HTML, or nothing                           | Stops: "the body is not JSON" or "not an Atom feed", with how it starts |
| An error or "try again later" message inside the body              | Stops with the service's own words                                      |
| More than one page of rows                                         | Stops. A job reads one page; rows would be missing                      |
| A figure that is missing, blank, text instead of a number, or zero | Stops. It is never treated as zero and never skipped                    |
| A country, currency or series that was asked for and is not there  | Stops and names it                                                      |
| A reply for another dataset, indicator or category than asked      | Stops and names both                                                    |
| A day or cell written in a way the job does not recognise          | Stops. For the Treasury feed, every entry in the document must be read  |

Requests give up after 30 seconds and carry the project's name; both are in
`data/refresh-settings.yaml` under `network`. A failure message never carries a
key: if a service repeats the key in its error text, it is replaced with
`REDACTED` before the message reaches the report.

A stopped job is listed as "failed" in the run report and in the pull request,
with that message. The other jobs still run.

### A second source

A number can be made to depend on two sources agreeing.

- In the **parameter**, `second_source: <source id>` says "do not write this
  from a job unless a second source confirms it".
- In the **source file** of the job, `cross_check` says what the second source
  is and where (`what`, `url`, optionally `source`, `tolerance_pct` with a
  `rationale`).
- In the **job file**, `crossCheck({ fetch, env, source, today, proposals })`
  reads the same figures from that second place and returns them in the same
  form as proposals.

The runner then refuses any value the two do not agree on, and any value of a
parameter that names a second source when the job read none. The source file and
the job file must declare it together; one without the other fails the job.

**No real source uses this yet.** It is tested with made-up sources only. The
yearly IRS, SSA and CMS figures, where a second source would matter most, are
still read by a person (see "The release calendar").

## What is automated today, and what is not

This table is the honest state on 27 December 2026. "Recorded response" means a
real reply from the service, saved under `tools/refresh/fixtures/`, that the
job's tests run against.

| Source                               | Job                                   | How far it is proven                                                                                                                                                                           |
| ------------------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Treasury reporting rates of exchange | `treasury-fx.mjs`                     | Ran live from GitHub on 26 December 2026; raw replies on file (`tools/refresh/fixtures/live/`).                                                                                                |
| Eurostat price level indices         | `eurostat-price-levels.mjs`           | Ran live from GitHub on 26 December 2026; raw replies on file (`tools/refresh/fixtures/live/`). Reads the current dataset (`prc_ppp_ind_1`); see the note below.                               |
| Eurostat pensioner coefficients      | `eurostat-pensioner-coefficients.mjs` | Ran live from GitHub on 26 December 2026; raw replies on file (`tools/refresh/fixtures/live/`).                                                                                                |
| World Bank price levels              | `worldbank-price-levels.mjs`          | Ran live from GitHub on 26 December 2026; raw replies on file (`tools/refresh/fixtures/live/`).                                                                                                |
| Treasury daily real yield curve      | `treasury-real-yield.mjs`             | Ran live from GitHub on 26 December 2026; raw replies on file (`tools/refresh/fixtures/live/`).                                                                                                |
| FRED 10-year real yield              | none                                  | Not used: the same figure now comes from Treasury, which needs no key.                                                                                                                         |
| BLS consumer prices                  | `bls-cpi.mjs`                         | Written against replies recorded from GitHub on 26 December 2026 (`tools/refresh/fixtures/`), and ran live from GitHub the same day (run 52004997791). Needs `BLS_API_KEY`.                    |
| HHS poverty guidelines               | none                                  | The API refused the browser used (HTTP 403). No value entered.                                                                                                                                 |
| BEA regional prices, HUD rents       | `bea-rpp.mjs`, `hud-fmr.mjs`          | Written against replies recorded from GitHub on 26 December 2026 (`tools/refresh/fixtures/`), and ran live from GitHub the same day (run 52004997791). Need `BEA_API_KEY` and `HUD_API_TOKEN`. |
| CMS Marketplace                      | none                                  | Needs a key that expires every 60 days. Optional; nothing depends on it.                                                                                                                       |
| IRS, SSA and CMS yearly releases     | none                                  | Published as web pages. Read by a person using the source's prompt. SSA refuses GitHub's runners, so no SSA job could run there.                                                               |
| Pension plans, treaties, place costs | none                                  | Curated. Read by a person using the source's prompt.                                                                                                                                           |

The full list, with terms and keys, is generated at
[`docs/data/sources.md`](data/sources.md).

**What the first live Eurostat run proposed.** The nine European price levels on
file for 2023 and 2024 had been read from Eurostat's earlier dataset
(`prc_ppp_ind`), which stopped at 2024. The job reads the current one
(`prc_ppp_ind_1`), where Eurostat restated those years on a newer spending
classification and added 2025. The first run proposed 18 revisions (the largest
1.6 index points, the Netherlands in 2024) and nine new 2025 values; a person
merged them as data version 2026.6. Nothing in the engine uses these numbers
yet.

**Raw replies.** The recordings the job tests run against
(`tools/refresh/fixtures/`) were captured through a browser, and three were
re-typed from what it showed (`tools/refresh/fixtures/README.md` says which).
The unedited replies from the live services are now on file beside them, under
`tools/refresh/fixtures/live/`, saved by the Data recordings workflow on 26
December 2026 (see "Recording raw replies"). The older recordings have not been
replaced by them; the job tests still run against the older ones.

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
   against it (a job is never written against a guessed response). Run the
   **Data recordings** workflow (Actions, Run workflow, "source" blank). It
   sends the requests listed under `probes` in each keyed source's file from a
   GitHub runner and opens a pull request with the replies, the key replaced by
   `REDACTED`. It changes no data. This is how BLS, BEA and HUD were done (see
   "Recording raw replies"). The same can be done from your own computer with
   the keys in `.env.data-keys`:

   ```bash
   pnpm data:refresh --source bls.public-data-api --record-fixture
   ```

   A key that was just issued may need activating first: BEA sends an email with
   a link, and answers "This UserId is not active" until it is clicked.

4. **Allow the workflow to open pull requests.** Settings, Actions, General:
   "Allow GitHub Actions to create and approve pull requests".
5. **Decide on automatic merging** and set the repository settings listed under
   "Automatic merging" above, in the order given there: the token, "Allow
   auto-merge", a ruleset on main that requires the `quality` check, and only
   then the repository variable `DATA_AUTO_MERGE` set to `on`. Every change
   waits for you until that variable is on.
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

| When      | Release                                                                                               | What to update                                                  | How                                         |
| --------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------- |
| Daily     | 10-year real Treasury yield (US Treasury feed)                                                        | `econ.us.tips_10y_real_yield`                                   | Job (newest day only)                       |
| Monthly   | Consumer prices (BLS); SEC fund data sets                                                             | `econ.us.cpi_u.*` (the yearly average only)                     | Job for BLS (needs a key)                   |
| Quarterly | Treasury rates of exchange (next data expected 11 Jan 2027)                                           | `econ.fx.*`                                                     | Job                                         |
| January   | SSA Detailed Calculator update (2 Jan 2026); HHS poverty guidelines                                   | Test cases; nothing in the registry yet                         | By hand                                     |
| March     | CareScout cost of care (2 Mar 2026)                                                                   | Long-term care costs in the US places                           | By hand                                     |
| June      | Social Security Trustees report (9 Jun 2026); CMS health spending projections (24 Jun 2026); Eurostat | `us.ss.trust_fund.*`; `econ.eu.price_level.*`                   | By hand; job for Eurostat                   |
| October   | SSA cost-of-living adjustment, wage base and bend points (14 Oct 2026); HUD rents take effect 1 Oct   | `us.ss.pia.bend_points`, `us.ss.wage_base`; `econ.us.fmr_2br.*` | By hand for SSA; job for HUD (needs a key)  |
| November  | IRS tax adjustments and plan limits (13 Nov 2025); Medicare Part B premium (17 Nov 2026)              | `us.fed.*`, `us.ret.limits.*`; then roll the base year          | By hand                                     |
| December  | BEA regional price parities (10 Dec 2026; next 15 Dec 2027); Eurostat                                 | `econ.eu.price_level.*`; `econ.us.rpp.*`                        | Jobs for Eurostat and BEA (BEA needs a key) |

The base year moved to 2027 on 30 December 2026 (data version 2027.1). The 2027
figures had been on file as dated lines since 25 and 26 December: federal
brackets, standard deduction and age add-ons, capital-gains thresholds, 401(k),
IRA and HSA limits, the Roth IRA income range, the Roth catch-up wage threshold,
the Social Security bend points and wage base, the Medicare Part B premium, and
Washington DRS's factors for under 30 years of service. Each was read on its
publisher's page; the parameter's `notes` says which page and how.

Left at an earlier year on purpose, each with its reason on the record:

- **13 state income tax tables** are still the 2026 ones. See "Rolling to a new
  year", step 5.
- **Morningstar's 35-year and flexible-spending rates** are the figures for
  people retiring in 2026; the 2027 figures were not found on Morningstar's own
  pages. The 30-year rate is the 2027 one (4.1%).
- **Washington DRS** survivor factors and the 30-or-more-years table have no
  2027 line. The 2026 under-30 line was never compared with DRS's 2026 workbook
  (see the parameter's `notes`).
- **The Trustees figures** are from the 2026 report; the next is due in June.

### How the yearly federal releases are noticed

No job reads the IRS, SSA or CMS yearly pages; a person does, with each source's
prompt. Two things make sure the release is noticed:

1. **The calendar.** Every yearly number has `next_expected`. Once that date has
   passed, the weekly health report lists it under "Publisher's next release was
   due" until the new value is entered.
2. **The page watch, for the IRS and CMS only.** They publish a new page each
   year, so those sources carry a `watch_url`: the IRS page that lists each tax
   year's two releases, and Medicare's costs page. When it changes, the health
   report says so. A GitHub runner read all of them on 26 December 2026.

**Social Security has the calendar only.** SSA edits its bend-point and
wage-base pages in place, which would suit the watch, but SSA refused the GitHub
runner on every one of its pages (HTTP 403, 26 December 2026). Those sources are
marked `watch: manual`. Nothing automatic will say that an SSA page changed; the
October date in the calendar is what brings them up. See "Sources a program
cannot read".

A test (`tools/refresh/hardening.test.js`, "yearly federal releases are
noticed") fails if a yearly number loses its date, if a dated source loses its
watch address, or if a source is taken off the watch without a recorded reason.

## Rolling to a new year

Do this once the IRS and SSA have both published (usually by late November). The
steps below are what the 2027 roll took (pull request for issue 76); each says
what moved, so the next one can be checked against it.

1. **Enter the new year's values.** Run `pnpm data:stale`. The list under
   "Publisher's next release was due" is your work list. For each item, open its
   source file, give the `prompt` to a research assistant (or read the page
   yourself), and add the new year's dated line to the parameter. Set
   `last_verified`. Do this in its own pull request: nothing changes in the app
   while the base year is the old one.
2. **Move the base year.** In `data/meta.yaml` set `base_year` and set
   `data_version` to `<new year>.1` (the part before the dot is the base year).
   Run `pnpm data:build`.
3. **Re-run the federal referee.** Both scripts read the tax year from
   `base_year`:

   ```bash
   ~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_federal.py
   ~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_capital_gains.py
   ```

   The test "registry values agree with the referee's parameters" then shows
   whether the model carries the new year's law: its brackets, deduction and
   capital-gains lines must equal the registry's. If they do not, the model has
   not caught up. Put the old answers back, say so in
   `test/oracles/federal-tax/README.md`, and leave the "referee was asked for
   the base year" test failing in the pull request so the gap is seen.

4. **Replace the published examples that belong to one year.** SSA's two worked
   examples (`test/oracles/social-security/published.json`) use that year's bend
   points; read the new edition on the same two pages. A plan's own example may
   lag its table: Washington DRS's page still showed a 2026 factor in its
   example after the 2027 table was out, so that example carries `factorYear`
   and is compared with the registry's line for that year.
5. **Re-run the state tables.** In `tools/oracles/state_tax_grid.yaml` set
   `tax_year` and `require_rule_year` to the new year, then:

   ```bash
   ~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_state.py   # a few minutes
   pnpm data:state-tax
   ```

   The run writes `test/oracles/state-tax/model-output.<year>.json` and keeps
   earlier years. A state whose newest dated rule in the model is older than the
   tax year gets no numbers for the new year and **keeps its last table**; the
   app shows that table's own year, and `us.state.tax_model` lists the state
   under `carried`. In 2027 that was 13 states. To move one of them, confirm at
   its revenue department that nothing changed, record it under
   `accepted_older`, and re-run. Do not edit the grid's households in the same
   change: every year on file must use the same ones.

6. **Re-freeze and re-baseline.** Run `pnpm data:release`, `pnpm data:freeze`,
   `pnpm data:docs`, then `pnpm test`. Update each pinned result in the same
   pull request and write the cause beside it. To find the causes, apply the new
   year one group of numbers at a time (base year alone, then tax lines, then
   Social Security, and so on) and note what each step moves. In 2027:

   | Cause                                  | Sample household (net at 74) | Example household (net at 67) |
   | -------------------------------------- | ---------------------------- | ----------------------------- |
   | Base year alone                        | no change                    | no change                     |
   | Federal tax lines                      | $82,037 to $82,201           | no change (pays no tax)       |
   | Social Security bend points            | no change (statement figure) | $50,814 to $51,462            |
   | Limits, Part B premium, DRS factors    | no change                    | no change                     |
   | Morningstar 30-year rate, 3.9% to 4.1% | $82,201 to $83,226           | $51,462 to $52,116            |

   Tests name calendar years relative to the base year (`TAX_YEAR + n`), and the
   built-in households count their dates the same way, so the base year alone
   moves nothing. Keep it that way: a pinned result should move only for a
   reason in the data.

7. **Write it down.** Add a section to `data/CHANGELOG.md`: what the app now
   uses, what stayed at an earlier year and why. Run `pnpm test:data` and
   `pnpm data:impact`.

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

The example shows the shape, using a value and an address that are on file. One
record carries an `evidence` block so far: `pension.wa-drs.erf_under_30` (26
December 2026).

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
   values on file. Use the helpers in `tools/refresh/jobs/shared.mjs` to read
   the reply (`readJson`, `readBody`): they turn an HTTP error, an empty body or
   a page of HTML into a clear message. Then add cases to `hardening.test.js`:
   take the recording, change one thing, and show the job stops.
6. In the source file set `job` and `job_status: fixture-tested`. Change it to
   `live-tested` only after the job has run against the real service from
   GitHub.

## When something goes wrong

**A service that is busy.** When a service answers 502, 503 or 504, the request
is sent once more after five seconds (`network.retries` and
`network.retry_wait_seconds` in `data/refresh-settings.yaml`). BEA did this to
one request in a run on 26 and again on 27 December 2026 and answered the next
one normally. If the second try is refused too, the job fails as before and the
run's pull request waits for a person. Nothing else is retried: not a refusal,
not a missing page, not a request that got no answer in time.

| What you see                                                      | What it means                                                            | What to do                                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| A job is "failed" in the refresh report                           | The service was down, or its reply changed shape                         | Nothing changed. Re-run later. If it fails twice, call the service yourself and compare with the recording.                                   |
| A job is "skipped: no key configured"                             | Its secret is missing or empty                                           | Add or renew the secret (`pnpm data:secrets`).                                                                                                |
| A `data:auto` pull request did not merge                          | A repository setting is missing, or a rule requires a person             | Read the workflow run and "Automatic merging" above. Merge by hand if the change is right.                                                    |
| A value is "rejected: above bounds" or "moved N%"                 | The value is outside what the parameter allows                           | Open the source. If the value is right, widen the bound in the YAML in its own pull request, then re-run.                                     |
| A value is "revised"                                              | The publisher changed a figure for a date already on file                | Compare with the source and merge if right.                                                                                                   |
| "second source disagrees"                                         | A cross-check did not match, or a number that needs one had none         | Do not merge. Open both sources and find out which is wrong.                                                                                  |
| "the job read two different values for the same figure"           | One reply held two values for one date (an amended row, for example)     | Nothing changed. Open the source, see which is current, and fix the job or its `job_config`.                                                  |
| "response has N pages" or "the shape has changed"                 | The service answers differently from the recording                       | Nothing changed. Record a new reply (`--record-fixture` or by hand), compare, then update the job and its tests.                              |
| The health issue lists a number as overdue                        | Its `review_by` date has passed                                          | Re-read the source with its prompt. Update the value or just `last_verified` and `review_by`.                                                 |
| The health issue lists a page as changed                          | The page's wording changed                                               | Re-read it. Often it is a banner or date. If the numbers moved, update them by hand.                                                          |
| The health issue lists a page as "could not be read by a program" | The site refuses automated readers or shows a "prove you are human" page | Open it in a browser. Do not try to get around the check. If it always refuses, set `watch: manual` with a `watch_reason` in the source file. |
| The health issue lists a page as "not found"                      | HTTP 404 or 410: the page moved or was removed                           | Find the new address, update `url` in the source file, re-read the source.                                                                    |
| The health issue lists a page as "unreachable"                    | No answer, a timeout or a server error                                   | Usually temporary. Act if it is listed two weeks running.                                                                                     |
| The link check reports a broken link                              | A source page moved or was removed                                       | Find the new address, update `url` in the source file, re-read the source.                                                                    |

## The page watch and the link check

Both run weekly and neither changes a value.

**The page watch** (`pnpm data:watch`, in the weekly health workflow) reads each
web-page and file source and compares it with the week before. What its answers
mean:

| Answer                    | Meaning                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| stored for the first time | No earlier record. On the first run this is every page; nothing is reported as changed.    |
| unchanged                 | Same text as last time (same bytes, for a PDF or spreadsheet).                             |
| changed                   | Different text. A person re-reads the source with its prompt.                              |
| could not be read         | The site refused a program (HTTP 401, 403, 429) or showed a check page. Nothing is stored. |
| not found                 | HTTP 404 or 410.                                                                           |
| unreachable               | No answer in 30 seconds, a network failure, or a server error. Nothing is stored.          |
| read by a person only     | The source file says `watch: manual`. The watch does not call it.                          |

Three fields in a source file steer it:

- `watch: manual` with `watch_reason`: for a site that refuses programs. Say
  what happened and on which date. Twelve sources are marked after the first
  real run: the eight Social Security pages, the three STRS Ohio pages, and the
  Texas TRS early-age factors. See "Sources a program cannot read".
- `watch_url`: the address to watch when `url` is one year's release and never
  changes. The IRS and Medicare yearly sources use it (see "The release
  calendar").
- Nothing: the page at `url` is watched.

A page that is reported changed three checks in a row is flagged as probably
changing on every visit. The numbers behind all this (which answers count as
"refused", the wording that marks a check page, three in a row) are choices in
`data/refresh-settings.yaml` under `watch`, each with its reason. **None has
been tuned against a real run yet:** the first run (26 December 2026) had
nothing to compare with, so it could not report a change. After the next two
weekly runs, read the "changed" list, decide which were real, and adjust.

**A page that answers from another address.** A site that moves a page usually
forwards the old address for a while before switching it off. The watch follows
the forward and reads the page, and lists it under "Answered from another
address" with the address it ended at, every week until the source record is
updated. A forward that only adds `www.`, a trailing slash or `https` is not
listed. This covers each watched source's `url` or `watch_url`. It does not
cover `docs` pages or the page a single value was read on; the link check opens
those, and counts how many forwarded without naming them.

**The link check** (`links-online.yml`) opens the pages a person would read:
each source's `url`, `docs`, `watch_url` and sign-up page, and the page each
value was read on. The list is built by `tools/refresh/links.mjs`. API endpoints
and addresses with a key placeholder are left out on purpose: opened bare they
answer with an error and would be reported as broken links. The jobs exercise
the APIs. HTTP 401, 403 and 429 count as "there, but refuses programs".

## Sources a program cannot read

Some publishers refuse a request that comes from a program, or from a data
centre such as the one GitHub's runners live in. The weekly reports then say
"could not be read" (HTTP 401, 403 or 429, or a "verify you are human" page).
That says nothing about the page. **Do not try to get around it:** no changed
browser name, no proxy, no mirror, no solving of the check by a program. A
person reads the page instead, and the record says so.

Which sources: every record with `watch: manual`. The weekly health report lists
them with the reason and the date a person last read each. On 26 December 2026:

| Source                                                                 | What happened                                                                                      |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Eight Social Security pages (`ssa.*`, all but the calculator)          | HTTP 403 to a GitHub runner on all eight, 26 December 2026.                                        |
| `strs-ohio.eligibility`, `strs-ohio.cola`, `strs-ohio.social-security` | A "verify you are human" check on 25 December 2026; HTTP 403 to a GitHub runner the next day.      |
| `tx-trs.early-age-factors`                                             | The official file's host stopped answering in December 2026; the address on file is a republisher. |

Twelve other sources were refused once on 26 December 2026 (BLS average prices,
Colorado and Mississippi revenue, two Defense Department pages, Expatistan, HHS,
ICI, Morningstar, two OECD pages, the SEC). One refusal is not a pattern, so
they stay on the watch. Mark one `watch: manual` when it is refused two weeks
running.

### Social Security figures, step by step

What is known: SSA answered HTTP 403 to the GitHub runner on every SSA page on
file. The same pages opened through a web fetch tool the day before, so the
pages are up. Not tested: whether SSA answers the same program from a home or
office network. Even if it does, the scheduled runs happen on GitHub, so no SSA
fetch job is planned. The yearly SSA figures (bend points, wage base, full
retirement age, the Trustees dates) are read by a person.

1. **Know when.** The calendar above: October for the cost-of-living adjustment,
   wage base and bend points; June for the Trustees report. Each yearly number
   carries `next_expected`, and once that date passes the weekly health issue
   lists it under "Publisher's next release was due" until the new value is
   entered. For SSA this is the only automatic reminder.
2. **Open the source record**, for example `data/sources/ssa.bend-points.yaml`.
   `url` is the page; `prompt` says exactly what to find and how to report it.
3. **Read the page.** Either open `url` in your own browser, or give the
   `prompt` to a research assistant that can open web pages. Ask the assistant
   whether it read the live page or a stored copy, and of what date. A stored
   copy can be weeks old.
4. **Compare with the registry** (`docs/data/parameters.md`, or the YAML under
   `data/params/`). A new year's figure is a new dated line; never overwrite an
   old one. If the page does not show the figure, enter nothing.
5. **Record what was looked at**, on the parameter: `last_verified`, a line in
   `notes` naming the page and how it was read, and an `evidence` block
   (`raw-page` if you read the page yourself, `screenshot` if you saved one,
   `summary-tool` if an assistant summarised it). On the source record:
   `checked` and `checked_how`.
6. **Build and check**: `pnpm data:build`, `pnpm data:docs`, `pnpm test:data`.
   If a value changed, bump `data_version` in `data/meta.yaml`, add a section to
   `data/CHANGELOG.md`, run `pnpm data:release`, and open a pull request.

The same six steps serve any other source marked `watch: manual`.

To find out later whether a site has stopped refusing: on a branch, remove
`watch: manual` and `watch_reason` from one of its sources and run the **Data
health** workflow on that branch (Actions, Run workflow, choose the branch). Its
report says what the runner got.

Not checked: SSA also announces the October figures in a Federal Register
notice, and that site offers an API. Whether a GitHub runner can read it, and
whether three numbers a year are worth a job, is open (issue 90).

## Licences and required wording

The generated [sources page](data/sources.md) lists the terms for every source.
Three need attention:

- **Numbeo.** The licence page says commercial use, including internal business
  use, needs a paid subscription. The app credits Numbeo for cost figures. The
  owner must either confirm the use fits the free terms, buy a licence, or
  rebuild the place baskets on official indices.
- **HUD User.** Any product that uses the API must show: "This product uses the
  HUD User Data API but is not endorsed or certified by HUD User." The refresh
  has used the API since 26 December 2026, so the sentence is in the README and
  on the generated sources page. The app shows a source's wording in a plan's
  "Sources" list when that plan uses one of its numbers; no plan uses a HUD
  number yet, so the app does not show it yet.
- **FRED.** Not used. For third-party series its terms say anything beyond
  personal use needs the data owner's permission, so the real yield is read from
  the US Treasury's own feed instead. If a FRED series is ever added, any
  product that uses the API must show: "This product uses the FRED® API but is
  not endorsed or certified by the Federal Reserve Bank of St. Louis."

The app reads each source's `attribution` from the built registry, so required
wording is entered once, in the source file.

## Commands

| Command                                            | What it does                                                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm data:refresh -- --dry-run`                   | Run every job, check, report. Write nothing.                                                                |
| `pnpm data:refresh -- --source <id>`               | Run one job.                                                                                                |
| `pnpm data:refresh --source <id> --record-fixture` | Save a real response for a keyed source (key removed). Changes no data.                                     |
| `pnpm data:record`                                 | Run each job's own requests and save every raw reply under `tools/refresh/fixtures/live/`. Changes no data. |
| `pnpm data:delta`                                  | What changed since the previous release.                                                                    |
| `pnpm data:release`                                | Save a snapshot of the current data version.                                                                |
| `pnpm data:secrets`                                | Load keys from `.env.data-keys` into GitHub secrets.                                                        |
| `pnpm data:secrets -- --check`                     | Compare declared keys with the secrets on GitHub.                                                           |
| `pnpm data:impact`                                 | Compare the last commit's data with your working copy.                                                      |
| `pnpm data:impact -- --base origin/main`           | Compare with another branch.                                                                                |
| `pnpm data:watch`                                  | Check source pages for changes.                                                                             |
| `pnpm data:links`                                  | List the pages the weekly link check opens (add `-- --map` to see which source uses each).                  |
| `pnpm data:stale`                                  | List what needs a look.                                                                                     |
| `pnpm data:build` / `pnpm data:docs`               | Rebuild the registry file and the generated pages.                                                          |
| `pnpm test:data`                                   | Check the live data.                                                                                        |
