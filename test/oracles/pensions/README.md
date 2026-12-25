# Pensions: examples printed by each plan

- **Referee:** worked examples and tables in each plan's own material.
- **Read on:** 2026-12-25, by web search and web fetch (a transcription of each page, not
  the raw file).
- **Answers:** `published.json`. Published, not generated: each entry carries the page
  address and the text it came from. Change a value only by re-reading its page.
- **Test:** `test/oracles/pensions.test.js`.

| Plan            | What the plan prints                                                           | Result on this branch                                        |
| --------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Washington DRS  | Two worked examples ($648.17 and $2,244 a month) and two factor tables         | Match                                                        |
| NYSTRS Tier 6   | Pension factor example, age factor table (48% at 55 to 100% at 63), one example | Pension factor matches. Age factors fail: see below          |
| Texas TRS       | Two examples of the standard annuity ($25,300 and $26,918 a year)              | Match (unreduced formula only)                               |
| CalSTRS         | Three examples (50%, 66%, 50% of final pay) and six age factors                | Match                                                        |
| CalPERS         | One example (25 years at 55 pays 50%)                                          | Match                                                        |
| STRS Ohio       | One example (34 years pays 74.8%)                                              | Match                                                        |
| Military        | Three examples (60% at 24 years, 50% and 40% at 20 years)                      | Match                                                        |
| FERS            | The rule in words; no worked dollar example found                              | Rule checked as a rule, not as a referee case                |

## Known failure: NYSTRS early retirement (audit claim 4)

NYSTRS prints an age factor of 48% at 55, rising 6.5 points a year to 100% at 63. The
registry holds 73% at 55 and 94% at 61. Two tests cover this and both use `it.fails`. When
the correction merges, change them to `it`.

## Published but not used

- **NYSTRS:** two further examples on the same page (age 55 with 23 years; age 59 with 27
  years) cannot be reproduced from the whole-year ages and service printed with them, so
  they are recorded and not tested.
- **Washington DRS:** an example for the gentler early-retirement schedule that applies to
  members who joined before May 1, 2013. The app does not model that schedule.
- **Texas TRS:** the published member is in an older tier than the one the app models, so
  only the standard annuity formula is compared.

## Things this turned up that are not settled

- **STRS Ohio service requirement.** The plan page read on 2026-12-25 says a full pension is
  available "at any age with 34 years of service". The registry holds 32 years. Neither was
  resolved against the board's current rule.
- **Texas TRS early retirement.** The app cuts a flat 5% a year below 65. TRS's own guide
  says the cut is actuarial and "may be as great as 53%". The two were not compared.
