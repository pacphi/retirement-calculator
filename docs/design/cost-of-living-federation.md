# Cost of living from many sources: a design proposal

Status: proposal for the owner to review. Nothing here changes the 27 place
baskets, the engine or the app. Written 2026-12-25.

## The short version

- **What was asked.** Build place costs from several sources, at city and
  country level, captured, collected and combined, "on the equivalent level of
  Numbeo quality".
- **What is honestly possible.** Official sources can give every country a price
  level that is licensed, dated, repeatable and comes with a measured range.
  They can give a city figure for US metro areas, EU capitals, Japanese cities
  and about 146 capitals elsewhere. They cannot give item-by-item prices for
  thousands of cities. Nothing official does that.
- **So the promise changes.** Not "as detailed as Numbeo" but "every number has
  a named source, a date, a range and a grade, and we publish how far the
  sources disagree". For a retirement plan, a truthful range beats a
  precise-looking guess.
- **A first slice works today.** Two official country series are in the registry
  with fetch jobs tested on recorded responses: the World Bank's price level for
  all 24 countries in the app, and Eurostat's cost index built for pensioners in
  nine EU countries.
- **What the first inputs already show.** Today's hand-built baskets sit between
  34% below and 25% above what the World Bank country level alone would give.
  Three official readings of the same nine EU countries disagree with each other
  by 2 to 14 points on a 100-point scale. That disagreement is the range users
  should see.
- **Recommendation.** Build option B below: country level everywhere, category
  detail and city level where an official source exists, rent from rent sources,
  and crowd-sourced sites only as hand-read cross-checks until their owners say
  otherwise in writing.

## 1. What a federated source can and cannot do

| Question                                           | Official sources, combined                                                | A crowd-sourced site                             |
| -------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------ |
| Is the country's overall price level right?        | Yes. Measured by statistical offices; two or three independent readings.  | Indirectly, from whoever submitted prices.       |
| Can I see where the number came from and when?     | Yes, per layer.                                                           | Partly.                                          |
| May an open-source project store and republish it? | Yes for the World Bank, Eurostat and US agencies (terms in each record).  | Not without a licence or written permission.     |
| Does it refresh without a person?                  | Yes where there is an API with no key.                                    | Only through a paid API.                         |
| City detail in the US, EU capitals, Japan          | Yes.                                                                      | Yes.                                             |
| City detail in Chiang Mai, Lake Chapala, Da Nang   | **No.** Capitals at best, and without housing.                            | Yes, with unknown sample sizes.                  |
| Price of a named item (a meal, a litre of milk)    | Only in the US (BLS average prices).                                      | Yes.                                             |
| Whose spending is measured                         | Stated: all residents, pensioners, or officials, depending on the source. | Whoever submits; often expatriates and visitors. |

The app's retirees mostly choose smaller cities in cheaper countries. That is
exactly where official city data is thinnest. The design has to say so on screen
instead of hiding it.

### How fidelity will be measured

No number is called accurate without a test. Three tests, all reported in a
generated page:

1. **Spread between official readings.** Where two or more official sources
   measure the same country, re-base them to one reference and report the gap.
   Section 6 does this for nine countries with the data captured so far.
2. **Hold one out.** Where an official city figure exists (US metros from BEA,
   EU capitals, Japanese cities), build the estimate without it and report how
   far off it lands.
3. **Hand-read cross-check.** For a fixed sample of cities, a person reads a
   crowd-sourced figure (only where its terms allow) and records it as evidence.
   The page reports how often it falls inside our range. It never becomes the
   number.

## 2. The sources

Every source below has a record in `data/sources/` with its terms, what was
read, what was not, and a review prompt. The generated catalog is
`docs/data/sources.md`. "Role" is the use this design gives it.

### Country level

