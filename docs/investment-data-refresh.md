# Refreshing the example funds

The example funds and the target stock and bond mixes live in
`data/params/investments/funds.yaml` (parameters `invest.funds` and
`invest.allocation_split`). The app makes no runtime network calls. Review the list every
quarter, or sooner when a fund changes its index or its cost.

The app shows what each fund **holds** and what it **costs**. It does not show past
returns, because a good past does not predict the future. Do not add return figures back.

## 1. What each fund entry needs

| Field | What to enter | Where to read it |
| --- | --- | --- |
| `id`, `name`, `ticker`, `provider`, `vehicle` | As the fund company prints them | The fund's own page |
| `category` | Plain name of what it tracks, such as "S&P 500 index" | The fund's own page |
| `assetClass` | `equity` or `bond`. A single company's stock is not a bond fund | Your judgment, from what it holds |
| `holds` | One plain sentence on what the fund owns | The fund's "investment approach" text |
| `expenseRatio` | Yearly cost as a fraction (`0.0003` is 0.03%) | The fund's page or prospectus |
| `indexGroup` | The same value on every fund that tracks the same index | The fund's stated benchmark |
| `coreWeight` | Share of its asset class relative to other funds (default 1). This is our choice | See the `notes` on `invest.funds` |
| `riskTiers`, `phases` | Which risk levels and life phases show the fund | Our choice |
| `accreditedOnly` | `true` only when the fund is limited to accredited investors | The fund's offering documents |
| `citation` | The page the cost and holdings were checked against | The page you actually read |
| `signupUrl` | A real page for opening an account or buying the fund | The provider's site |

Funds that share an `indexGroup` are shown as one row, with the others listed as
alternatives. That keeps three copies of one index from looking like three holdings.

## 2. Research prompt

Give this to a research assistant, human or AI, one fund at a time:

```text
You are checking one fund for the Nest & Next retirement calculator.
Fund: [name] ([ticker])
Open the fund company's own page for this fund.
Find: the index or benchmark it tracks, one plain sentence on what it holds, and its
current expense ratio with the "as of" date.
Rules:
1. Copy each value exactly as the page prints it. Do not round, convert or estimate.
2. For each value give the sentence or table row it came from, the page address, and today's date.
3. If a value is not on the page, write NOT FOUND. Never fill a gap from memory or from another site.
4. If two pages disagree on the cost, report both and say which is newer.
5. Do not report past returns.
Return a table: field | value | quoted text | page address.
```

## 3. Before you merge

Challenge the candidate list:

- Is the cost the fund company's current figure, or a rounded number from an aggregator?
  If sources disagree, say so in the `notes` of `invest.funds`.
- Is every fund in the bond group really a bond fund?
- Does a fund need accredited-investor or qualified-purchaser status? A fund that most
  users cannot buy does not belong on this list.
- Does every risk level and phase still have at least one stock fund and one bond fund?
  (`src/investmentData.test.js` checks this.)
- Are the `citation` and `signupUrl` links real pages you opened?

## 4. Update the data

1. Edit `data/params/investments/funds.yaml`. Set `last_verified` to the day you checked
   and move `review_by` forward.
2. Run `pnpm data:build` and `pnpm data:docs`.
3. Run `pnpm data:freeze` if the fund list itself changed, because the logic tests read
   the frozen copy.
4. Run `pnpm test` and `pnpm test:data`.
5. Commit with a message that says what changed and why.
