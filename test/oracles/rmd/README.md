# Required withdrawals: the Uniform Lifetime Table

- **Referee:** the federal regulation, 26 CFR 1.401(a)(9)-9, Table 2 to paragraph (c).
- **Page:** <https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/subject-group-ECFR6f8c3724b50e44d/section-1.401(a)(9)-9>
- **Read on:** 2026-12-25, by web fetch (a transcription of the page, not the raw file).
  Ages 72 to 100 were seen with the same values in a second listing the same day.
- **Answers:** `published.json`. Published, not generated. Change a value only by re-reading
  the regulation.
- **Test:** `test/oracles/rmd.test.js`.

## Result

All 29 rows in the registry (`us.ret.rmd.uniform_lifetime`, ages 72 to 100) equal the
regulation's rows. One published worked example ($100,000 at age 76 gives $4,219.41)
reproduces.

## A gap this found

The regulation's table runs to age 120. The registry stops at 100 and the app reuses the
age-100 divisor above that, which understates the required withdrawal from 101 on. The
default plan ends at 95, so few plans are affected. It is recorded as a simplification in
`data/formulas/us.rmd.yaml`. The published rows for 101 to 120 are in `published.json` ready
to add to the registry.