| Source                                                                                                   | What it measures, for whom                                      | Reuse                             | Key | Role                                                                      |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------- | --- | ------------------------------------------------------------------------- |
| [World Bank price level index](https://data.worldbank.org/indicator/PA.NUS.PRVT.PLI)                     | All household spending, US = 100; whole population; yearly      | CC BY 4.0                         | No  | Primary. **Captured.**                                                    |
| [Eurostat pensioner coefficients](https://ec.europa.eu/eurostat/cache/metadata/en/prc_colc_nat_esms.htm) | A retired official's basket with rent, Belgium = 100; EU states | Allowed with source named         | No  | Primary. **Captured.**                                                    |
| [Eurostat price levels](https://ec.europa.eu/eurostat/web/purchasing-power-parities/information-data)    | By spending category, EU = 100; whole population                | Allowed with source named         | No  | Primary. Earlier dataset captured; the new one (`prc_ppp_ind_1`) not yet. |
| [OECD price levels](https://www.oecd.org/en/data/indicators/price-level-indices.html)                    | Household consumption; member countries; monthly series exists  | Any purpose with OECD citation    | No  | Primary. Not captured.                                                    |
| [World Bank ICP benchmarks](https://www.worldbank.org/en/programs/icp/data)                              | Price levels by spending heading in benchmark years             | CC BY 4.0 (from a search excerpt) | No  | Primary. Not captured.                                                    |

### City and region level

| Source                                                                                                               | What it measures, for whom                                                    | Reuse                                 | Key         | Role                          |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------- | ----------- | ----------------------------- |
| BEA Regional Price Parities (on file)                                                                                | US metro and state price levels, with a rent component                        | US government                         | Yes         | Primary. Waiting for the key. |
| HUD Fair Market Rents (on file)                                                                                      | US rents by metro and county                                                  | US government; notice required        | Yes         | Primary. Waiting for the key. |
| [Eurostat duty-station coefficients](https://ec.europa.eu/eurostat/web/civil-servants-remuneration/information-data) | An official's basket: EU capitals with rent; about 146 other capitals without | Allowed with source named; see record | No          | Primary. Not captured.        |
| [Japan regional difference index](https://www.stat.go.jp/english/data/kouri/kouzou/pdf/note_e_2025.pdf)              | Prefectures and cities by ten spending groups, Japan = 100                    | Not read                              | No          | Primary. Not captured.        |
| [BLS average prices](https://www.bls.gov/cpi/factsheets/average-prices.htm)                                          | Shelf prices of food, power and fuel; US and regions                          | US government                         | Not checked | Primary for US item checks.   |
| [State Department post allowance](https://allowances.state.gov/web920/cola.asp)                                      | Extra pay where a post costs more than Washington; no housing                 | US government                         | No          | Cross-check only.             |
| [State Department per diem](https://allowances.state.gov/web920/per_diem.asp)                                        | Hotel and meal allowance for travellers; many cities                          | US government                         | No          | Cross-check only; untested.   |
| [DoD overseas COLA](https://www.travel.dod.mil/Allowances/Overseas-Cost-of-Living-Allowance/Overseas-COLA-Tables/)   | Non-housing prices where troops are stationed                                 | US government                         | No          | Cross-check only.             |
| [UN ICSC retail price indices](https://icsc.un.org/Home/DataRPI)                                                     | UN staff costs by duty station, New York = 100                                | Personal use only; no redistribution  | Login       | **Not usable.**               |
| [Zillow rent index](https://www.zillow.com/research/data/)                                                           | US asking rents by metro, city, ZIP                                           | Terms not found                       | No          | Cross-check until terms read. |

### Health and long-term care

| Source                                                                                      | What it measures                            | Role                                                       |
| ------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- |
| [OECD Health Statistics](https://www.oecd.org/en/data/datasets/oecd-health-statistics.html) | Health and long-term care spending; members | Primary for long-term care. Not captured.                  |
| [WHO health expenditure database](https://apps.who.int/nha/database)                        | Who pays for health care; 195 countries     | Context only: residents' costs, not a retiree's insurance. |
| CareScout (on file)                                                                         | US nursing-home and home-care prices        | Primary for the US.                                        |

### Crowd-sourced and commercial

| Source                                                   | Reuse terms as read                                                                     | Role                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Numbeo](https://www.numbeo.com/common/terms_of_use.jsp) | Free personal use; credited academic and media reuse; no automated collection; paid API | Hand-read cross-check, pending a written answer.                      |
| [WhereNext open data](https://getwherenext.com/data)     | CC BY 4.0; its upstream figures "keep their own terms"                                  | Cross-check: an independent compilation of the same official sources. |
| [LivingCost.org](https://livingcost.org/about)           | No licence stated; partly modelled                                                      | Not usable.                                                           |
| Expatistan                                               | Could not be opened                                                                     | Not usable until its terms are read.                                  |
| Mercer, EIU                                              | Paid products for employers                                                             | Not usable.                                                           |

Two sources the earlier proposal hoped for do not exist in usable form. The
State Department's quarterly "Indexes of Living Costs Abroad" stopped after
October 2019, per its own reports page. The UK's regional price levels were last
published for 2016.

## 3. The model

A place's monthly cost is built in layers. Each layer has its own source, date
and range.

```text
cost(place, category) =
      reference spending(category)        what the reference couple spends in the US, in dollars
    x country level(place, category)      how costly that category is in the country, US = 1
    x city factor(place, category)        how the city compares with its country, country = 1
    x time adjustment(place)              carries an older reading forward to today
```

| Layer                | Best source                                                                                                                                                                         | Fallback when there is none                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Reference spending   | A sourced US retiree budget by category (BLS Consumer Expenditure Survey, 65 and older). **Not yet captured**; today it is the app's own "US national average" basket, an estimate. | Keep the current basket, labeled an estimate.                            |
| Country, by category | ICP headings or Eurostat categories                                                                                                                                                 | The all-spending country index, same factor for every category, flagged. |
| City factor          | An official city index (BEA, Eurostat capitals, Japan)                                                                                                                              | 1.0, shown as "country average", with a wider range.                     |
| Rent                 | A rent source for that city (HUD; Eurostat rents for EU capitals)                                                                                                                   | Country rent level; flagged as the weakest line.                         |
| Health               | Kept as today: priced separately by age, not scaled by price level                                                                                                                  | Unchanged.                                                               |
| Long-term care       | CareScout (US), OECD (members)                                                                                                                                                      | Marked placeholder, as four places are today.                            |

### Combining readings without inventing a number

For each layer the registry may hold several readings (World Bank, Eurostat,
OECD).

1. **Re-base.** Bring every reading to the same reference (US = 1) and the same
   date.
2. **Pick, do not blend.** The central value is the reading from the first
   source in a fixed priority list kept in a YAML file a maintainer can edit.
   Sources that measure different baskets are never averaged into a figure
   nobody published.
3. **Show the range.** Low and high are the smallest and largest eligible
   official readings. With one reading, the range is a stated default width for
   that layer, labeled an assumption.
4. **Cross-checks only raise flags.** A hand-read crowd-sourced figure outside
   the range opens a review note. It never moves the number.

The place's range is the product of the layer lows and the product of the layer
highs. That is deliberately wide: it is what the evidence supports.

### Dates and currencies

Price levels are tied to a year and move with the exchange rate. Japan's World
Bank index fell from 99.7 in 2021 to 65.7 in 2024, mostly the yen. To carry a
reading from year `r` to today:

```text
level today = level in year r
            x (local price growth since r / US price growth since r)
            x (exchange rate in year r / exchange rate today)     in local units per dollar
```

Exchange rates are in the registry for the euro and the peso (Treasury).
Consumer price series for each country are not captured yet; the World Bank API
that serves the price level also serves them. Until both exist for a country,
its reading is used as dated and the app says which year it is from.

### Confidence grade

One letter per place, from rules in a YAML file (`data/federation/rules.yaml`,
proposed):

| Grade | Rule                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- |
| A     | Two or more official country readings within 10% of each other, an official city factor, a rent source, all dated within two years. |
| B     | An official country reading, plus an official city factor or a rent source.                                                         |
| C     | An official country reading only. The city is shown as the country average.                                                         |
| D     | Any layer rests on a hand-entered estimate or a reading older than three years.                                                     |

With the inputs captured so far, no place reaches A or B: no city layer and no
rent source is in the registry yet. The nine EU countries would be C with a
measured range; the rest C with one reading.

## 4. Capture, collect, combine

```mermaid
flowchart LR
  subgraph Capture
    A1[APIs with no key<br/>World Bank, Eurostat, Treasury]
    A2[APIs with a key<br/>BEA, HUD, BLS]
    A3[Pages a person reads<br/>plan handbooks, per diem tables]
    A4[Hand-read cross-checks<br/>crowd-sourced sites, only if terms allow]
  end
  subgraph Collect
    B1[Fetch job proposes values<br/>with the response as evidence]
    B2[Checks: bounds, biggest believable move,<br/>right source, second source]
    B3[Pull request with change log<br/>and delta report]
    B4[Evidence notes<br/>date, link, quoted figure]
  end
  subgraph Combine
    C1[Registry layers<br/>country, city, rent, reference]
    C2[Build step: re-base, pick,<br/>range, grade]
    C3[Place basket with range,<br/>sources and grade]
  end
  A1 --> B1
  A2 --> B1
  A3 --> B3
  A4 --> B4
  B1 --> B2 --> B3 --> C1
  B4 -. flags only .-> C2
  C1 --> C2 --> C3
  C3 --> D[App: cost, range,<br/>grade, where from]
```

This sits on what already exists:

| Step    | Already built                                                             | To add                                                                 |
| ------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Capture | Source records with prompts; fetch jobs; recorded-response fixtures       | Jobs for the other no-key sources; keyed jobs once keys exist.         |
| Collect | Runner checks; tiers; change log; in-bounds series may merge on their own | An evidence folder for hand-read cross-checks (below).                 |
| Combine | Dated values with sources; generated docs; "where from" in the app        | The build step that turns layers into a basket with a range and grade. |

**What is automatic.** Series from APIs with no key, inside their bounds, newest
value only (tier A). **What waits for a person.** Any revision of an old value
(the World Bank revises its extrapolated years), anything read from a page, any
new source, and any change to the priority list or the grade rules.

**Hand-read cross-checks as evidence.** A proposed file per reading,
`data/evidence/<place>/<date>-<source>.yaml`: who read it, when, the address,
the figure as printed, the credit line the site asks for, and the terms it was
read under. The build compares it with the range and reports. It is never copied
into a basket. This is only switched on for a site whose terms allow it; see the
next section.

## 5. The Numbeo question

Facts as read on Numbeo's own pages on 2026-12-25 (through a fetch tool, from
stored copies; short quotes only):

- **Free use.** "Use of Numbeo data is free for personal use", with a link back
  when reused on blogs, websites or social media. Academic and media reuse "must
  give appropriate credit". The licence page says commercial use, including
  internal business use, needs a paid plan.
- **Is an account and token needed?** For the API, yes. It is a paid product:
  Basic 260 USD a month for 200,000 queries, Professional 480 USD, Enterprise
  1,250 USD, and the page says it "Includes commercial usage rights".
- **A free academic route.** The page titled "Application for Free Academic API
  License" says "Temporary unavailable."
- **Collecting the public pages with a job.** Not allowed: the terms say
  automated collection is "strictly prohibited" without prior written
  permission.
- **Derivative works.** The terms bar copying, distributing or building
  derivative works from the data unless the terms, another licence or written
  permission allow it.

Whether a free, open-source calculator that stores baskets built partly from
Numbeo figures counts as "academic" or "personal" use is not something this
document can decide. It is the owner's reading to make, and this is not legal
advice. The safe path is to ask. A draft for the owner to send:

> Subject: Permission to cite Numbeo figures in an open-source retirement
> calculator
>
> Hello. I maintain "Nest & Next", a free, open-source retirement planning
> calculator (github.com/pacphi/retirement-calculator). It has no ads, no
> accounts and no paid tier.
>
> I would like to ask three things:
>
> 1. May the project show, for a fixed list of about 30 cities, a few Numbeo
>    figures read by hand from your public pages, each with a credit and a link
>    to Numbeo, as a cross-check beside figures from official statistics?
> 2. May those hand-read figures be stored in the project's public repository
>    with the date read and the link?
> 3. Is the free academic API licence available for a project like this, and if
>    so, how do I apply?
>
> The project would not scrape your site, and would not republish your data
> through an API or a data feed. Thank you.

Until an answer exists in writing, the design treats Numbeo as a source a person
may consult and nothing more. The baskets must stand on official data without
it.

## 6. What today's baskets look like against the first inputs

Real numbers, from the registry as built on 2026-12-25. They are comparisons,
not corrections.

### Against the World Bank country level

"Country layer" is the app's US national basket ($4,620 a month before health
costs) times the World Bank index for 2025. It has no city factor, so a
cheap-city basket is expected to sit below it and a capital-city basket above
it.

| Place (basket style per its note) | Basket today, $/month | Country layer, $/month | Basket vs layer |
| --------------------------------- | --------------------: | ---------------------: | --------------: |
| Uruguay (Montevideo)              |                 2,200 |                  3,349 |            −34% |
| Greece                            |                 2,320 |                  3,028 |            −23% |
| New Zealand (Auckland)            |                 3,198 |                  4,147 |            −23% |
| Costa Rica (San José)             |                 2,250 |                  2,886 |            −22% |
| Mexico (Lake Chapala)             |                 2,250 |                  2,716 |            −17% |
| Portugal (Porto, Algarve)         |                 2,520 |                  3,000 |            −16% |
| Spain                             |                 2,730 |                  3,173 |            −14% |
| Italy                             |                 2,890 |                  3,366 |            −14% |
| Austria (Vienna, Klagenfurt)      |                 3,570 |                  3,917 |             −9% |
| France                            |                 3,550 |                  3,824 |             −7% |
| Japan (Tokyo)                     |                 2,955 |                  3,190 |             −7% |
| Netherlands                       |                 3,940 |                  4,006 |             −2% |
| Colombia (Medellín)               |                 1,984 |                  1,899 |             +5% |
| Australia (Sydney)                |                 4,695 |                  4,379 |             +7% |
| South Africa (Cape Town)          |                 2,208 |                  1,999 |            +10% |
| Panama (Panama City)              |                 2,550 |                  2,295 |            +11% |
| Malaysia (Penang)                 |                 1,720 |                  1,543 |            +11% |
| Thailand (Chiang Mai)             |                 1,780 |                  1,490 |            +19% |
| Bahamas                           |                 6,050 |                  5,034 |            +20% |
| Philippines (Manila)              |                 2,030 |                  1,650 |            +23% |
| Vietnam (Da Nang)                 |                 1,660 |                  1,333 |            +25% |

Inputs not yet captured: the five US places (they need BEA regional parities,
which need a key) and "Bulgaria / Romania" (one basket for two countries; the
World Bank gives Bulgaria 46.7 and Romania 48.8).

What this does and does not say. The cheaper Asian baskets sit above the country
level, which fits a foreign couple spending more than local residents do.
Uruguay, Greece, New Zealand and Costa Rica sit well below it; Montevideo,
Auckland and San José are capitals or largest cities, so a basket a third below
the national level deserves a second look. It does **not** say those baskets are
wrong: the US reference basket is itself an estimate, and one country index
cannot see city or lifestyle.

### Three official readings of the same nine countries

All re-based to Austria = 100, so they can be compared.

| Country     | World Bank 2024 | Eurostat price level 2024 | Eurostat pensioner index, late 2026 (with rent) | Range of the three | App basket today |
| ----------- | --------------: | ------------------------: | ----------------------------------------------: | -----------------: | ---------------: |
| Bulgaria    |              54 |                        48 |                                              60 |              48–60 |    48 (combined) |
| Romania     |              57 |                        48 |                                              62 |              48–62 |    48 (combined) |
| Greece      |              77 |                        69 |                                              78 |              69–78 |               65 |
| Portugal    |              78 |                        71 |                                              79 |              71–79 |               71 |
| Spain       |              82 |                        76 |                                              82 |              76–82 |               76 |
| Italy       |              87 |                        82 |                                              82 |              82–87 |               81 |
| France      |             100 |                        90 |                                              97 |             90–100 |               99 |
| Netherlands |             103 |                       101 |                                             101 |            101–103 |              110 |

Reading it: the official sources disagree by 2 to 14 points. The pensioner
index, which includes rent and a retiree's spending pattern, puts Bulgaria and
Romania 12 to 14 points higher than the general price level does. The app's
baskets for Portugal, Spain and France fall inside the official range; Greece
and Italy fall just below it; the Netherlands sits 7 points above it. The three
readings are for different years (2024, 2024 and late 2026), which is part of
the gap; the time adjustment in section 3 would narrow it.

## 7. Changes to the data model

Proposed, not built:

```yaml
# data/params/places/portugal.yaml (new records beside the existing profile)
place.portugal.geo:
  values:
    2026-01-01: { country: PRT, city: Porto, eurostat_geo: PT, bea_area: null }

# data/federation/rules.yaml (one file, tunable)
country_level:
  priority:
    [eurostat.pensioner-correction-coefficients, worldbank.price-level-index]
  default_range_pct: 10 # an assumption, used when there is one reading
city_factor:
  priority:
    [bea.regional-price-parities, eurostat.duty-station-correction-coefficients]
  default_when_missing: { value: 1.0, range_pct: 20, label: country average }
grades: { A: ..., B: ..., C: ..., D: ... }
```

- Each place gains a small `geo` record that names its country and city in each
  source's own codes. That is the join key; it is curated by hand and reviewed.
- Layers are ordinary parameters (the `econ.*` records added here are the
  first), so they inherit dates, sources, bounds, staleness and the "where from"
  control.
- The combined basket is **built**, not stored: `pnpm data:build` writes it
  beside the parameters with its range, grade and the list of readings used. A
  stored basket would hide which input moved it.
- The current hand-built baskets stay in place, labeled as estimates, until a
  place's built basket passes its acceptance test. Then the place switches over,
  one at a time, each as its own reviewed change with an impact report.
- Source records gain the `federation` block used in this proposal's records
  (level, coverage, whose costs, role). The maintainer guide and the generated
  source catalog should document and show it; that is a small change to
  `tools/registry` owned by another workstream.

## 8. What the user sees

Plain words, at an 8th-grade reading level:

- **A range, not a single figure.** "About $2,500 a month. Official figures put
  it between $2,300 and $2,900."
- **A grade with one sentence.** "Grade C: we know the country's price level
  from official statistics, but not this city's. Costs in a small town can be
  lower, and in the capital higher."
- **The year.** "Based on 2025 price levels."
- **Where from.** The existing control lists each layer's source, date and trust
  label.
- **The plan uses the range.** The "money lasts to" result is shown for the low,
  middle and high cost, so the user sees how much the uncertainty matters to
  them.

## 9. Risks and open questions

| Risk or question                                                                                | What to do about it                                                                              |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| The country index describes all residents, not a foreign retired couple.                        | Say so. Use the pensioner index where it exists. Keep lifestyle as a user choice.                |
| Official city data stops at capitals outside the US, EU and Japan.                              | Grade C, wide range, plain note. Do not invent a city factor.                                    |
| Exchange rates move price levels a lot from year to year.                                       | Date every reading; apply the time adjustment once CPI series are captured.                      |
| The reference US basket is unsourced.                                                           | Capture the BLS spending survey for households 65 and older first.                               |
| Eurostat's 2024 first-half pensioner figures sit well above the second half for some countries. | Unexplained on the pages read. Compare within one period; ask Eurostat.                          |
| Reuse terms for Eurostat's coefficients outside the EU.                                         | Its notice limits some non-EU data to non-commercial reuse; confirm before storing those cities. |
| Per diem as a city signal.                                                                      | Untested idea. Test against BEA metros before any use.                                           |
| The join between a place and each source's city code is hand-made.                              | Keep it in one reviewed record per place; test that every code resolves.                         |
| World Bank revises its extrapolated years.                                                      | Already handled: a revision needs a person.                                                      |

## 10. Build plan

Each phase ends with tests that must pass before the next begins.

| Phase | Work                                                                                                                                                                         | Acceptance test                                                                                                                         |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | **Done here.** Two country series, jobs, recorded responses, source survey.                                                                                                  | Parser tests pass on the recordings; every recorded value equals the registry.                                                          |
| 1     | Country layer for every place: add OECD and the new Eurostat dataset; place `geo` records; time adjustment with CPI and exchange rates; the build step with range and grade. | Every place builds with a range; the spread table in section 6 is generated, not typed; no layer lacks a source or a stated assumption. |
| 2     | Reference basket from the BLS spending survey; category structure from ICP and Eurostat.                                                                                     | Each basket line names its reading; the hold-one-out test runs for EU countries.                                                        |
| 3     | City layer and rent where official data exists: BEA and HUD (keys), Eurostat capitals, Japan.                                                                                | Hold-one-out error is reported for US metros; places with a city source reach grade B or A.                                             |
| 4     | App: range, grade, year; plan result at low, middle and high cost.                                                                                                           | UI tests through labels; a place with no city source says "country average" on screen.                                                  |
| 5     | Switch places from hand-built to built baskets, one at a time.                                                                                                               | Each switch is its own change with an impact report and the owner's review.                                                             |
| 6     | Evidence folder and hand-read cross-checks, only for sites whose terms allow it.                                                                                             | A cross-check outside the range opens a review note and changes no number.                                                              |

## 11. Three ways to scope it

| Option                                   | What you get                                                                                                                                     | What it leaves out                                                  | Effort |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | ------ |
| A. Country level with ranges             | Phases 1 and 4. Every place gets a sourced country level, a range and a grade. Baskets stay hand-built but are shown against the official range. | Category and city detail.                                           | Small  |
| **B. Official federation (recommended)** | Phases 1 to 5. Category structure, city and rent where official data exists, built baskets replacing hand-built ones place by place.             | City detail for smaller cities outside the US, EU and Japan.        | Medium |
| C. B plus a licensed city source         | Phases 1 to 6 plus a paid or academic licence for a crowd-sourced API feeding the city layer.                                                    | Nothing, but it adds a cost and a dependence on one vendor's terms. | Large  |

Why B. It delivers everything official data can support, it needs no licence,
and it leaves a clean slot (the city layer and the evidence folder) for C later
if Numbeo or another source grants terms. A alone would leave the hand-built
baskets as the numbers users plan with. C should wait for a written answer on
terms and for proof from the hold-one-out test that the official layers are
sound.

## 12. Decisions for the owner

1. Pick a scope: A, B or C. **Decided 27 December 2026: B, official sources.**
2. Send the Numbeo question, or decide not to use Numbeo.
3. Register the BEA and HUD keys (already planned); phase 3 waits on them.
   **Done 26 December 2026**, with BLS. Their jobs run from GitHub and 78
   reference numbers are on file (`data/params/econ/us-prices.yaml`): BEA price
   parities for all items and for rents, HUD rents for one, two and three
   bedrooms, and two BLS price indexes. Nothing in the app reads them yet.
4. Say whether a range and a grade on screen are acceptable in place of a single
   figure.
5. Say whether baskets may switch from hand-built to built one place at a time,
   each with an impact report, or all at once.

## Sources read for this proposal

Each has a record under `data/sources/` saying exactly what was read and what
was not.

- World Bank:
  [indicator page](https://data.worldbank.org/indicator/PA.NUS.PRVT.PLI),
  [API documentation](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation),
  [call structure](https://datahelpdesk.worldbank.org/knowledgebase/articles/898581-api-basic-call-structures),
  [licences](https://datacatalog.worldbank.org/public-licenses)
- Eurostat:
  [purchasing power parities data](https://ec.europa.eu/eurostat/web/purchasing-power-parities/information-data),
  [copyright notice](https://ec.europa.eu/eurostat/web/main/help/copyright-notice),
  [correction coefficients](https://ec.europa.eu/eurostat/web/civil-servants-remuneration/information-data),
  metadata for
  [pensioners](https://ec.europa.eu/eurostat/cache/metadata/en/prc_colc_nat_esms.htm),
  [EU cities](https://ec.europa.eu/eurostat/cache/metadata/en/prc_colc_tot_esms.htm)
  and
  [cities outside the EU](https://ec.europa.eu/eurostat/cache/metadata/en/prc_colc_ext_esms.htm)
- OECD:
  [price level indices](https://www.oecd.org/en/data/indicators/price-level-indices.html),
  [terms and conditions](https://www.oecd.org/en/about/terms-conditions.html),
  [health statistics](https://www.oecd.org/en/data/datasets/oecd-health-statistics.html)
- United Nations ICSC: [retail price indices](https://icsc.un.org/Home/DataRPI)
- US State Department:
  [post allowance](https://allowances.state.gov/web920/cola.asp),
  [per diem](https://allowances.state.gov/web920/per_diem.asp),
  [quarterly reports page](https://allowances.state.gov/Reports.asp)
- US Defense Department:
  [overseas COLA tables](https://www.travel.dod.mil/Allowances/Overseas-Cost-of-Living-Allowance/Overseas-COLA-Tables/)
- US BLS:
  [average price data](https://www.bls.gov/cpi/factsheets/average-prices.htm)
- WHO: [Global Health Expenditure Database](https://apps.who.int/nha/database)
- Numbeo: [terms of use](https://www.numbeo.com/common/terms_of_use.jsp),
  [Data API](https://www.numbeo.com/common/api.jsp),
  [academic licence page](https://www.numbeo.com/common/apply_academic_api.jsp),
  [data licence](https://www.numbeo.com/premium/commercial-license)
- Others: [WhereNext open data](https://getwherenext.com/data),
  [LivingCost.org](https://livingcost.org/about),
  [Zillow research data](https://www.zillow.com/research/data/)

This is an engineering proposal, not legal, tax or investment advice.
