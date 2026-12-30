# Data change log

Every change to a number in the registry, newest first. Sections are written by
`pnpm data:refresh`; a hand edit should add its own section in the same form.

## 2027.1 (2026-12-30)

The base year is now 2027. No number was typed for this: every 2027 value was
already on file as a dated line (added in December 2026: the audit pull
request, then data versions 2026.5 and 2026.7) and comes into
use because the app now reads the 2027 lines. The part of the version before the
dot is the base year, so the count starts again at 1.

What the app now uses, and where each was read:

| Numbers | 2026 | 2027 | Source |
| --- | --- | --- | --- |
| `us.fed.std_deduction.*`, `us.fed.std_deduction.senior_addon.*` | $16,100 / $32,200; add-on $2,050 / $1,650 | $16,600 / $33,200; add-on $2,100 / $1,700 | IRS Rev. Proc. 2026-35 |
| `us.fed.income_tax.brackets.*` | 12% from $12,400 / $24,800 | 12% from $12,800 / $25,600 (all seven lines moved) | IRS Rev. Proc. 2026-35 |
| `us.fed.capital_gains.thresholds.*` | 0% to $49,450 / $98,900 | 0% to $51,050 / $102,100 | IRS Rev. Proc. 2026-35 |
| `us.ret.limits.401k`, `us.ret.roth_ira_phaseout`, `us.ret.high_earner_roth_catchup_wage_floor` | 401(k) $24,500; Roth IRA range from $153,000 / $242,000 | 401(k) $25,500; Roth IRA range from $158,000 / $250,000 | IRS Notice 2026-66 |
| `us.ret.limits.hsa_self`, `us.ret.limits.hsa_family` | $4,400 / $8,750 | $4,500 / $9,000 | IRS Rev. Proc. 2026-24 |
| `us.ss.pia.bend_points`, `us.ss.wage_base` | $1,286 and $7,749; $184,500 | $1,340 and $8,077; $192,300 | Social Security Administration |
| `us.health.medicare.part_b_premium` | $202.90 | $209.40 | CMS |
| `pension.wa-drs.erf_under_30` | 40.92% at 55 | 40.18% at 55 | Washington DRS |
| `model.withdrawal.base_rate_30y` | 3.9% | 4.1% | Morningstar (an estimate, not a rule) |

State income tax tables (generated, not typed). The model was run again for tax
year 2027 with the same households (PolicyEngine US 2.276.19, 30 December 2026).
The rule in `tools/oracles/state_tax_grid.yaml` fills a state only when the
model's own files carry a rule dated at least the tax year:

- 33 states have a 2027 table: the 7 with no income tax, and AZ, CA, CO, DC, DE,
  GA, HI, IA, ID, IN, MA, ME, MI, MN, MS, MT, NC, NE, NJ, NY, OR, RI, VA, VT, WA,
  WI. Their 2026 tables stay on file as history.
- 13 states keep their 2026 table, labeled as 2026 in the app: AR, CT, KY, LA,
  MD, MO, ND, NM, OH, OK, SC, UT, WV. The newest dated rule in the model's files
  for each is 2026. That may only mean the law has not changed, but nobody has
  confirmed it. `us.state.tax_model` lists them under `carried`.
- AL, IL, KS, NH and PA are as before (no table from the model).

Assumptions and gaps, stated plainly:

- A 2027 state table is the model's answer for 2027 on 30 December 2026. States
  that index their brackets publish the 2027 figures during 2027, so for those
  the model's 2027 lines are its own projection, not the state's.
- Morningstar's 35-year rate (3.5%) and flexible-spending rate (5.7%) are still
  the figures for people retiring in 2026: the 2027 figures were not found on
  Morningstar's own pages on 30 December 2026. The 30-year rate is the 2027 one.
- Washington DRS's survivor factors and its 30-or-more-years table have no 2027
  line; the 2026 lines stay in use.
- The Social Security Trustees figures are from the 2026 report (the next is
  due in mid-2027).

Notes changed on 2 numbers with no value changed (the two Morningstar records
above). Approval: needs review.

## 2026.10 (2026-12-27)

20 numbers added, none changed: BEA's regional price parity for rents, for the
same 8 states and 12 metropolitan areas that already had the all-items figure.
The owner asked for the rents line on 27 December 2026. Every value was read
from replies recorded that day on a GitHub runner (Data recordings run
52136227443), not typed. Nothing in the engine uses them yet.

| Numbers | What | Values | Source | Evidence |
| --- | --- | --- | --- | --- |
| `econ.us.rpp_rents.state.*` (8) | Regional price parity, rents (United States = 100), by state | 2021 to 2025 (5 each) | `bea.regional-price-parities` | `tools/refresh/fixtures/bea-rpp.response.states-rents.json` |
| `econ.us.rpp_rents.metro.*` (12) | Regional price parity, rents (United States = 100), by metropolitan area | 2021 to 2025 (5 each) | `bea.regional-price-parities` | `tools/refresh/fixtures/bea-rpp.response.metros-rents.json` |

