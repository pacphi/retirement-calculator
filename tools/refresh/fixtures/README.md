# Recorded responses

Each file here is a real response from the named service. It was captured on the
date shown by opening the address in a browser, because the build machine could
not call the service directly. The fetch jobs' parser tests run against these
files. Nothing in this folder was written by hand except what the last column
says.

| File                                  | Service                                                                    | Address opened                                                                                                                                                                                                                                                                                                                    | Captured   | Trimmed                                                                                                                                                                                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `treasury-fx.response.json`           | Treasury Fiscal Data, Reporting Rates of Exchange                          | `https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/rates_of_exchange?fields=record_date,country,currency,country_currency_desc,exchange_rate,effective_date&filter=country_currency_desc:in:(Euro Zone-Euro,Canada-Dollar,Mexico-Peso),record_date:gte:2026-01-01&sort=-record_date&page[size]=12` | 2026-12-25 | No                                                                                                                                                                                                                                             |
| `eurostat-price-levels.response.json` | Eurostat Statistics API, dataset `prc_ppp_ind`                             | `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_ppp_ind?format=JSON&na_item=PLI_EU27_2020&ppp_cat=A01&geo=BG&geo=RO&geo=EL&geo=PT&geo=ES&geo=IT&geo=FR&geo=AT&geo=NL&sinceTimePeriod=2023`                                                                                                               | 2026-12-25 | One annotation entry (`DISSEMINATION_DOI_XML`, an XML identifier block) was removed. Every value, dimension and other annotation is as received.                                                                                               |
| `treasury-real-yield.response.xml`    | Treasury interest rate XML feed, Daily Treasury Par Real Yield Curve Rates | `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_real_yield_curve&field_tdr_date_value_month=202612`                                                                                                                                                                     | 2026-12-25 | Not the raw bytes. The browser showed the feed as a document tree, so the file was rebuilt from that tree: every element, attribute and value for all 18 entries is as shown; line breaks, indentation and attribute order are not Treasury's. |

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
