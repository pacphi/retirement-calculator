# Social Security: numbers printed by SSA

- **Referee:** the Social Security Administration's own pages.
- **Read on:** 2026-12-25 (the claiming table and the delayed credit) and 2026-12-30 (the
  two worked examples for 2027), by web fetch. The fetch tool returns a transcription of a
  page, not the raw file.
- **Answers:** `published.json`. Published, not generated: each entry carries the page
  address and the text it came from. Change a value only by re-reading its page.
- **Test:** `test/oracles/social-security.test.js`.

| What                                         | Page                                                               | Used for                                   |
| -------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------ |
| Benefit by starting age, born 1960 or later  | <https://www.ssa.gov/benefits/retirement/planner/1960.html>        | 61 monthly ages, worker and spouse columns |
| Benefit calculation example, case A, 2027    | <https://www.ssa.gov/oact/progdata/retirebenefit2.html>            | The 90/32/15 formula with 2027 bend points |
| Maximum earner retiring at 62 in 2027        | <https://www.ssa.gov/OACT/cola/examplemax.html>                    | Formula plus early claiming, end to end    |
| Delayed retirement credit rate               | <https://www.ssa.gov/benefits/retirement/planner/delayret.html>    | Hand-derived late-claiming cases           |

## Things to know

- **The worked examples belong to one year.** Both use that year's bend points, so they
  apply only while the registry's base year is the same year; the test checks that first.
  They were replaced with SSA's 2027 examples when the base year rolled to 2027. At the
  next roll, read the new edition on the same two pages and replace them again.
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