A bound changed on 20 numbers with no value changed. Bounds for an official
series are worked out from every series of its source pooled together. Rents
move more than the all-items figure (the largest step on file is 9.3%, against
3.1%), so the largest move allowed for all 40 BEA series is now 15% (was 5%),
and the range is 25 to 450 (was 40 to 250). Approval: needs review.

## 2026.9 (2026-12-27)

24 numbers added, none changed: HUD fair market rents for one and three
bedrooms, for the same 12 areas that already had the two-bedroom figure. The
owner chose the three sizes on 27 December 2026. Every value was read from the
replies recorded on 26 December 2026 (the same eight state replies), not typed.
Nothing in the engine uses them yet.

| Numbers | What | Values | Source | Evidence |
| --- | --- | --- | --- | --- |
| `econ.us.fmr_1br.*` (12) | HUD fair market rent, one bedroom | fiscal year 2027 (1 each) | `hud.fair-market-rents` | `tools/refresh/fixtures/hud-fmr.response.*.json` |
| `econ.us.fmr_3br.*` (12) | HUD fair market rent, three bedrooms | fiscal year 2027 (1 each) | `hud.fair-market-rents` | `tools/refresh/fixtures/hud-fmr.response.*.json` |

Also corrected, with no value changed: the notes on the 12 two-bedroom numbers
said a next-release date was set; the refresh had cleared it, as it does for
every number a job keeps current. Approval: needs review.

## 2026.8 (2026-12-26)

34 numbers added, none changed. They are the first values from the three
sources that need a key, each read from a reply of the publisher's own API
recorded that day on a GitHub runner (Data recordings run 51987681898), not
typed from a page. Nothing in the engine uses them yet.

| Numbers | What | Values | Source | Evidence |
| --- | --- | --- | --- | --- |
| `econ.us.cpi_u.all_items`, `econ.us.cpi_u.medical_care` | US consumer prices: yearly average of the index | 2007 to 2025 (19 each) | `bls.public-data-api` | `tools/refresh/fixtures/bls-cpi.response.*.json` |
| `econ.us.rpp.state.*` (8) | Regional price parity, all items, by state | 2021 to 2025 (5 each) | `bea.regional-price-parities` | `tools/refresh/fixtures/bea-rpp.response.states.json` |
| `econ.us.rpp.metro.*` (12) | Regional price parity, all items, by metropolitan area | 2021 to 2025 (5 each) | `bea.regional-price-parities` | `tools/refresh/fixtures/bea-rpp.response.metros.json` |
| `econ.us.fmr_2br.*` (12) | HUD fair market rent, two bedrooms | fiscal year 2027 (1 each) | `hud.fair-market-rents` | `tools/refresh/fixtures/hud-fmr.response.*.json` |

Our choices, labeled in each source record's `job_config`: which states (the
ones the app's US places name), which metropolitan areas (the largest one or two
in each), and the two-bedroom size for rents. Approval: needs review.

## 2026.7 (2026-12-26)

Entered by hand after the first weekly link check and page watch found six dead
source addresses. One value is new: the address on file for the Washington DRS
early-retirement factors was gone, and DRS's current page shows a 2027 table
that differs from the 2026 line. The base year is still 2026, so the app does
not use the 2027 line yet.

No value changed in the rest: five source records point to where their page
moved (CalSTRS, two Texas TRS, Eurostat's duty-station overview, Washington
DRS), and eleven more sources are marked as read by a person only (eight Social
Security pages, two STRS Ohio pages, the Texas TRS early-age factors). Each
record's `checked_how` says what was read, how, and what was not.

| Parameter | Change | Was | Now | In effect from | Source | Evidence | Approval |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Washington DRS: Early-retirement factor by age, under 30 years of service<br>`pension.wa-drs.erf_under_30` | new value | `{"55":0.4092,"56":0.445,"57":0.4844,"58":0.528,"59":0.576,"60":0.6292,"61":0.6882,"62":0.7538,"63":0.8269,"64":0.9085,"65":1}` | `{"55":0.4018,"56":0.4378,"57":0.4775,"58":0.5213,"59":0.5698,"60":0.6236,"61":0.6833,"62":0.7497,"63":0.8239,"64":0.9069,"65":1}` | 2027-01-01 | `wa-drs.admin-factors` | <https://www.drs.wa.gov/sitemap/adminfactors/af-erf-pers-trs-and-sers-2-3/> (read in a browser, 2026-12-26) | needs review |

## 2026.6 (2026-12-26)

