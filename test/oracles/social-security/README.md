# Social Security: numbers printed by SSA

- **Referee:** the Social Security Administration's own pages.
- **Read on:** 2026-12-25, by web fetch and web search. The fetch tool returns a
  transcription of a page, not the raw file.
- **Answers:** `published.json`. Published, not generated: each entry carries the page
  address and the text it came from. Change a value only by re-reading its page.
- **Test:** `test/oracles/social-security.test.js`.

| What                                         | Page                                                               | Used for                                   |
| -------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------ |
| Benefit by starting age, born 1960 or later  | <https://www.ssa.gov/benefits/retirement/planner/1960.html>        | 61 monthly ages, worker and spouse columns |
| Benefit calculation example, case A, 2026    | <https://www.ssa.gov/oact/progdata/retirebenefit2.html>            | The 90/32/15 formula with 2026 bend points |
| Maximum earner retiring at 62 in 2026        | <https://www.ssa.gov/OACT/cola/examplemax.html>                    | Formula plus early claiming, end to end    |
| Delayed retirement credit rate               | <https://www.ssa.gov/benefits/retirement/planner/delayret.html>    | Hand-derived late-claiming cases           |

## Things to know

- **The worked-example page has moved on a year.** On 2026-12-25 the live page showed the
  2027 edition (case A: average earnings $6,072, bend points $1,340 and $8,077). The 2026
  case A used here was read from the search engine's copy of the 2026 edition. It only
  applies while the registry holds 2026 bend points; the test checks that first. When the
  base year rolls to 2027, replace it with the 2027 case from the live page.
- **Only like is compared with like.** The app estimates the full benefit from today's
  income; SSA starts from a 35-year average of indexed earnings. So the formula is tested
  from a given monthly average, not from an earnings history.
- **Rounding.** SSA rounds a full benefit down to the dime and a payment down to the
  dollar. The app does not round. The tests allow exactly that difference and no more.

## Not run

The SSA Detailed Calculator (AnyPIA) has a batch version and sample cases, and would referee
the full earnings-history calculation. It is a Windows program on ssa.gov; the build machine
can reach only package registries and GitHub, so it could not be downloaded or run. No AnyPIA
answers exist here.
