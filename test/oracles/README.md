# Outside referees

These tests compare the app's calculations with answers that come from somewhere else: an
independent calculator, or a worked example printed by the authority that owns the rule.
The rules are simple.

1. **Nothing here is made up.** Every expected value was produced by a named tool or read
   on a named page. Each folder's README says which, when, and how.
2. **Answer files are never edited by hand.** A generated file is refreshed by re-running
   its script. A published file is refreshed by re-reading its page.
3. **A referee that could not be run is recorded as not run.** No number stands in for it.
4. **A known failure is marked, not hidden.** A test that fails because of an open audit
   issue uses `it.fails` with the issue named. When the fix merges, change it to `it`.

Run them with `pnpm test:oracles`. They need no network and take a few seconds, so they
also run as part of `pnpm test`.

## What is refereed (as of 2026-12-25)

| Calculation                         | Referee                                                  | Kind      | Status                                                                                   |
| ----------------------------------- | -------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------- |
| Federal income tax and deductions   | PolicyEngine US 2.276.19                                 | generated | Run: 204 households. 186 match; 18 are audit issue 1 and sit behind `it.fails`.          |
| Taxable Social Security             | PolicyEngine US 2.276.19                                 | generated | Run: all 204 households match.                                                           |
| Claiming early (worker and spouse)  | SSA table for people born 1960 or later                  | published | Run: all 61 monthly ages match, both columns.                                            |
| Social Security benefit formula     | SSA worked examples for 2026                             | published | Partly run: 2 published cases reproduce.                                                 |
| Social Security, full work history  | SSA Detailed Calculator (AnyPIA)                         | —         | Not run: a Windows program that could not be fetched or run on the build machine.        |
| Required withdrawals                | 26 CFR 1.401(a)(9)-9, Uniform Lifetime Table             | published | Run: all 29 registry rows match the regulation.                                          |
| Washington DRS pension              | Examples and tables on the DRS TRS Plan 2 page           | published | Run: 2 examples and the 30-year table match.                                             |
| NYSTRS Tier 6 pension               | Age factor table and examples on NYSTRS's Tier 6 page    | published | Run: the early-retirement factors fail (audit claim 4) and sit behind `it.fails`.        |
| Texas TRS pension                   | Worked examples printed by Texas TRS                     | published | Partly run: the unreduced formula only.                                                  |
| CalSTRS pension                     | "The Age Factor" and presentation slides                 | published | Run: 3 examples and 6 age factors match.                                                 |
| CalPERS pension                     | Worked example in CalPERS PERSpective                    | published | Partly run: 1 example.                                                                   |
| STRS Ohio pension                   | Worked example on the plan's Defined Benefit page        | published | Partly run: 1 example.                                                                   |
| Military retired pay                | Examples printed by the Army and Department of Defense   | published | Run: 3 examples match.                                                                   |
| FERS pension                        | Worked examples printed by OPM                           | published | Run: 3 examples match.                                                                   |
| Loan payment and balance            | CFPB sample Loan Estimate, form H-24(B)                  | published | Partly run: the payment and the five-year balance match. Other housing costs: none.      |
| Roth IRA income phase-out           | IRS Publication 590-A (2025), Worksheet 2-2 illustrated  | published | Partly run: within the worksheet's $10 rounding step. Savings split: none.               |
| Returns and "money lasts" odds      | Shiller US stock market data, 1871 to 2025               | generated | Partly run: real history is replayed for sane behavior. The odds are not refereed.       |
| Yearly swing of each return preset  | Shiller data: shares and 10-year Treasury yields         | generated | Run: the registry figures equal the measured swing of 40%, 60% and 80% stock mixes.     |
| Capital gains tax                   | PolicyEngine US                                          | generated | Run: 64 households with long-term gains match within $1.                                 |
| State income tax                    | none independent (PolicyEngine US is the source)         | —         | None exists. The tables come from the model, so it cannot referee them. See `state-tax/README.md`. |
| Foreign tax                         | none found                                               | —         | None exists.                                                                             |

`docs/data/formulas.md` shows the same status beside every calculation, with what each one
leaves out.

## Folders

| Folder                | Answer file                      | Made by                                        |
| --------------------- | -------------------------------- | ---------------------------------------------- |
| `federal-tax/`        | `vectors.json`                   | `tools/oracles/policyengine_federal.py`        |
| `social-security/`    | `published.json`                 | transcribed from ssa.gov                       |
| `rmd/`                | `published.json`                 | transcribed from the eCFR                      |
| `pensions/`           | `published.json`                 | transcribed from each plan's own pages         |
| `historical-returns/` | `annual-real-stock-returns.json` | `tools/oracles/shiller_annual_returns.mjs`     |
| `historical-returns/` | `mix-real-returns.json`          | `tools/oracles/shiller_mix_returns.mjs`        |
| `federal-tax/`        | `capital-gains-vectors.json`     | `tools/oracles/policyengine_capital_gains.py`  |

## Hand-derived cases

A few checks are worked out by hand from a published rule rather than read as a finished
number. They are labeled "derived by hand" in the test, kept apart from referee cases, and
used only for rules the December 2026 audit already verified. Today there is one group:
claiming Social Security late (8% a year from 67, stopping at 70), derived from the rate SSA
prints.
