# Engine speed

The projection and the what-if run execute in the visitor's browser, often on a
phone. This page says how speed is watched and how to change the limits.

## Two tools

| Tool | What it does | Can it fail a build? |
| --- | --- | --- |
| `pnpm test` (`test/work/workBudget.test.js`) | Counts the engine's work per simulated year and compares it with a budget. | Yes |
| `pnpm bench` (`tools/bench/bench.mjs`) | Prints how long one plan and a 1,000-path what-if run take on this machine. | No |

A clock gives a different answer on every machine and under every load, so the
check that can fail counts work instead of time. The same plan produces the same
counts everywhere.

## What is counted

The guard wraps three modules and counts the calls the rest of the engine makes
into them (`test/work/counters.js`):

- **Registry value lookups** (`param`, `paramEntry`, `paramIndexation`,
  `hasParam`, `realIndexFactor`).
- **Registry provenance lookups** (`paramMeta`, `provenance` and the other
  "where does this number come from" functions). These are for the screen.
- **Federal tax calculations** (`calculateFederalTaxYear`). The withdrawal
  solver tries several withdrawals for each year, so there are many per year.
- **Simulated years**: the rows every `simulate()` run returns. One plan is six
  projections; a what-if run is one projection per path.

Calls a module makes to itself are not counted.

## The budget

The ceilings are our choice (`test/work/budget.js`): about one and a half times
the highest count measured on the two built-in households on 2026-12-25.

| Count, per simulated year | Example household | Sample: couple retiring abroad | Budget |
| --- | --- | --- | --- |
| Registry value lookups, one plan | 84.0 | 143.0 | 250 |
| Registry value lookups, what-if run (100 paths) | 94.3 | 161.9 | 250 |
| Federal tax calculations, one plan | 13.8 | 23.0 | 40 |
| Federal tax calculations, what-if run (100 paths) | 15.4 | 26.1 | 40 |
| Provenance lookups made by the engine (total) | 0 | 0 | 0 |

The guard also checks that doubling the paths doubles the simulated years, and
that the same plan costs the same work on a second run.

## What it catches, and what it does not

It was tried against the slowdown that reached pull request #74: putting the
provenance lookup back inside the yearly tax loop makes the guard fail
("expected 22900 to be 0").

It catches work added to every simulated year: a new lookup in the loop, a
solver that needs many more tries, a second pass over the years.

It does not catch a function that still runs the same number of times but
became slower inside, such as a lookup that copies a large object. For that,
run `pnpm bench` before and after the change on the same machine. CI prints the
same timings in each run's summary ("Engine timings"), without a limit.

## Timings seen

On the two-core development machine on 2026-12-25 (Node 26.15.1, data version
2026.4, other work running at the same time), fastest of five runs:

| | Example household | Sample: couple retiring abroad |
| --- | --- | --- |
| One plan (six projections) | 2.0 ms | 3.8 ms |
| What-if run, 1,000 paths | 346 ms | 667 ms |

These are a record of one machine, not a target.

## Raising a budget on purpose

A new feature may honestly need more work per year. Change the number in
`test/work/budget.js`, update the table above with the new measured counts, and
say why in the commit message.

## Test speed

jsdom keeps the style rules of every page a test has unmounted, and role
queries slow down as the rules pile up. `test/setup.js` empties each `<style>`
before unmounting (`test/emptyStyles.js`), and `test/emptyStyles.test.jsx`
counts the rules to make sure none are left behind.
