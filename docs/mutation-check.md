# Mutation check: would the tests notice a mistake?

A test suite can be large and still miss an error. This check answers one question for the
federal tax and Social Security code: if someone made a small, realistic mistake, would any
test fail?

It works by making the mistake on purpose. Each deliberate mistake is called a mutant. If a
test fails, the mutant is "killed", which is the good outcome. If every test still passes,
the mutant "survived", and a test is missing.

## What is here

| File                                      | What it is                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| `tools/mutation/mutants.mjs`              | The list of 40 mistakes, each with a plain statement of what it gets wrong.         |
| `tools/mutation/hand-mutants.mjs`         | The script that tries them one at a time.                                           |
| `tools/mutation/vitest.mutants.config.js` | Test settings that serve a changed copy of one file. The real file is never edited. |
| `src/finance/mutation-guards.test.js`     | The tests added because a mutant survived.                                          |
| `tools/mutation/mutants.test.js`          | A quick test that every mutant still fits the current code (runs with `pnpm test`). |

## How to run it

```bash
node tools/mutation/hand-mutants.mjs                 # all 40, a few minutes
node tools/mutation/hand-mutants.mjs --only ss-tax   # only ids containing "ss-tax"
node tools/mutation/hand-mutants.mjs --list          # list them
```

It exits 0 when every mutant is killed and 1 when one survives. It is run by hand; it is
not part of CI and not scheduled.

## Result on 2026-12-25

Scope: `src/finance/tax.js` (23 mutants) and `src/finance/socialSecurity.js` (17 mutants),
each run against the test files that cover that module (listed in `mutants.mjs`).

- **First run, before any new test: 36 killed, 4 survived.**
- **After adding four tests: 40 killed, 0 survived.**

The four that survived, and the test that now catches each:

| Mistake                                                                                | Why nothing noticed                                                   | Test added                                                   |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------ |
| The 15% capital-gains band measured from ordinary income instead of from the 0% line   | No test had a gain large enough to reach the 20% rate with low income | A gain $100,000 past the second line, no ordinary income     |
| Taxable Social Security: the first-tier amount not limited to half the benefit         | No test had a small benefit with income just over the second line     | Two cases worked by hand through the IRS worksheet steps     |
| A single filer counted as 65 only from age 66                                          | No test had a single filer aged exactly 65                            | Ages 64 and 65 side by side                                  |
| Both spouses' income-based Social Security estimates taken from the first spouse's pay | Every test with two estimates gave both spouses similar handling      | Two different incomes, each estimate checked against its own |

The expected values in the new tests are worked by hand from the published rule, with the
steps in a comment. They are guards, not outside referee cases.

## What this does and does not show

- It shows that these 40 specific mistakes are caught. It is not a score for the whole
  module: the list is hand-picked, not exhaustive.
- Changes that cannot alter any result were left out on purpose, because no test could
  ever catch them. Examples: `>` for `>=` where the extra case adds zero (income exactly on a
  bracket line; income exactly on the first Social Security line; exactly 36 months early).
- The fuller, automatic tool is Stryker (`pnpm test:mutation`, settings in
  `stryker.conf.json`). It was **not run** for this check: it takes much longer, and the
  build machine had two shared cores. Its list of files does not yet include
  `src/finance/residenceTax.js`, `src/data/registry.js` or `tools/refresh/lib.mjs`.
- Not covered here: pensions, withdrawals, the simulation, state tax, the registry resolver
  and the refresh tooling.

## Adding a mutant

Add an entry to `tools/mutation/mutants.mjs`: an id, the file, the exact text to find (it
must occur once, or say which occurrence with `nth`), the replacement, and the mistake in
plain words. Run it with `--only <id>`. If it survives, write the test that kills it in
`src/finance/mutation-guards.test.js` and run it again.
