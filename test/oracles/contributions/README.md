# Roth IRA income phase-out: the IRS's illustrated worksheet

- **Referee:** IRS Publication 590-A (2025), chapter 2, "Worksheet 2-2. Example—Illustrated".
- **Page:** <https://www.irs.gov/publications/p590a>
- **Read on:** 2026-12-25, by web fetch in parts (a summary of a stored copy, not the raw
  page).
- **Answers:** `published.json`. Published, not generated. Change a value only by re-reading
  the publication.
- **Test:** `test/oracles/contributions.test.js`.

## Result

For a single filer with a modified income of $151,000 in 2025 (phase-out $150,000 to
$165,000) and a $7,000 limit, the worksheet gives $6,531 before rounding and $6,540 after.
The app gives $6,533.33. The app is within $10 of the worksheet, which is the worksheet's
own rounding step.

## The difference, stated plainly

The worksheet rounds the ratio to three decimals, rounds the result up to the next $10 and
never goes below $200. The app applies the straight-line share with no rounding. So the
app can allow up to $10 less than the IRS worksheet, and near the top of the range it
allows a few dollars where the worksheet allows $200. This is recorded as a simplification
in `data/formulas/contributions.limits.yaml`.

## A conflict in the source

The example paragraph above the worksheet says the income is $150,000 and the answer is
$6,530. The worksheet itself shows $151,000 and $6,540, and its lines add up. The worksheet
is used; the paragraph is not.

## What this does not cover

The yearly limits themselves are data (compared with the IRS release). How savings are
split between accounts and spouses is this project's choice and has no outside referee.
