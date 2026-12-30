# State income tax tables

**PolicyEngine US is the source here, not a referee.** The app has no state tax code of its
own to check. It holds a table per state that the model computed, and reads between the
table's points. So nothing in this folder shows the tables are *right*. The tests show three
narrower things: the registry holds exactly what the model said, the app returns the model's
figure at every table point, and how far the app's reading between points lands from the
model.

An independent check would be a state revenue department's own form or calculator, worked
for a few households. **None has been done.**

## Files

| File                        | What it is                                                                                         | Made by                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `model-output.<year>.json` | The model's answers for one tax year: a table per state filled that year, the example households, and 40 accuracy-check households per state. One file per tax year; earlier years are kept (2026 and 2027 are on file). | `tools/oracles/policyengine_state.py`   |
| `old-curated-profiles.json` | The hand-set flat-rate profiles used until December 2026, kept as a record                         | written once on 2026-12-25; not updated |

No file here is edited by hand. The settings behind the model output are in
`tools/oracles/state_tax_grid.yaml`.

## The runs on file

| Tax year | Run on | Model | States filled | Households asked |
| --- | --- | --- | --- | --- |
| 2026 | 2026-12-25 | PolicyEngine US 2.276.19 | 46 | 106,996 |
| 2027 | 2026-12-30 | PolicyEngine US 2.276.19 | 33 | 76,758 |

- Same households in both years: the table (2 filing statuses, 5 age bands, 7 kinds of
  income at 8 income levels plus zero, 4 Social Security levels), 6 example households and 40
  accuracy-check households per state. Output variable: `state_income_tax`.
- The base year is 2027. The app uses a state's 2027 table when there is one. 33 states have
  one: 26 with an income tax and the 7 with none (the model returns zero there).
- **13 states keep their 2026 table**: Arkansas, Connecticut, Kentucky, Louisiana, Maryland,
  Missouri, New Mexico, North Dakota, Ohio, Oklahoma, South Carolina, Utah and West Virginia.
  The newest dated rule in the model's files for each is 2026, so the 2027 run took no numbers
  for them. The app says "for tax year 2026" beside their figures, and the registry lists them
  under `carried` in `us.state.tax_model`.
- A 2027 table is the model's answer on the day it was run. States that index their brackets
  publish the 2027 figures during 2027, so for those the model's 2027 lines are its own
  projection, not the state's.

## States not filled for 2027, and states with no income tax

For each state the script records the newest dated rule in the model's own parameter files. A
state is filled only when that year is at least the tax year. A newer date shows the state's
files were updated for that year; it does not prove every change is in the model. An older
date may only mean the law has not changed, but nobody has confirmed that, so those states
get **no numbers from the model for that year**. A state filled in an earlier year keeps that
year's table.

| State | Newest dated rule in the model | Filled for 2027? | The app uses | Why |
| --- | --- | --- | --- | --- |
| Alabama | 2023 | **no** | no model table (a hand-set rate, or not offered) | The newest dated rule in the model's files for this state is 2023, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Alaska | no files | yes | 2027 table (all zero) | The model has no income tax for this state and returns zero. |
| Arkansas | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Connecticut | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Florida | no files | yes | 2027 table (all zero) | The model has no income tax for this state and returns zero. |
| Illinois | 2025 | **no** | no model table (a hand-set rate, or not offered) | The newest dated rule in the model's files for this state is 2025, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Kansas | 2025 | **no** | no model table (a hand-set rate, or not offered) | The newest dated rule in the model's files for this state is 2025, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Kentucky | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Louisiana | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Maryland | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Missouri | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Nevada | no files | yes | 2027 table (all zero) | The model has no income tax for this state and returns zero. |
| New Hampshire | 2025 | **no** | no model table (a hand-set rate, or not offered) | The newest dated rule in the model's files for this state is 2025, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| New Mexico | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| North Dakota | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Ohio | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Oklahoma | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Pennsylvania | 2025 | **no** | no model table (a hand-set rate, or not offered) | The newest dated rule in the model's files for this state is 2025, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| South Carolina | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| South Dakota | no files | yes | 2027 table (all zero) | The model has no income tax for this state and returns zero. |
| Tennessee | no files | yes | 2027 table (all zero) | The model has no income tax for this state and returns zero. |
| Texas | no files | yes | 2027 table (all zero) | The model has no income tax for this state and returns zero. |
| Utah | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| West Virginia | 2026 | **no** | **2026 table, carried** | The newest dated rule in the model's files for this state is 2026, before 2027. That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model. |
| Wyoming | no files | yes | 2027 table (all zero) | The model has no income tax for this state and returns zero. |

Every other state has an income tax calculation in the model and a rule dated 2027 or later.

To fill an older state: confirm at that state's revenue department that nothing changed for
the tax year, record the reason, date and page under `accepted_older` in the grid file, and
re-run.

## How close is the app's reading to the model?

The table holds tax for one kind of income at a time. Real households have a mix, and real
ages fall inside a band. The accuracy-check households (fixed seed, mixed income, ages from
45 to 80, including couples of different ages) are not on the table. For each, the model's
exact answer is on file and the app's reading is compared with it. Each state's households
come from the run its table came from (33 states from the 2027 run, 13 from the 2026 run).
Measured on 2026-12-30:

