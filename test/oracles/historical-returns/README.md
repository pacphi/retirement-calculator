# Historical returns: Shiller's US stock market data

- **Source:** Robert Shiller's US stock market data, <https://shillerdata.com/>, taken from
  the DataHub "core" copy at <https://github.com/datasets/s-and-p-500> (`data/data.csv`).
  That repository describes itself as a tidied CSV of Shiller's workbook, refreshed monthly,
  and is licensed ODC-PDDL-1.0 (public domain dedication).
- **Downloaded:** 2026-12-25. 1,872 monthly rows, January 1871 to December 2026.
- **Input file:** `shiller-monthly.csv` (a byte-for-byte copy; SHA-256
  `fbc16004c823bea62372940ca733ead0a84a1f24d8a55862ef059f63551ecf1d`).
- **Answers:** `annual-real-stock-returns.json`. Generated. Never edit by hand.
- **Generator:** `tools/oracles/shiller_annual_returns.mjs` (plain Node, no packages).
- **Test:** `test/oracles/historical-replay.test.js`.

## Method

For each calendar year with a January price at both ends and twelve dividend figures:

```text
total return = (price next January + dividends paid in the year) / price this January
real return  = total return x (CPI this January / CPI next January) - 1
```

Dividends paid in the year are the sum of the twelve monthly "annualised dividend" values
divided by 12. Shiller's monthly prices are averages of daily closes, so these are not
exact calendar-year returns. The series runs from 1871 to 2025 (155 years); the generator
stops at the first year Shiller has not finished.

## What it is used for

1. **A check on the series itself.** Its average for 1900 to 2025 is within half a point of
   the 6.6% a year above inflation that the UBS Global Investment Returns Yearbook reports
   for US shares, the figure quoted in the December 2026 audit.
2. **A replay.** Every full-length stretch of history is played through the engine for the
   default plan. The test asserts only things that must hold whatever the plan is: no broken
   numbers, no negative balance, the order of good and bad years changes the outcome, and a
   stretch that is better in every year never ends with less.

## A second generated file: mixes of shares and bonds

`mix-real-returns.json` is written by `tools/oracles/shiller_mix_returns.mjs` from the same
input file. For each stock share (0%, 40%, 60%, 80%, 100%) it gives the yearly real return and
the yearly swing (standard deviation of log returns) of a mix of US shares and 10-year
Treasury bonds, rebalanced each January, 1900 to 2025.

- **What uses it:** the registry's yearly swing for each return preset
  (`model.returns.volatility.conservative`, `.balanced`, `.growth`). A test keeps the registry
  equal to this file, so the parameter cannot drift from the data.
- **What does not use it:** the presets' returns. Those come from the published 6.6% and 1.6%
  figures (see `data/params/econ/historical-returns.yaml`).
- **Caveat:** Shiller's file has no bond price index. Bond returns here are approximated from
  the 10-year yield (buy at par in January, sell a year later as a 9-year bond at the new
  yield). The result, 1.4% a year above inflation, is close to the published 1.6% but it is an
  estimate.

## What it is not

It is **not** a referee for the "money lasts" odds or for the return presets. The series is
US shares only, with no bonds and no fees, and a result depends on the default plan. So no
success rate or dollar figure from the replay is asserted or published.

## Refresh

```bash
curl -o test/oracles/historical-returns/shiller-monthly.csv \
  https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv
node tools/oracles/shiller_annual_returns.mjs
node tools/oracles/shiller_mix_returns.mjs
pnpm test:oracles
```

Then update the download date, row count and SHA-256 above. If the yearly swing figures
changed, update `model.returns.volatility.*` in the registry to match (a test will tell you).
