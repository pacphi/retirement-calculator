import { C } from "../theme.js";
import { DEFAULT_PENSION_TYPE, TAX_YEAR } from "../../retirementData.js";
import { Field, NumberInput, Segmented, Section } from "../atoms/index.jsx";
import { usd0 } from "../format.js";

/**
 * Step ten — Travel & longevity.
 *
 * @param {{ s: object, set: function }} props
 */
export function TravelLongevity({ s, set }) {
  return (
    <Section eyebrow="Step ten" title="Travel & longevity">
      <Field label={`Travel budget — ${usd0(s.travel.amount)}/yr, ${s.travel.startYear}–${s.travel.endYear}`} hint="Calendar-year window. With taper on, the budget steps down to the slow-go share from the slow-go year onward (the classic go-go / slow-go curve).">
        <div className="rc-inputs">
          <Field label="Amount / yr"><NumberInput value={s.travel.amount} onChange={(v)=>set("travel")({ ...s.travel, amount:Number(v)||0 })} prefix="$" /></Field>
          <Field label="Start year"><NumberInput value={s.travel.startYear} onChange={(v)=>set("travel")({ ...s.travel, startYear:Number(v)||0 })} /></Field>
          <Field label="End year"><NumberInput value={s.travel.endYear} onChange={(v)=>set("travel")({ ...s.travel, endYear:Number(v)||0 })} /></Field>
        </div>
        <div style={{ marginTop:6 }}>
          <Segmented value={s.travel.taper} onChange={(v)=>set("travel")({ ...s.travel, taper:v })}
            options={[{label:"Taper (go / slow-go)",value:true},{label:"Flat",value:false}]} />
        </div>
        {s.travel.taper && (
          <div className="rc-inputs" style={{ marginTop:6 }}>
            <Field label="Slow-go from year"><NumberInput value={s.travel.slowYear} onChange={(v)=>set("travel")({ ...s.travel, slowYear:Number(v)||0 })} /></Field>
            <Field label="Slow-go spend" hint="Share of the full budget once slow-go begins."><NumberInput value={s.travel.slowPct} onChange={(v)=>set("travel")({ ...s.travel, slowPct:Number(v)||0 })} suffix="%" /></Field>
          </div>
        )}
        <div style={{ marginTop:6 }}>
          <Segmented value={s.travel.on} onChange={(v)=>set("travel")({ ...s.travel, on:v })}
            options={[{label:"Include",value:true},{label:"Skip",value:false}]} />
        </div>
      </Field>
      <Field label="Life expectancy" hint="Each spouse's expected age at death. The earlier death triggers the survivor transition — single-filer taxes, the larger SS kept, pension continuation — and the plan stops at the later death (capped by the plan horizon).">
        <Segmented value={s.life.on} onChange={(v)=>set("life")({ ...s.life, on:v })}
          options={[{label:"Model it",value:true},{label:"Skip",value:false}]} />
        {s.life.on && (
          <div style={{ marginTop:6 }}>
            <div className="rc-inputs">
              <Field label={`You — age at death`} hint={`You are ${s.ageA} now.`}><NumberInput value={s.life.deathAgeA} onChange={(v)=>set("life")({ ...s.life, deathAgeA:Number(v)||0 })} /></Field>
              <Field label={`Spouse — age at death`} hint={`Spouse is ${s.ageB} now.`}><NumberInput value={s.life.deathAgeB} onChange={(v)=>set("life")({ ...s.life, deathAgeB:Number(v)||0 })} /></Field>
            </div>
            {(() => {
              const dYearA = TAX_YEAR + (Number(s.life.deathAgeA) - Number(s.ageA));
              const dYearB = TAX_YEAR + (Number(s.life.deathAgeB) - Number(s.ageB));
              const survYou = dYearA >= dYearB;
              const firstYr = Math.min(dYearA, dYearB);
              return (
                <span role="note" style={{ display:"block", fontSize:11.5, color:C.slate, marginTop:6, lineHeight:1.45 }}>
                  <b style={{ color:C.ink }}>{survYou ? "You" : "Your spouse"}</b> survive{survYou ? "" : "s"}; the transition begins in <b style={{ color:C.ink }}>{firstYr}</b>.
                </span>
              );
            })()}
            {s.pensionOn && (s.pensionType || DEFAULT_PENSION_TYPE) === "drs" && (
              <span role="note" style={{ display:"block", fontSize:11.5, color:C.slate, marginTop:6, lineHeight:1.45 }}>
                The pension&apos;s survivor election (what the surviving spouse keeps) is set in{" "}
                <b style={{ color:C.ink }}>Step five (Pension)</b> — this only supplies the death ages that trigger it.
              </span>
            )}
            {s.pensionOn && (s.pensionType || DEFAULT_PENSION_TYPE) !== "drs" && (
              <span role="note" style={{ display:"block", fontSize:11.5, color:C.slate, marginTop:6, lineHeight:1.45 }}>
                Survivor election isn&apos;t modeled for this pension type — the pension keeps flowing in full to the
                surviving spouse (see the note on Step five for details).
              </span>
            )}
          </div>
        )}
      </Field>
    </Section>
  );
}
