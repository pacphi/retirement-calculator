# Federal income tax: PolicyEngine US

- **Referee:** [PolicyEngine US](https://pypi.org/project/policyengine-us/), an open-source
  model of US taxes and benefits.
- **Version:** `policyengine-us` 2.276.19 with `policyengine-core` 3.50.3, Python 3.13.
- **Run on:** 2026-12-25.
- **Answers:** `vectors.json` (204 households, tax year 2026). Generated. Never edit by hand.
- **Generator:** `tools/oracles/policyengine_federal.py`.
- **Test:** `test/oracles/federal-tax.test.js`.

## What was asked

A fixed grid, no randomness: 6 kinds of household times 34 income mixes.

- Households: single at 60; single at 67; married at 60 and 60; married at 67 and 60;
  married at 67 and 67; married at 72 and 66.
- Income mixes: wages, pension, IRA withdrawals and Social Security in amounts from $0 to
  $700,000, chosen to cross every tax bracket, both Social Security taxation lines, and the
  senior deduction's phase-out range.
- Outputs: adjusted gross income, taxable Social Security, standard deduction (including the
  age 65 add-on), the temporary senior deduction, taxable income, income tax before credits.

The households have no capital gains, credits, itemized deductions, self-employment or
dependants, because the app does not model those. They live in Texas, which has no state
income tax.

## What the rules rest on

The generator also reads PolicyEngine's own 2026 parameters and stores them in
`vectors.json` under `policyengineParameters2026`: the seven bracket rates and thresholds,
the standard deduction, the age 65 add-on, the $6,000 senior deduction with its 6% phase-out
from $75,000 (single) and $150,000 (joint), and the Social Security taxation lines. All were
present for 2026. The test checks them against this project's registry, so the two sources
have to agree on the data as well as the arithmetic.

## Result on this branch

- 186 of 204 households match within $1 on all five outputs.
- 18 households do not: couples who are both 65 or older with $150,000 to $350,000 of income.
  The app phases the $6,000 senior deduction out once on the combined $12,000; PolicyEngine,
  like the law, reduces each spouse's $6,000 separately. This is audit issue 1. Those cases
  are in one `it.fails` test. When the fix merges, change `it.fails` to `it`.

## Refresh

```bash
python3 -m venv ~/.venvs/nest-oracles      # keep it outside the repository
~/.venvs/nest-oracles/bin/pip install policyengine-us
~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_federal.py
pnpm test:oracles
```

Refresh when the base year rolls (change `YEAR` in the generator) or when a tax rule
changes. Commit the new `vectors.json` and update the version above.
