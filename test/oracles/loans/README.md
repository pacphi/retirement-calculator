# Loan payment: a sample disclosure printed by the CFPB

- **Referee:** the Consumer Financial Protection Bureau's completed sample Loan Estimate,
  form H-24(B) (dated February 7, 2014).
- **Page:** <https://files.consumerfinance.gov/f/201403_cfpb_loan-estimate_fixed-rate-loan-sample-H24B.pdf>
- **Read on:** 2026-12-25, by web fetch (a summary with quotes from a stored copy, not the
  raw file).
- **Answers:** `published.json`. Published, not generated. Change a value only by re-reading
  the form.
- **Test:** `test/oracles/loans.test.js`.

## Result

A $162,000 loan for 30 years at 3.875% has a monthly principal and interest payment of
$761.78 on the form; the app's `monthlyPI` gives the same to the cent. The form says $15,773
of principal is paid off in five years; the app's `remainingBalance` after 60 payments
leaves the same amount paid off, to the dollar.

## What this does not cover

One fixed-rate loan. The form's mortgage insurance, escrow and loan costs are not modeled
by the app and are not compared. Rent, property tax, insurance and upkeep in the housing
calculation are the user's entries or this project's choices and have no outside referee.
