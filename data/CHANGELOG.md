# Data change log

Every change to a number in the registry, newest first. Sections are written by
`pnpm data:refresh`; a hand edit should add its own section in the same form.

## 2026.5 (2026-12-25)

| Parameter | Change | Was | Now | In effect from | Source | Evidence | Approval |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Federal income tax brackets (single)<br>`us.fed.income_tax.brackets.single` | new value | `[[0,0.1],[12400,0.12],[50400,0.22],[105700,0.24],[201775,0.32],[256225,0.35],...` | `[[0,0.1],[12800,0.12],[52025,0.22],[109125,0.24],[208325,0.32],[264550,0.35],...` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| Federal income tax brackets (married filing jointly)<br>`us.fed.income_tax.brackets.married` | new value | `[[0,0.1],[24800,0.12],[100800,0.22],[211400,0.24],[403550,0.32],[512450,0.35]...` | `[[0,0.1],[25600,0.12],[104050,0.22],[218250,0.24],[416650,0.32],[529100,0.35]...` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| Standard deduction (single)<br>`us.fed.std_deduction.single` | new value | `16100` | `16600` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| Standard deduction (married filing jointly)<br>`us.fed.std_deduction.married` | new value | `32200` | `33200` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| Extra standard deduction at 65 or older (single)<br>`us.fed.std_deduction.senior_addon.single` | new value | `2050` | `2100` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| Extra standard deduction at 65 or older (married, per spouse)<br>`us.fed.std_deduction.senior_addon.married_per_person` | new value | `1650` | `1700` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| Taxable income where the 0% and the 15% long-term capital gains rates end (single)<br>`us.fed.capital_gains.thresholds.single` | new value | `[49450,545500]` | `[51050,563200]` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| Taxable income where the 0% and the 15% long-term capital gains rates end (married filing jointly)<br>`us.fed.capital_gains.thresholds.married` | new value | `[98900,613700]` | `[102100,633600]` | 2027-01-01 | `irs.inflation-adjustments` | <https://www.irs.gov/pub/irs-drop/rp-26-35.pdf> | needs review |
| 401(k) yearly contribution limits<br>`us.ret.limits.401k` | new value | `{"base":24500,"catchUp50":8000,"superCatchUp60to63":11250}` | `{"base":25500,"catchUp50":8500,"superCatchUp60to63":11750}` | 2027-01-01 | `irs.retirement-plan-limits` | <https://www.irs.gov/pub/irs-drop/n-26-66.pdf> | needs review |
| IRA yearly contribution limits<br>`us.ret.limits.ira` | new value | `{"base":7500,"catchUp50":1100,"superCatchUp60to63":0}` | `{"base":7500,"catchUp50":1100,"superCatchUp60to63":0}` | 2027-01-01 | `irs.retirement-plan-limits` | <https://www.irs.gov/pub/irs-drop/n-26-66.pdf> | needs review |
| HSA yearly limit (self-only coverage)<br>`us.ret.limits.hsa_self` | new value | `{"base":4400,"catchUp55":1000}` | `{"base":4500,"catchUp55":1000}` | 2027-01-01 | `irs.retirement-plan-limits` | <https://www.irs.gov/irb/2026-25_irb> | needs review |
| HSA yearly limit (family coverage)<br>`us.ret.limits.hsa_family` | new value | `{"base":8750,"catchUp55":1000}` | `{"base":9000,"catchUp55":1000}` | 2027-01-01 | `irs.retirement-plan-limits` | <https://www.irs.gov/irb/2026-25_irb> | needs review |
| Income range where Roth IRA contributions phase out<br>`us.ret.roth_ira_phaseout` | new value | `{"single":[153000,168000],"married":[242000,252000]}` | `{"single":[158000,173000],"married":[250000,260000]}` | 2027-01-01 | `irs.retirement-plan-limits` | <https://www.irs.gov/pub/irs-drop/n-26-66.pdf> | needs review |
| Prior-year wages above which 401(k) catch-ups must be Roth<br>`us.ret.high_earner_roth_catchup_wage_floor` | new value | `150000` | `155000` | 2027-01-01 | `irs.retirement-plan-limits` | <https://www.irs.gov/pub/irs-drop/n-26-66.pdf> | needs review |
| Benefit formula bend points (monthly earnings)<br>`us.ss.pia.bend_points` | new value | `[1286,7749]` | `[1340,8077]` | 2027-01-01 | `ssa.bend-points` | <https://www.ssa.gov/oact/cola/> | needs review |
| Highest yearly earnings that count toward Social Security<br>`us.ss.wage_base` | new value | `184500` | `192300` | 2027-01-01 | `ssa.wage-base` | <https://www.ssa.gov/oact/cola/> | needs review |

