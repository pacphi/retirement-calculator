# Recorded responses

Each file here is a real response from the named service. It was captured on the
date shown by opening the address in a browser, because the build machine could
not call the service directly. The fetch jobs' parser tests run against these
files. `../jobs/hardening.test.js` also changes one thing at a time in a copy of
a recording (a missing field, a second page, an error body) to show that each
job stops instead of guessing; those changed copies exist only inside the test.
Nothing in this folder was written by hand except what the last column says.

| File                                              | Service                                                                                                                              | Address opened                                                                                                                                                                                                                                                                                                                    | Captured   | Trimmed                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `treasury-fx.response.json`                       | Treasury Fiscal Data, Reporting Rates of Exchange                                                                                    | `https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/rates_of_exchange?fields=record_date,country,currency,country_currency_desc,exchange_rate,effective_date&filter=country_currency_desc:in:(Euro Zone-Euro,Canada-Dollar,Mexico-Peso),record_date:gte:2026-01-01&sort=-record_date&page[size]=12` | 2026-12-25 | No                                                                                                                                                                                                                                                                                                                                                             |
| `eurostat-price-levels.response.json`             | Eurostat Statistics API, dataset `prc_ppp_ind_1` (the current dataset; the job reads this one)                                       | `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&indic_ppp=PLI_EU27_2020&ppp_cat18=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023`                                                                                                         | 2026-12-25 | One annotation entry (`DISSEMINATION_DOI_XML`, an XML identifier block) was removed. The reply was shown as text in a browser and re-keyed from that text in its own field order, on one line; all 27 values were checked against a screenshot of the same reply. A second reading through a fetch tool returned Bulgaria only and agreed on its three values. |
| `eurostat-price-levels.prc_ppp_ind.response.json` | Eurostat Statistics API, dataset `prc_ppp_ind` (the earlier dataset; kept because the values on file for 2023 and 2024 came from it) | `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind?format=JSON&na_item=PLI_EU27_2020&ppp_cat=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023`                                                                                                               | 2026-12-25 | One annotation entry (`DISSEMINATION_DOI_XML`, an XML identifier block) was removed. Every value, dimension and other annotation is as received.                                                                                                                                                                                                               |
| `eurostat-error.response.json`                    | Eurostat Statistics API, an error reply                                                                                              | `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind_1?format=JSON&na_item=PLI_EU27_2020&ppp_cat=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023` (the earlier dataset's dimension names sent to the new dataset)                                             | 2026-12-25 | No. Copied from the text the browser showed. The HTTP status of the reply was not visible in the browser; the body says 400.                                                                                                                                                                                                                                   |
| `worldbank-price-levels.response.json`            | World Bank Indicators API, `PA.NUS.PRVT.PLI`                                                                                         | `https://api.worldbank.org/v2/country/BGR;ROU;GRC;PRT;ESP;ITA;FRA;AUT;NLD;USA;BHS;MEX;PAN;CRI;THA;VNM;MYS;PHL;AUS;URY;ZAF;COL;NZL;JPN/indicator/PA.NUS.PRVT.PLI?format=json&date=2021:2025&per_page=200`                                                                                                                          | 2026-12-25 | No. The response was read twice (browser, then a fetch tool); the two readings agreed on all 120 values. The file was re-keyed from those readings in the response's own field order, on one line.                                                                                                                                                             |
| `eurostat-pensioner-coefficients.response.json`   | Eurostat Statistics API, dataset `prc_colc_nat`                                                                                      | `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_colc_nat?format=JSON&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2024`                                                                                                                                                | 2026-12-25 | One annotation entry (`DISSEMINATION_DOI_XML`, an XML identifier block) was removed. Every value, dimension and other annotation is as received. A second reading through a fetch tool returned Bulgaria only and agreed on those ten values.                                                                                                                  |
| `treasury-real-yield.response.xml`                | Treasury interest rate XML feed, Daily Treasury Par Real Yield Curve Rates                                                           | `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_real_yield_curve&field_tdr_date_value_month=202612`                                                                                                                                                                     | 2026-12-25 | Not the raw bytes. The browser showed the feed as a document tree, so the file was rebuilt from that tree: every element, attribute and value for all 18 entries is as shown; line breaks, indentation and attribute order are not Treasury's.                                                                                                                 |

To add a recording: capture the raw response, save it here unedited, add a row
above, and only then write or change the parser. A parser must never be written
against a guessed response.

## Recordings made with a key

`pnpm data:refresh --source <id> --record-fixture` sends the request(s) listed
under `probes` in that source's file, using the key from your local
`.env.data-keys`, and saves each response here as
`<source id>.<probe name>.recorded.<json|xml|csv|txt>` with a `.meta.json` file
beside it (address, status, date). Every copy of the key is replaced with
`REDACTED` before anything is written. After recording, add a row to the table
above, then write the job's parser and its test against the file.

## Replies recorded with a key by the workflow (BLS, BEA, HUD)

The three jobs that need a key are tested against the files below. Each is a
byte-for-byte copy of a reply the **Data recordings** workflow saved on 26
December 2026 (run 51987681898, on a GitHub runner, with the owner's keys). They
are copied out of `live/` because that folder is replaced by every later
recording, and a parser test must not move when it is. The key was removed
before saving; BEA's echo of the request shows `REDACTED`.
`../jobs/keyed-jobs.test.js` checks each file's checksum.

| File                                 | Service and request                                                                                                          | Copied from                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `bls-cpi.response.all-items.json`    | BLS Public Data API, series `CUUR0000SA0`, 2007 to 2026 with yearly averages                                                 | `live/bls.public-data-api.2.json`         |
| `bls-cpi.response.medical-care.json` | BLS Public Data API, series `CUUR0000SAM`, 2007 to 2026 with yearly averages                                                 | `live/bls.public-data-api.3.json`         |
| `bea-rpp.response.states.json`       | BEA API, table `SARPP` line 1, every state, last five years                                                                  | `live/bea.regional-price-parities.4.json` |
| `bea-rpp.response.metros.json`       | BEA API, table `MARPP` line 1, every metropolitan area, last five years                                                      | `live/bea.regional-price-parities.5.json` |
| `bea-rpp.response.states-rents.json` | BEA API, table `SARPP` line 3 (rents), every state, last five years; recorded 27 December 2026 (run 52136227443)             | `live/bea.regional-price-parities.3.json` |
| `bea-rpp.response.metros-rents.json` | BEA API, table `MARPP` line 3 (rents), every metropolitan area, last five years; recorded 27 December 2026 (run 52136227443) | `live/bea.regional-price-parities.4.json` |
| `hud-fmr.response.ca.json`           | HUD Fair Market Rents API, `statedata`, California                                                                           | `live/hud.fair-market-rents.3.json`       |
| `hud-fmr.response.hi.json`           | HUD Fair Market Rents API, `statedata`, Hawaii                                                                               | `live/hud.fair-market-rents.4.json`       |
| `hud-fmr.response.ny.json`           | HUD Fair Market Rents API, `statedata`, New York                                                                             | `live/hud.fair-market-rents.5.json`       |
| `hud-fmr.response.tx.json`           | HUD Fair Market Rents API, `statedata`, Texas                                                                                | `live/hud.fair-market-rents.6.json`       |
| `hud-fmr.response.fl.json`           | HUD Fair Market Rents API, `statedata`, Florida                                                                              | `live/hud.fair-market-rents.7.json`       |
| `hud-fmr.response.wv.json`           | HUD Fair Market Rents API, `statedata`, West Virginia                                                                        | `live/hud.fair-market-rents.8.json`       |
| `hud-fmr.response.ok.json`           | HUD Fair Market Rents API, `statedata`, Oklahoma                                                                             | `live/hud.fair-market-rents.9.json`       |
| `hud-fmr.response.ms.json`           | HUD Fair Market Rents API, `statedata`, Mississippi                                                                          | `live/hud.fair-market-rents.10.json`      |

## Raw replies recorded by the jobs themselves (`live/`)

The files above were captured through a browser and some were re-keyed, because
the machine the jobs were written on could not call the services. The `live/`
folder holds the real thing: the **Data recordings** workflow (or
`pnpm data:record`) runs each job's own `fetchLatest()` against the live service
and saves every reply exactly as received, as `<source id>.<n>.<json|xml|txt>`.

Beside each source's replies is `<source id>.meta.json`: the date, the run, each
address asked with its status and a checksum of the body, how many figures the
job read, and how those figures compare with the values on file at that moment
(equal, different, not on file). A reply the job refused is saved too, with the
job's message. A key, where one is needed, is replaced with `REDACTED`.

Recording changes no data. A newer recording replaces a source's older one as a
whole. `../record.test.js` checks every file here against its checksum.

The parser tests still run against the files in this folder's top level. Moving
them onto the raw replies is a separate change, made by hand, because their
expected values are written against these captures.
