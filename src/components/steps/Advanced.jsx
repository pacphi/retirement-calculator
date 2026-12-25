import { C } from "../theme.js";
import { Field, NumberInput, Segmented, Section } from "../atoms/index.jsx";
import {
  DEFAULT_ANNUAL_FEE, GLIDEPATH_DEFAULTS, HEALTH_EXTRA_COST_GROWTH, HISTORICAL_REAL_RETURN, LOCATIONS, RETURN_MODEL_DEFAULTS,
  RETURN_PRESETS, TAXABLE_BASIS_SHARE_DEFAULT, WITHDRAWAL_RATES,
} from "../../retirementData.js";
import { resolveAnnualFee, resolveReturn, resolveVolatility } from "../../finance/returns.js";
import { resolveWithdrawalRate } from "../../finance/plan.js";
import { pretaxShareOfA } from "../../finance/rmd.js";
import { usd0 } from "../format.js";
import { TrustBadge, WhereFrom, longTermCareFactsText, ltcIsPlaceholder, placeProfileId, returnPresetId } from "../provenance/index.jsx";

const locByName = (n) => LOCATIONS.find(l => l.name === n);
// 0.046 -> "4.6"
const pct1 = (x) => (Math.round((Number(x) || 0) * 1000) / 10).toFixed(1);
const numOrNull = (v) => (v === "" || v == null ? null : (Number(v) || 0) / 100);
const note = { margin:"-8px 0 14px", fontSize:11.5, color:C.mut, lineHeight:1.5 };

/**
 * Advanced / assumptions step (Wave: now a normal wizard step, no longer collapsed).
 *
 * @param {{ s: object, set: function }} props
 */
