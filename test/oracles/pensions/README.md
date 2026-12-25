# Pensions: examples printed by each plan

- **Referee:** worked examples and tables in each plan's own material.
- **Read on:** 2026-12-25, by web search and web fetch (a transcription of each page, not
  the raw file).
- **Answers:** `published.json`. Published, not generated: each entry carries the page
  address and the text it came from. Change a value only by re-reading its page.
- **Test:** `test/oracles/pensions.test.js`.

| Plan            | What the plan prints                                                                        | Result                                                   |
| --------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Washington DRS  | Two worked examples ($648.17 and $2,244 a month) and two factor tables                      | Match (under-30 table only to within one point)          |
| NYSTRS Tier 6   | Pension factor example, age factor table (48% at 55 to 100% at 63), one example             | Match                                                    |
| Texas TRS       | Three examples of the standard annuity ($25,300, $26,918 and $29,624 a year)                | Match                                                    |
| Texas TRS       | Early-age table in TRS Rule 29.11(b): 47% at 55 to 93% at 64; 5% a year under 62 rule       | Match at every whole age and the three monthly rows read |
| CalSTRS         | Four examples (50%, 66%, 50%, 60% of final pay); both age factor tables at every whole age  | Match                                                    |
| CalPERS         | One example (25 years at 55 pays 50%); both benefit factor charts at every whole age        | Match                                                    |
| STRS Ohio       | One example (34 years pays 74.8%)                                                           | Match                                                    |
| STRS Ohio       | Service schedule (32, 33 from June 2035, 34 from June 2037), from search excerpts only      | Applied as recorded; NOT read on the live page           |
| Military        | Three examples (60% at 24 years, 50% and 40% at 20 years); the cost-of-living rule in words | Match                                                    |
| FERS            | Three worked examples ($16,200, $19,800 and $22,500 a year); the rule and age table          | Match                                                    |

## How each page was read (2026-12-25)

- **Live in a browser:** the CalPERS Local Miscellaneous 2% at 55 chart.
- **Through a web fetch tool, usually from a stored copy:** everything else. The tool returns
  a transcription, not the raw file; each entry in `published.json` says so.
- **Not opened at all:** STRS Ohio's live pages (a human check blocks automated readers) and
  the Washington DRS factors workbook (a spreadsheet the tools could not open).

## Corrected after these were read

- **NYSTRS early retirement (audit claim 4).** The registry once held 73% at 55 and 94% at
  61. It now follows the printed rule, 6.5% a year before 63.
- **Texas TRS early retirement.** The app once cut a flat 5% a year below 65 (and 2% a year
  below 50 for 30 years). It now follows TRS's table and the 5%-a-year-under-62 rule for
  Tier 5.

## Published but not used

- **FERS:** OPM's letter 21-102 also pays the same person on 29 years and 8 months of
  service ($22,250) while eligibility still rests on 30 years. The app uses one service
  figure for both eligibility and the amount, so it cannot represent that case.
- **NYSTRS:** two further examples on the same page (age 55 with 23 years; age 59 with 27
  years) cannot be reproduced from the whole-year ages and service printed with them, so
  they are recorded and not tested.
- **Washington DRS:** an example for the gentler early-retirement schedule that applies to
  members who joined before May 1, 2013. The app does not model that schedule.
- **Texas TRS:** the published member is in an older tier than the one the app models, so
  only the standard annuity formula is compared.

## Not settled

- **STRS Ohio service requirement.** Stored copies of the plan's pages say 34 years; search
  excerpts of the plan's newer pages say 32 years through May 1, 2035, then 33, then 34 from
  June 1, 2037 (board action of March 2026). The registry holds the newer schedule and marks
  it not verified. Someone should read the live page.
- **NYSTRS, 30 years of service, retiring before 58.** NYSTRS's pages on the 2026 law say 58
  with 30 years is unreduced; they do not say how a 30-year member who retires at 55 to 57 is
  cut. The app measures that cut from 63.
- **Washington DRS, under 30 years.** The four-decimal factors are in a workbook that could
  not be opened. Age 55 matches the worked example; the rest are within a point of the page.
