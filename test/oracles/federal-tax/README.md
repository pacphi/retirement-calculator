# Federal income tax: PolicyEngine US

- **Referee:** [PolicyEngine US](https://pypi.org/project/policyengine-us/), an open-source
  model of US taxes and benefits.
- **Version:** `policyengine-us` 2.276.19 with `policyengine-core` 3.50.3, Python 3.13.
- **Run on:** 2026-12-30 (first run 2026-12-25, for tax year 2026).
- **Answers:** `vectors.json` (204 households, tax year 2027, the base year). Generated. Never edit by hand.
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

The generator also reads PolicyEngine's own parameters for the tax year and stores them in
`vectors.json` under `policyengineParameters`: the seven bracket rates and thresholds,
the standard deduction, the age 65 add-on, the $6,000 senior deduction with its 6% phase-out
from $75,000 (single) and $150,000 (joint), and the Social Security taxation lines. All were
present for 2027, and the bracket lines, standard deduction, add-on and capital gains lines
equal IRS Rev. Proc. 2026-35 as held in the registry. The test checks them against this project's registry, so the two sources
have to agree on the data as well as the arithmetic.

## Result on this branch

- All 204 households match within $1 on all five outputs (tax year 2027).
- 18 of them are couples who are both 65 or older with $150,000 to $350,000 of income. Until
  the December 2026 audit fix (issue 1) the app phased the $6,000 senior deduction out once
  on the combined $12,000; the law, and PolicyEngine, reduce each spouse's $6,000 separately.
  They are kept as their own test so that fix stays visible.

## Refresh

```bash
python3 -m venv ~/.venvs/nest-oracles      # keep it outside the repository
~/.venvs/nest-oracles/bin/pip install policyengine-us
~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_federal.py
pnpm test:oracles
```

Refresh when the base year rolls or when a tax rule changes. Both generators read the tax
year from `base_year` in `data/meta.yaml`, and a test fails until the answers on file are
for the base year. Commit the new `vectors.json` and update the version above.

## Long-term capital gains (a second set of answers)

- **Answers:** `capital-gains-vectors.json` (64 households, tax year 2027). Generated. Never
  edit by hand.
- **Generator:** `tools/oracles/policyengine_capital_gains.py`, same PolicyEngine version, run
  on 2026-12-30.
- **Grid:** 4 kinds of household (single at 60 and 67; married at 60 and 60, and at 67 and 67)
  times 16 mixes of pension, IRA withdrawals, Social Security and long-term capital gains from
  $10,000 to $150,000.
- **Kept out on purpose:** every household is below the income where the 3.8% net investment
  income tax starts, because the app does not model that tax. The generator stops if
  PolicyEngine reports any of that tax, or any alternative minimum tax, for a case.
- **Result:** adjusted gross income, taxable Social Security, taxable income, the tax on the
  gains and income tax before credits all match within $1 for all 64 households.
- **Parameters:** the generator stores PolicyEngine's own capital gains lines and rates for the
  tax year;
  a test checks they equal the registry (`us.fed.capital_gains.*`).