| Measure                                             | Result                     |
| --------------------------------------------------- | -------------------------- |
| Households                                          | 1,840 (40 in each state)   |
| Median gap                                          | $3                         |
| Average gap                                         | $190                       |
| 9 in 10 households are within                       | $630 (0.44% of income)     |
| 99 in 100 households are within                     | $1,758 (1.17% of income)   |
| Largest gap                                         | $4,391 (largest share: 2.15% of income) |
| Within $100                                         | 68.0%                      |
| Within $500                                         | 86.8%                      |
| Within 1% of total income                           | 98.3%                      |
| Average direction                                   | the app reads $153 HIGH    |
| App reads more than $500 too low / too high         | 20 / 223 households        |
| Households with one kind of income: average gap     | $46                        |

The largest average gaps are in Maine ($559), Hawaii ($556), New York ($527), Wisconsin
($520), Missouri ($506) and Michigan ($472): states whose retirement-income breaks have
dollar caps or income limits that a blend of one-kind tables only roughly follows. (With every
state on its 2026 table, on 2026-12-25, the average gap was $183 and 98.5% were within 1%.)

The test (`test/oracles/state-tax.test.js`) fails if a change makes the reading clearly worse:
fewer than 97 in 100 within 1% of income, any gap over 3% of income, fewer than two in three
within $100, an average that reads low, or 2 in 100 or more reading over $500 low.

These households were made by a random draw with wide incomes. They measure the reading
method, not a typical retiree.

## Checks against facts read elsewhere

- **States with no income tax** (Alaska, Florida, Nevada, South Dakota, Tennessee, Texas,
  Wyoming): every table figure is zero.
- **Mississippi**: each extra dollar of wages at the top of the table is taxed at 4% in the
  2026 table and 3.75% in the 2027 table. Both are the rates on the Mississippi Department of
  Revenue's "General Information" page (read in a search excerpt on 2026-12-30).
- **Colorado**: the Colorado Department of Revenue's own publication (source record
  `co-dor.social-security-pensions`, read 2026-12-25 through a fetch tool) says people 65 or
  older subtract all federally taxable Social Security, and people 55 to 64 up to $20,000. In
  the table, for a household on $100,000 of wages, adding $45,000 of benefits moves the tax by
  less than a cent per benefit dollar at 65, and by more than that for a single person at 62.
  The model agrees with the publication.

Why the app does not say "this state taxes Social Security: yes or no": adding benefits can
raise a state's tax without the benefits being taxed. In Colorado they use up an exclusion
shared with pension income; elsewhere they push other income over a line. A yes-or-no label
worked out from the table mislabeled several states, so the app shows what Social Security
adds to the example households' tax in the model instead.

## Against the old hand-set rates

Until December 2026 the app used one hand-set effective rate for each of 15 states, never
checked against a source. `old-curated-profiles.json` keeps them, with what the old formula
gave for four example households. The model's figures were not adjusted toward them.

Examples: worker = single, 45, $100,000 wages. Retired couple = both 67, $40,000 government
pension, $30,000 from an IRA, $40,000 Social Security. Retired single = 67, $20,000 private
pension, $20,000 from an IRA, $24,000 Social Security. Couple at 62 = $60,000 from an IRA.

| State | Example | Old hand-set rate gave | Model gives |
| --- | --- | --- | --- |
| Washington | all four | $0 | $0 |
| Texas | all four | $0 | $0 |
| Florida | all four | $0 | $0 |
| Nevada | all four | $0 | $0 |
| Wyoming | all four | $0 | $0 |
| South Dakota | all four | $0 | $0 |
| Tennessee | all four | $0 | $0 |
| Illinois | all four | $4,153 / $0 / $0 / $0 | not filled from the model; hand-set rate kept |
| Pennsylvania | all four | $2,576 / $0 / $0 / $0 | not filled from the model; hand-set rate kept |
| Mississippi | worker | $3,356 | $3,268 |
| Mississippi | retired couple | $0 | $0 |
| Mississippi | retired single | $0 | $0 |
| Mississippi | couple at 62 | $0 | $0 |
| Colorado | worker | $3,692 | $3,692 |
| Colorado | retired couple | $2,024 | $682 |
| Colorado | retired single | $880 | $513 |
| Colorado | couple at 62 | $2,640 | $343 |
| California | worker | $6,712 | $4,911 |
| California | retired couple | $5,600 | $381 |
| California | retired single | $3,200 | $390 |
| California | couple at 62 | $4,800 | $419 |
| New York | worker | $5,454 | $4,860 |
| New York | retired couple | $3,250 | $0 |
| New York | retired single | $1,300 | $488 |
| New York | couple at 62 | $3,900 | $971 |
| New Jersey | worker | $5,034 | $4,180 |
| New Jersey | retired couple | $1,800 | $0 |
| New Jersey | retired single | $1,200 | $0 |
| New Jersey | couple at 62 | $3,600 | $0 |
| Minnesota | worker | $5,705 | $5,277 |
| Minnesota | retired couple | $7,072 | $455 |
| Minnesota | retired single | $4,066 | $1,214 |
| Minnesota | couple at 62 | $4,080 | $1,573 |

The old flat rates taxed every pension and IRA dollar at one rate with no deductions, so for
these moderate-income retirees they ran several times higher than the model. For the worker
the two are close.

## What could not be done

- No state's result was compared with that state's own forms.
- The model's state rules were not read line by line.
- Local income taxes are not in the model output used here.
- Property tax rates do not come from the model (see `us.state.property_tax_rates`).