export function Advanced({ s, set }) {
  const grossReturn = resolveReturn(s.returnPreset, s.realReturn);
  const fee = resolveAnnualFee(s.annualFee);
  const swing = resolveVolatility(s.returnPreset, s.volatility);
  const swingId = s.returnPreset && s.returnPreset !== "custom" ? `model.returns.volatility.${s.returnPreset}` : "model.returns.volatility";
  const wr = resolveWithdrawalRate(s);
  const autoRate = resolveWithdrawalRate({ ...s, swrMode: "auto" });
  const guardrailsOn = s.spendingStrategy === "guardrails";
  const shareA = pretaxShareOfA(s);
  return (
      <Section eyebrow="Step eleven" title="Strategy & assumptions">
        <Field label="Return assumption">
          <Segmented
            value={s.returnPreset}
            onChange={set("returnPreset")}
            options={[
              { value: "conservative", label: `Conservative ${pct1(RETURN_PRESETS.conservative.realReturn)}%` },
              { value: "balanced",     label: `Balanced ${pct1(RETURN_PRESETS.balanced.realReturn)}%` },
              { value: "growth",       label: `Growth ${pct1(RETURN_PRESETS.growth.realReturn)}%` },
              { value: "custom",       label: "Custom" },
            ]}
          />
        </Field>
        {/* Provenance: the preset return is a choice this tool makes, not a forecast. */}
        {returnPresetId(s.returnPreset) && (
          <div style={{ margin:"-8px 0 14px", fontSize:11.5, color:C.mut, lineHeight:1.5 }}>
            This preset assumes {Math.round(RETURN_PRESETS[s.returnPreset].stockShare * 100)}% of your savings in stocks and the rest in bonds, earning what each earned in the US from 1900 to 2025: stocks {pct1(HISTORICAL_REAL_RETURN.stocks)}% a year above inflation, bonds {pct1(HISTORICAL_REAL_RETURN.bonds)}%. That is the past, not a promise.<TrustBadge id={returnPresetId(s.returnPreset)} />
            <WhereFrom ids={returnPresetId(s.returnPreset)} label="Where this return comes from" style={{ marginTop:3 }} />
          </div>
        )}
        {s.returnPreset === "custom" && (
          <Field label="Custom real return (%/yr)">
            <NumberInput
              value={Math.round(s.realReturn * 1000) / 10}
              onChange={(v) => set("realReturn")((Number(v) || 0) / 100)}
              step={0.1}
            />
          </Field>
        )}
        <Field label="Yearly investment costs (%)" hint={`Fund fees and any advice fees, as a percent of your savings each year. Leave blank to use ${pct1(DEFAULT_ANNUAL_FEE)}%, what the average mutual-fund dollar paid in 2025. Enter 0 to count none.`}>
          <NumberInput
            value={s.annualFee == null ? "" : Math.round(s.annualFee * 10000) / 100}
            onChange={(v) => set("annualFee")(numOrNull(v))}
            step={0.05} min={0} max={3} suffix="%"
          />
        </Field>
        <div style={note}>
          Costs come off your return every year: {pct1(grossReturn)}% before costs is {pct1(grossReturn - fee)}% after. One full point of costs would leave {pct1(grossReturn - 0.01)}%, and over 30 years that is roughly a quarter less money.<TrustBadge id="model.fees.yearly_default" />
          <WhereFrom ids="model.fees.yearly_default" label="Where the cost figure comes from" style={{ marginTop:3 }} />
        </div>
        <Field label="Yearly swing in returns (±%)" hint="How much returns jump around from year to year. Used only for the what-if range. Each preset carries the swing measured for its own mix of stocks and bonds since 1900. Type a number to use your own; clear it to go back.">
          <NumberInput
            value={s.volatility == null || s.volatility === "" ? "" : Math.round(s.volatility * 1000) / 10}
            onChange={(v) => set("volatility")(numOrNull(v))}
            step={0.5} min={0} max={30} suffix="%"
          />
        </Field>
        <div style={note}>
          Using ±{pct1(swing)}% a year. More in stocks means a higher return and bigger swings.<TrustBadge id={swingId} />
          <WhereFrom ids={swingId} label="Where the swing figure comes from" style={{ marginTop:3 }} />
        </div>
        <Field label="Sequence stress">
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" aria-label="Bad first decade (sequence stress)"
              checked={!!s.showStress} onChange={(e) => set("showStress")(e.target.checked)} />
            Show a "bad first decade" return path on the long-run chart
          </label>
        </Field>
        <Field label="Return model" hint="How the engine assigns per-year portfolio returns. Blended uses one rate; glidepath tilts from equity-heavy early to bond-heavy near retirement; by bucket weights each account's rate by balance.">
          <Segmented
            value={s.returnModel?.mode ?? RETURN_MODEL_DEFAULTS.mode}
            onChange={(v) => set("returnModel")({ ...(s.returnModel ?? RETURN_MODEL_DEFAULTS), mode: v })}
            options={[
              { value: "blended",   label: "Blended" },
              { value: "byBucket",  label: "By bucket" },
              { value: "glidepath", label: "Glidepath" },
            ]}
          />
        </Field>
        {(s.returnModel?.mode ?? RETURN_MODEL_DEFAULTS.mode) === "glidepath" && (
          <>
            <Field label="Equity % now" hint="Equity allocation at the start of the projection. Declines linearly to the retirement value.">
              <NumberInput
                value={s.returnModel?.equityPctNow ?? GLIDEPATH_DEFAULTS.equityPctNow}
                onChange={(v) => set("returnModel")({ ...(s.returnModel ?? RETURN_MODEL_DEFAULTS), equityPctNow: Number(v) || 0 })}
                step={5} min={0} max={100} suffix="%"
              />
            </Field>
            <Field label="Equity % at retirement" hint="Equity allocation when the last spouse stops working. Held constant through the decumulation phase.">
              <NumberInput
                value={s.returnModel?.equityPctAtRetire ?? GLIDEPATH_DEFAULTS.equityPctAtRetire}
                onChange={(v) => set("returnModel")({ ...(s.returnModel ?? RETURN_MODEL_DEFAULTS), equityPctAtRetire: Number(v) || 0 })}
                step={5} min={0} max={100} suffix="%"
              />
            </Field>
          </>
        )}
        <p style={{ fontSize:11, color:C.mut, lineHeight:1.5, margin:"4px 0 10px" }}>
          The what-if range runs 1,000 made-up futures around your return and shows the middle and the
          10th to 90th percentile. The glide path is optional; the what-if range uses its average mix.
        </p>
        <WhereFrom ids={["econ.us.real_return.stocks", "econ.us.real_return.bonds", "model.returns.stock_share"]} label="Where the stock and bond returns come from" style={{ margin:"-4px 0 12px" }} />
        <Field label={`Inflation — ${(s.inflation*100).toFixed(1)}%`} hint="Translates today's costs into future dollars in the breakdowns."><input type="range" min={1} max={5} step={0.5} value={s.inflation*100} onChange={(e)=>set("inflation")(Number(e.target.value)/100)} style={{ width:"100%", accentColor:C.brass }} /></Field>
        <Field label={`Health costs rise faster than prices by — ${pct1(s.healthCostGrowth ?? HEALTH_EXTRA_COST_GROWTH)}% a year`} hint="Applied to health insurance, out-of-pocket health costs and long-term care, on top of general inflation. Set it to 0 to keep health costs level with prices.">
          <input type="range" aria-label="Health costs rise faster than prices by (percent a year)" min={0} max={6} step={0.1}
            value={Math.round((s.healthCostGrowth ?? HEALTH_EXTRA_COST_GROWTH) * 1000) / 10}
            onChange={(e) => set("healthCostGrowth")(Number(e.target.value) / 100)} style={{ width:"100%", accentColor:C.brass }} />
        </Field>
        <div style={note}>
          The starting figure, {pct1(HEALTH_EXTRA_COST_GROWTH)}%, is how much faster Medicare Part B premiums rose than Social Security raises from 2005 to 2024. Carrying that forward for your whole plan is our assumption; costs may rise more slowly, especially outside the US.<TrustBadge id="model.health.extra_cost_growth" />
          <WhereFrom ids="model.health.extra_cost_growth" label="Where the health-cost figure comes from" style={{ marginTop:3 }} />
        </div>
        <Field label="Withdrawal rate" hint={`How much of your savings the headline assumes you take out in the first year. Your plan draws on savings for about ${wr.years} years.`}>
          <Segmented
            value={wr.mode === "flexible" && !guardrailsOn ? "auto" : wr.mode}
            onChange={(v) => set("swrMode")(v)}
            options={[
              { value: "auto", label: `Research estimate ${pct1(autoRate.rate)}%` },
              ...(guardrailsOn ? [{ value: "flexible", label: `Flexible spending ${pct1(WITHDRAWAL_RATES.flexible30)}%` }] : []),
              { value: "custom", label: "My own" },
            ]}
          />
        </Field>
        {wr.mode === "custom" && (
          <Field label="My withdrawal rate (%)">
            <NumberInput value={Math.round((Number(s.swr) || 0) * 1000) / 10} onChange={(v) => set("swr")((Number(v) || 0) / 100)} step={0.1} min={0} max={10} suffix="%" />
          </Field>
        )}
        <div style={note}>
          {wr.mode === "custom"
            ? "You set this rate yourself."
            : wr.basis === "flexible"
              ? `Morningstar's research estimate for people who cut spending after bad years (${pct1(WITHDRAWAL_RATES.flexible30)}%). It is offered here because spending guardrails are on. Your guardrails are simpler than the methods Morningstar tested.`
              : wr.basis === "35-year"
                ? `Morningstar's research estimate for a 35-year retirement with steady spending (${pct1(WITHDRAWAL_RATES.base35)}%), the longest figure we have on file. Your plan is longer than 30 years, so the 30-year figure (${pct1(WITHDRAWAL_RATES.base30)}%) would be too high.${wr.years > 35 ? " Your plan is longer than 35 years, so even this may be too high." : ""}`
                : `Morningstar's research estimate for a 30-year retirement with steady spending: money was left at the end in 9 of 10 of its simulations.`}
          {" "}These are research estimates that change every year, not rules.{!guardrailsOn && wr.mode !== "custom" ? ` A higher figure (${pct1(WITHDRAWAL_RATES.flexible30)}%) applies only to people who cut spending in bad years; turn on spending guardrails to use it.` : ""}
          <TrustBadge id={wr.basis === "35-year" ? "model.withdrawal.base_rate_35y" : wr.basis === "flexible" ? "model.withdrawal.flexible_rate_30y" : "model.withdrawal.base_rate_30y"} />
          <WhereFrom ids={["model.withdrawal.base_rate_30y", "model.withdrawal.base_rate_35y", "model.withdrawal.flexible_rate_30y"]} label="Where the withdrawal rates come from" style={{ marginTop:3 }} />
        </div>
        <Field label="Your own money in the regular investment account (%)" hint={`Of the money in a regular (taxable) investment account, how much did you put in yourself? The rest is growth, and growth is taxed as a capital gain when you take it out. Leave blank if you do not know: the app then assumes ${Math.round(TAXABLE_BASIS_SHARE_DEFAULT * 100)}%.`}>
          <NumberInput
            value={s.taxableBasisShare == null ? "" : Math.round(s.taxableBasisShare * 100)}
            onChange={(v) => set("taxableBasisShare")(numOrNull(v))}
            step={5} min={0} max={100} suffix="%"
          />
        </Field>
        <div style={note}>
          {s.taxableBasisShare == null ? `Assuming ${Math.round(TAXABLE_BASIS_SHARE_DEFAULT * 100)}%. This is a neutral starting point, not a measured figure.` : "Using the share you entered."}<TrustBadge id="model.tax.taxable_basis_share" />
        </div>
        {s.status !== "single" && (
          <>
            <Field label="Share of pre-tax savings in your name (%)" hint="Required withdrawals start at each person's own age, so the app needs to know whose accounts the pre-tax money is in. Leave blank to split it the way your pay is split.">
              <NumberInput
                value={s.pretaxShareA == null ? "" : Math.round(s.pretaxShareA * 100)}
                onChange={(v) => set("pretaxShareA")(numOrNull(v))}
                step={5} min={0} max={100} suffix="%"
              />
            </Field>
            <div style={note}>
              {s.pretaxShareA == null ? `Assuming ${Math.round(shareA * 100)}% is yours and ${Math.round((1 - shareA) * 100)}% is your spouse's, in proportion to pay. This is our assumption.` : "Using the split you entered."}<TrustBadge id="model.rmd.pretax_split" />
            </div>
          </>
        )}
        <Field label="Plan horizon (age)" hint="How long to project. Defaults to 95; can't be set below the older spouse's current age.">
          <NumberInput value={s.horizonAge} min={Math.max(Number(s.ageA)||0, Number(s.ageB)||0)}
            onChange={(v)=>set("horizonAge")(v===""||v==null ? 95 : Number(v))} />
        </Field>
        <Field label="Extra income tax (state / foreign)" hint={`On top of US federal. ${locByName(s.retireLoc)?.region==="US"?"State rate on retirement income.":"Net of treaty + Foreign Tax Credit (you pay the higher, not both)."} Default for ${s.retireLoc}: ${Math.round((locByName(s.retireLoc)?.addlTaxRate||0)*100)}%. Leave blank to use it.`}>
          <NumberInput value={s.stateRate==null ? "" : Math.round(s.stateRate*1000)/10} suffix="%"
            onChange={(v)=>set("stateRate")(v===""||v==null ? null : (Number(v)||0)/100)} />
        </Field>
        <Field label="Long-term care" hint={`${longTermCareFactsText() ?? ""} This plan's estimate for a year of private nursing care in ${s.retireLoc} is ${usd0(locByName(s.retireLoc)?.ltcAnnual ?? 0)}.`.trim()}>
          <Segmented value={s.ltc.on} onChange={(v)=>set("ltc")({ ...s.ltc, on:v })}
            options={[{label:"Model it",value:true},{label:"Skip",value:false}]} />
          {!s.ltc.on && (
            <span role="note" style={{ display:"block", fontSize:11.5, color:C.clay, marginTop:6, lineHeight:1.45 }}>
              Not modeled. A few years of care can use up savings sooner than this plan shows.
            </span>
          )}
          {s.ltc.on && (() => {
            const locLtc = locByName(s.retireLoc)?.ltcAnnual ?? 0;
            return (
              <div style={{ marginTop:6 }}>
                <div className="rc-inputs">
                  <Field label="Cost / yr" hint={`Default for ${s.retireLoc}: ${usd0(locLtc)} (private nursing care, an estimate). Edit to override.`}>
                    <NumberInput value={s.ltc.annual ?? locLtc} onChange={(v)=>set("ltc")({ ...s.ltc, annual:Number(v)||0 })} prefix="$" suffix="/yr" />
                  </Field>
                  <Field label="Years"><NumberInput value={s.ltc.years} onChange={(v)=>set("ltc")({ ...s.ltc, years:Number(v)||0 })} /></Field>
                  <Field label="Starts at age"><NumberInput value={s.ltc.startAge} onChange={(v)=>set("ltc")({ ...s.ltc, startAge:Number(v)||0 })} /></Field>
                </div>
              </div>
            );
          })()}
        </Field>
        {ltcIsPlaceholder(s.retireLoc) && (
          <p role="note" style={{ margin:"-8px 0 10px", fontSize:11.5, color:C.mut, lineHeight:1.5 }}>
            The long-term care cost for {s.retireLoc} is a stand-in. No published figure was found for this place.<TrustBadge id={placeProfileId(s.retireLoc)} as="placeholder" />
          </p>
        )}
        <WhereFrom
          ids={["us.health.ltc.share_needing_care", "us.health.ltc.share_using_paid_care", "us.health.ltc.avg_lifetime_cost", placeProfileId(s.retireLoc)]}
          label="Where the long-term care figures come from"
          style={{ marginTop:-8 }}
        />
      </Section>
  );
}