Later the same day, with no new version because no value changed: the five fetch
jobs' source records gained the run that proved them, and every official series'
bounds gained a basis and a reason. Two largest-move limits changed to what the
rule in `data/refresh-settings.yaml` gives: the 24 World Bank price levels from
30% to 35%, and the 9 Eurostat price levels from 15% to 10%.

| Parameter | Change | Was | Now | In effect from | Source | Evidence | Approval |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bulgaria: consumer price level, EU average = 100<br>`econ.eu.price_level.bg` | revised | `55.8` | `55.7` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Bulgaria: consumer price level, EU average = 100<br>`econ.eu.price_level.bg` | revised | `56.9` | `57.5` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Bulgaria: consumer price level, EU average = 100<br>`econ.eu.price_level.bg` | new value | `56.9` | `60.3` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Romania: consumer price level, EU average = 100<br>`econ.eu.price_level.ro` | revised | `54.7` | `55.5` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Romania: consumer price level, EU average = 100<br>`econ.eu.price_level.ro` | revised | `57.4` | `57.2` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Romania: consumer price level, EU average = 100<br>`econ.eu.price_level.ro` | new value | `57.4` | `58.4` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Greece: consumer price level, EU average = 100<br>`econ.eu.price_level.el` | revised | `82.9` | `83.1` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Greece: consumer price level, EU average = 100<br>`econ.eu.price_level.el` | revised | `83` | `83.8` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Greece: consumer price level, EU average = 100<br>`econ.eu.price_level.el` | new value | `83` | `81.2` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Portugal: consumer price level, EU average = 100<br>`econ.eu.price_level.pt` | revised | `84.6` | `83.4` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Portugal: consumer price level, EU average = 100<br>`econ.eu.price_level.pt` | revised | `85` | `83.6` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Portugal: consumer price level, EU average = 100<br>`econ.eu.price_level.pt` | new value | `85` | `83.9` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Spain: consumer price level, EU average = 100<br>`econ.eu.price_level.es` | revised | `91.1` | `90.2` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Spain: consumer price level, EU average = 100<br>`econ.eu.price_level.es` | revised | `90.7` | `89.9` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Spain: consumer price level, EU average = 100<br>`econ.eu.price_level.es` | new value | `90.7` | `88.9` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Italy: consumer price level, EU average = 100<br>`econ.eu.price_level.it` | revised | `98.4` | `98.2` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Italy: consumer price level, EU average = 100<br>`econ.eu.price_level.it` | revised | `98.1` | `97.7` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Italy: consumer price level, EU average = 100<br>`econ.eu.price_level.it` | new value | `98.1` | `97.9` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| France: consumer price level, EU average = 100<br>`econ.eu.price_level.fr` | revised | `109.1` | `109.2` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| France: consumer price level, EU average = 100<br>`econ.eu.price_level.fr` | revised | `107.9` | `109.2` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| France: consumer price level, EU average = 100<br>`econ.eu.price_level.fr` | new value | `107.9` | `108.2` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Austria: consumer price level, EU average = 100<br>`econ.eu.price_level.at` | revised | `117.9` | `117.6` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Austria: consumer price level, EU average = 100<br>`econ.eu.price_level.at` | revised | `119.7` | `119.1` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Austria: consumer price level, EU average = 100<br>`econ.eu.price_level.at` | new value | `119.7` | `119.3` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Netherlands: consumer price level, EU average = 100<br>`econ.eu.price_level.nl` | revised | `121.1` | `119.7` | 2023-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Netherlands: consumer price level, EU average = 100<br>`econ.eu.price_level.nl` | revised | `121` | `119.4` | 2024-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | needs review |
| Netherlands: consumer price level, EU average = 100<br>`econ.eu.price_level.nl` | new value | `121` | `120.8` | 2025-01-01 | `eurostat.price-level-indices` | <https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023> | automatic |
| Euros per one US dollar (Treasury reporting rate)<br>`econ.fx.eur_per_usd` | new value | — | `0.851` | 2025-12-31 | `treasury.fiscal-data-fx` | <https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/rates_of_exchange?fields=record_date,country,currency,country_currency_desc,exchange_rate,effective_date&filter=country_currency_desc:in:(Euro%20Zone-Euro,Mexico-Peso),record_date:gte:2025-11-21&sort=-record_date&page[size]=200> | needs review |
| Mexican pesos per one US dollar (Treasury reporting rate)<br>`econ.fx.mxn_per_usd` | new value | — | `17.956` | 2025-12-31 | `treasury.fiscal-data-fx` | <https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/rates_of_exchange?fields=record_date,country,currency,country_currency_desc,exchange_rate,effective_date&filter=country_currency_desc:in:(Euro%20Zone-Euro,Mexico-Peso),record_date:gte:2025-11-21&sort=-record_date&page[size]=200> | needs review |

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

