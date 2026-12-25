# Refreshing the places (cost of living and foreign tax)

Each place is a file under `data/params/places/` (for example `austria.yaml`), holding
two registry parameters: `place.<slug>.profile` (the monthly cost basket, health and
long-term-care costs, and the notes shown in the app) and, for places outside the US,
`place.<slug>.residence_tax`. `places.index` in `_index.yaml` sets the display order.
`LOCATIONS` and `INTL_TAX` in `src/retirementData.js` are built from those parameters;
do not edit them in code. The app makes no runtime network calls for these figures.

Every place figure is an **estimate** (tier C) and is shown with the estimate label. The
sources behind the baskets are still listed by hand in `docs/sources.md` (sections 11 to
13, 17 and 23); they do not yet have source records of their own.

The rules in `data/README.md` apply here as everywhere: never enter a number that was not
read at its source, add a new dated line instead of overwriting, and leave
`last_verified: null` when a figure could not be checked.

## 1. Research prompt template

Hand this to a research agent (or run it yourself with web search), one location at
a time:

> Research current cost-of-living, tax treatment, and retiree-visa terms for
> [country/location], anchored to its major expat/retiree city or cities. Report:
> a monthly USD couple cost basket matching this shape —
> `{rent, groceries, utilities, transport, dining, entertainment, misc}` — with the
> Numbeo (or equivalent) source and fetch date for each figure; the VAT/GST rate;
> whether the country taxes US retirees on a worldwide, territorial, or
> remittance basis, and at roughly what effective rate on IRA/401(k)
> distributions specifically (not just headline brackets); whether a US Social
> Security government-pension exemption applies under a US tax treaty (or
> explicitly note if no treaty exists); current retiree-visa requirements
> (income/deposit thresholds, minimum age, path to permanent residency or lack
> thereof); and an estimate (or explicit "not found") for annual long-term-care
> cost. Flag explicitly wherever a source blocked automated verification (a 403,
> a bot-block, a stale/self-flagged Numbeo page) — those facts should be treated
> as secondary-sourced, not machine-verified, in the write-up.

## 2. Validate with brutal-honesty-review before merging

Before updating the place file, run the candidate figures through the
`brutal-honesty-review` skill (or an agentic-qe validation pass). Specifically
challenge:

- Is the cost basket a real, dated figure — or a stale/rounded number carried over
  from a prior refresh?
- Does the addlTaxRate reflect the actual IRA/401(k)/pension treatment, not just a
  headline income-tax bracket that may not apply to a retiree's income mix? The
  range across existing entries spans 0.00 (territorial systems) to ~0.10
  (worldwide-taxation systems with no exemption) — don't apply one default.
- Does the location's retiree-visa story hold up? If the only realistic path is a
  high-net-worth investor product, or no dedicated retiree visa exists at all
  (as with New Zealand and Japan in this dataset), the `note` field must say so
  plainly — a **product-honesty flag** — rather than implying an easy pathway that
  doesn't exist.
- Is `ltcAnnual` sourced, or a placeholder? Several current entries (Uruguay,
  South Africa, Colombia) are explicitly flagged as low-confidence placeholders in
  their `note` field because no authoritative annual figure was found — preserve
  that honesty rather than presenting an estimate as sourced fact.
- Is exchange-rate sensitivity noted where relevant (e.g. Colombia's COP moved
  ~15% in two months during the original research pass)?

## 3. Update the data and cite it

1. Edit the place's file under `data/params/places/`: add a new dated line under
   `values` in `place.<slug>.profile` with the validated basket. Keep the shape of the
   existing line. Set `last_verified` to the day you read the sources, or leave it
   `null` and say in `notes` what could not be checked.
2. For a place outside the US, do the same in `place.<slug>.residence_tax`, following
   the treaty-aware shape (`pensionExclusion`, `taxesTradWithdrawal`, `retireRate`,
   `exposureNotes`). `inheritanceRulesForPlace()` in `src/retirementData.js` needs no
   per-place change: it routes any place with `region !== "US"` through the foreign
   branch.
3. A new place also needs its slug in `places.index` (`data/params/places/_index.yaml`).
4. Record where the figures came from. Preferred: a source file under `data/sources/`
   named in the parameter's `source`. Until the place sources are moved there, add the
   links to `docs/sources.md` as before.
5. Run `pnpm data:build` and `pnpm data:docs`, then `pnpm test:data` (live data) and
   `pnpm data:impact` to see what the change does to the sample households.
6. `pnpm test` reads a frozen copy of the data, so it does not see the change. Re-freeze
   (`pnpm data:freeze`) only in a change that also updates the expected results of the
   tests that move, and say why each moved.
7. Run `pnpm lint:md` and `pnpm links` if a doc changed.
8. Add a section to `data/CHANGELOG.md` and commit with a message that says what
   changed and why.
