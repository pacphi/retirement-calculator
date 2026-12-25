import { C } from "../theme.js";
import { pensionColaRule, pensionHasUnguaranteedFloor, pensionRealFactor, survivorOptionFactor } from "../../calculatorCore.js";
import { ohioStrsLongServiceYears } from "../../pensionData.js";
import { DEFAULT_PENSION_TYPE, TAX_YEAR } from "../../retirementData.js";
import { Field, NumberInput, Segmented, Section, AssumptionIcon } from "../atoms/index.jsx";
import { usd0 } from "../format.js";
import { TrustBadge, WhereFrom, pensionParamIds } from "../provenance/index.jsx";

// Shared by every pensionType's result summary below -- was hand-copied 9 times.
const RESULT_BOX_STYLE = { fontSize:12, color:C.slate, background:"var(--surface-2)", borderRadius:8, padding:"9px 11px", lineHeight:1.5 };
function PensionResultBox({ children }) {
  return <div style={RESULT_BOX_STYLE}>{children}</div>;
}

/**
 * What happens to the pension after it starts: the plan's cost-of-living rule in plain words
 * (from the registry), and what the pension buys 20 years on at the plan's inflation rate.
 * Every pension is shown in today's dollars, so "keeps pace with prices" reads as flat.
 */
function PensionColaNote({ s, set, pensionType, pension }) {
  const hasFloor = pensionHasUnguaranteedFloor(pensionType);
  const floorOn = s.calstrsFloorOn !== false;
  const rule = pensionColaRule(pensionType, { unguaranteedFloor: floorOn });
  const inflation = Number(s.inflation) || 0;
  const startAge = Math.max(Number(s.pensionAge) || 0, Number(s.ageB) || 0);
  const ctx = {
    yearsPaid: 20, ageAtStart: startAge, inflation, userCola: s.genericCola,
    startBenefit: pension, yearsUntilStart: Math.max(0, startAge - (Number(s.ageB) || 0)),
  };
  const after20 = pensionRealFactor(rule, ctx);
  const pctKept = Math.round(after20 * 100);
  // What the same pension buys with only the guaranteed increase, for the switch's caption.
  const pctGuaranteed = hasFloor ? Math.round(pensionRealFactor(pensionColaRule(pensionType, { unguaranteedFloor: false }), ctx) * 100) : null;
  const floorPct = hasFloor ? Math.round(pensionColaRule(pensionType).purchasingPowerFloor * 100) : null;
  return (
    <div role="note" aria-label="Pension cost-of-living adjustment" style={{ ...RESULT_BOX_STYLE, marginTop:8 }}>
      <b style={{ color:C.ink }}>After it starts:</b> {hasFloor && !floorOn ? "Adds 2% of your starting benefit each year (not compounded). The extra payments that protect buying power are switched off below." : rule.summary}{" "}
      {pctKept >= 100
        ? <>At {(inflation*100).toFixed(1)}% inflation it still buys as much after 20 years as on day one.</>
        : <>At {(inflation*100).toFixed(1)}% inflation, after 20 years it buys about <b style={{ color:C.ink }}>{pctKept}%</b> of what it buys on day one ({usd0(pension * after20)}/yr in today's dollars). The plan uses the shrinking amount.</>}
      {hasFloor && (
        <div style={{ marginTop:8, paddingTop:8, borderTop:`1px solid ${C.line}` }}>
          <label style={{ display:"flex", gap:8, alignItems:"flex-start", cursor:"pointer", color:C.ink }}>
            <input type="checkbox" checked={floorOn} onChange={(e) => set("calstrsFloorOn")(e.target.checked)} style={{ marginTop:2 }} />
            <span>Count the extra payments that keep this pension at {floorPct}% of its first-year buying power</span>
          </label>
          <span style={{ display:"block", marginTop:4 }}>
            CalSTRS pays these today but does not guarantee them: they depend on money being available. With them off, this pension buys about {pctGuaranteed}% after 20 years.
            <TrustBadge id="pension.calstrs.cola" as="assumption" />
          </span>
        </div>
      )}
    </div>
  );
}

// Shared AFC/High-3/final-compensation field, used by every pensionType except "generic"
// (which has no formula-derived compensation input). Also the "reset to assumed" affordance --
// previously present only in the drs/fers blocks and missing from the other 6 pensionTypes.
function CompensationField({ label, hint, afcAuto, afcEff, incomeB, set }) {
  return (
    <Field
      label={<>{label}{afcAuto && <AssumptionIcon title={`Auto-filled from the spouse's current income because no ${label.toLowerCase()} was entered. Wages are held flat in real terms, so today's salary stands in for it. Type a value to override.`} />}</>}
      hint={hint}
    >
      <NumberInput value={afcEff} onChange={set("afc")} prefix="$" suffix="/yr" />
      {afcAuto
        ? <span style={{ display:"block", fontSize:11, color:C.brassDeep, marginTop:5, lineHeight:1.4 }}>Assumed from the spouse's income ({usd0(Number(incomeB)||0)}) — wages are held flat in real terms, so this is a placeholder. Type a value to override.</span>
        : <span onClick={()=>set("afc")(null)} style={{ display:"inline-block", fontSize:11, color:C.brassDeep, marginTop:5, cursor:"pointer", textDecoration:"underline" }}>Reset to assumed (spouse's income)</span>}
    </Field>
  );
}

/**
 * Step five — Spouse's pension. Off by default; when included, pensionType selects the
 * formula: WA DRS (TRS 2/3), federal FERS, CalSTRS, CalPERS, Texas TRS, NYSTRS, Ohio STRS,
 * military (High-3 / BRS), or a generic user-entered defined-benefit pension.
 *
 * @param {{ s: object, set: function, setProp: function, afcAuto: boolean, afcEff: number, steady: object }} props
 */
export function Pension({ s, set, afcAuto, afcEff, steady }) {
  const pensionType = s.pensionType || DEFAULT_PENSION_TYPE;
  // The benefit in its first year. steady.pension is the amount in the steady-state year,
  // which may already have lost buying power under the plan's cost-of-living rule.
  const pensionStart = steady.pensionAtStart ?? steady.pension;
  return (
    <Section eyebrow="Step five" title="Spouse's pension">
      <Field label="Include a pension"><Segmented value={s.pensionOn} onChange={set("pensionOn")} options={[{label:"Include",value:true},{label:"Skip",value:false}]} /></Field>
      {s.pensionOn && (<>
        <Field label="Pension type" hint="Which formula applies to the spouse's pension.">
          <Segmented value={pensionType} onChange={set("pensionType")} options={[
            {label:"CalSTRS",value:"calstrs"}, {label:"CalPERS",value:"calpers"},
            {label:"Texas TRS",value:"txtrs"}, {label:"NYSTRS",value:"nystrs"},
            {label:"Ohio STRS",value:"ohiostrs"}, {label:"WA DRS",value:"drs"},
            {label:"Federal (FERS)",value:"fers"}, {label:"Military",value:"military"},
            {label:"Other / generic",value:"generic"},
          ]} />
        </Field>
        <WhereFrom ids={pensionParamIds(pensionType)} label="Where this pension's rules come from" style={{ margin:"-8px 0 12px" }} />

        {pensionType === "drs" && (<>
          <div className="rc-inputs">
            <Field label="System" hint="TRS and SERS use the same formula here."><Segmented value={s.system} onChange={set("system")} options={[{label:"TRS",value:"TRS"},{label:"SERS",value:"SERS"}]} /></Field>
            <Field label="Plan" hint="Plan 2 = 2%/yr · Plan 3 = 1%/yr."><Segmented value={s.plan} onChange={set("plan")} options={[{label:"Plan 2",value:2},{label:"Plan 3",value:3}]} /></Field>
            <Field label="Years of service"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at" hint="Before 65 it's reduced."><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="Average final compensation (AFC)" hint="Avg pay over the spouse's highest 60 consecutive months." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            DRS calculates the monthly benefit from monthly AFC; this app annualizes the same formula. {s.plan===2?"2%":"1%"} x {s.pYears} x {usd0(afcEff)}{steady.erf!=null&&steady.erf<1?` x ${steady.erf.toFixed(4)} early factor`:""} = <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote || (steady.erf!=null&&steady.erf<1?"Early retirement uses the current DRS factor table.":"")}
          </PensionResultBox>
          <Field label="Survivor option (if the pension-holder dies first)" hint="A DRS election, not a bet — priced with the published joint-and-survivor factor.">
            <Segmented value={s.life.pensionPct} onChange={(v)=>set("life")({ ...s.life, pensionPct:v })}
              options={[{label:"0% (single life)",value:0},{label:"50%",value:50},{label:"66.67%",value:66.67},{label:"100%",value:100}]} />
            {(() => {
              const gap = Number(s.ageB) - Number(s.ageA); // member (spouse B) minus beneficiary
              const factor = survivorOptionFactor(s.life.pensionPct, gap);
              const gapWord = gap === 0 ? "the same age" : `${Math.abs(gap)} yr${Math.abs(gap) === 1 ? "" : "s"} ${gap < 0 ? "older" : "younger"} than the member`;
              return (
                <span role="note" style={{ display:"block", fontSize:11, color:C.mut, marginTop:5, lineHeight:1.5 }}>
                  {Number(s.life.pensionPct) > 0
                    ? <>Priced like DRS prices it: electing {s.life.pensionPct}% reduces the pension to <b style={{ color:C.ink }}>×{factor.toFixed(3)}</b> from day one (2026 TRS 2/3 factor; beneficiary {gapWord}), and the survivor then receives {s.life.pensionPct}% of that reduced benefit. If the beneficiary dies first, the benefit pops back up to the single-life amount.</>
                    : <>Single life pays the most while the pension-holder lives but stops at their death — DRS requires the spouse&apos;s notarized consent for this choice.</>}
                  {" "}If the pension-holder dies before the pension starts, the surviving spouse receives the statutory lifetime annuity (RCW 41.32.895) — modeled automatically.
                  {!s.life.on && <> <b style={{ color:C.brassDeep }}>Turn on life expectancy in Step 9 (Travel &amp; longevity)</b> to set each spouse&apos;s expected age at death — that's what actually triggers this election in the plan.</>}
                </span>
              );
            })()}
          </Field>
        </>)}

        {pensionType === "fers" && (<>
          <div className="rc-inputs">
            <Field label="Years of FERS service"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at" hint="Immediate-retirement eligibility depends on age + years."><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="High-3 average salary" hint="Average of the highest 3 consecutive years of basic pay." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            FERS pays 1% x High-3 x years of service, or 1.1% if starting at 62+ with 20+ years. Immediate retirement (this simplified model) needs 62+/5yrs, 60+/20yrs, or 57+/30yrs of service. 57 is the minimum retirement age for people born in 1970 or later; it is lower for older workers (55 to 56 and 10 months). Retiring at that age with 10 to 29 years is allowed with a 5% cut for each year under 62 — that path isn't modeled. <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote}
            {" "}FERS survivor-annuity election isn&apos;t modeled yet — the calculator doesn&apos;t reduce this pension or price a survivor share for FERS the way it does for WA DRS.
          </PensionResultBox>
        </>)}

        {pensionType === "calstrs" && (<>
          <div className="rc-inputs">
            <Field label="Tier" hint="2% at 60: hired on/before Dec 31, 2012. 2% at 62 (PEPRA): hired on/after Jan 1, 2013."><Segmented value={s.calstrsTier || "2at60"} onChange={set("calstrsTier")} options={[{label:"2% at 60",value:"2at60"},{label:"2% at 62 (PEPRA)",value:"2at62"}]} /></Field>
            <Field label="Years of service credit"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at"><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="Final compensation" hint="Highest 12 or 36 consecutive months, per the tier's rule." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            CalSTRS pays service credit x age factor x final compensation ({(s.calstrsTier||"2at60")==="2at60"?"30+ years adds a 0.2% career factor, capped at 2.4%":"no career-factor enhancement, capped at 2.4%"}). <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote}
            {" "}Survivor election isn&apos;t modeled for CalSTRS — the reduction is actuarial per-election, not a published factor table.
          </PensionResultBox>
        </>)}

        {pensionType === "calpers" && (<>
          <div className="rc-inputs">
            <Field label="Tier" hint="CalPERS has no single canonical formula — these are two representative tiers."><Segmented value={s.calpersTier || "classic2at55"} onChange={set("calpersTier")} options={[{label:"Classic 2% at 55",value:"classic2at55"},{label:"PEPRA 2% at 62",value:"pepra2at62"}]} /></Field>
            <Field label="Years of service"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at"><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="Final compensation" hint="Highest 12 (Classic) or 36-month average (PEPRA), per employer contract." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            This representative CalPERS tier pays benefit factor x years of service x final compensation. <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote}
            {" "}Your actual employer's contracted formula may differ; survivor election isn&apos;t modeled here (actuarial per-election, no published table).
          </PensionResultBox>
        </>)}

        {pensionType === "txtrs" && (<>
          <div className="rc-inputs">
            <Field label="Years of service credit"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at"><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="Average of 5 highest annual salaries" hint="Members in the grandfathered tiers use a 3-year average instead — not modeled separately here." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            Texas TRS pays 2.3% x years x average salary. It is paid in full at 65 with 5 years, or at 62 or older once age plus years reaches 80 (the Rule of 80). Retire earlier and it is cut: 5% for each year under 62 if you meet the Rule of 80 or have 30 years; otherwise TRS&apos;s own table applies from age 55 (47% at 55, 67% at 60, 93% at 64). These are the rules for members who joined on or after September 1, 2014; earlier members have gentler rules that are not modeled. <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote}
          </PensionResultBox>
        </>)}

        {pensionType === "nystrs" && (<>
          <div className="rc-inputs">
            <Field label="Years of NY service credit"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at"><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="Final average salary (5-yr)" hint="Average of the 5 highest consecutive school years (Tier 6)." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            NYSTRS Tier 6 pays a service-tiered factor (1.67%/yr under 20; 1.75% flat at 20; 35% + 2%/yr beyond 20) x final average salary, unreduced at 63 (or 58 with 30+ years, under a 2026 law). Retiring before 63 cuts the pension 6.5% for each year early (55 → 48%, 61 → 87%). NYSTRS does not say how a 30-year member who retires before 58 is cut; this app measures that cut from 63, which may be too low. <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote}
          </PensionResultBox>
        </>)}

        {pensionType === "ohiostrs" && (<>
          <div className="rc-inputs">
            <Field label="Years of service"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at"><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="Final average salary (5-yr)" hint="Average of the 5 highest years of Ohio earnings." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            STRS Ohio pays 2.2% x years x final average salary. This app only works out the full, unreduced pension: age 65 with 5 years, or {ohioStrsLongServiceYears(TAX_YEAR + Math.max(0, (Number(s.pensionAge)||0) - (Number(s.ageB)||0)))} or more years at any age for a pension starting in {TAX_YEAR + Math.max(0, (Number(s.pensionAge)||0) - (Number(s.ageB)||0))}. The years needed change by retirement date (32 through May 2035, then 33, then 34 from June 2037) and the board has changed them often, so check with STRS Ohio. A reduced early pension is worked out person by person with no published table, so it isn&apos;t guessed here. <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote}
          </PensionResultBox>
        </>)}

        {pensionType === "military" && (<>
          <div className="rc-inputs">
            <Field label="Plan" hint="Legacy High-3: entered service before 2018 (or opted out of BRS). BRS: entered on/after Jan 1, 2018."><Segmented value={s.militaryPlan || "highThree"} onChange={set("militaryPlan")} options={[{label:"Legacy High-3",value:"highThree"},{label:"Blended (BRS)",value:"brs"}]} /></Field>
            <Field label="Years of service"><NumberInput value={s.pYears} onChange={set("pYears")} /></Field>
            <Field label="Pension starts at" hint="Retired pay begins immediately at separation once the 20-year cliff is met — set this to the age you'll separate."><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <CompensationField label="High-3 average basic pay" hint="Average of the highest 3 years of basic pay." afcAuto={afcAuto} afcEff={afcEff} incomeB={s.incomeB} set={set} />
          <PensionResultBox>
            {(s.militaryPlan||"highThree")==="brs" ? "BRS pays 2.0% x years x High-3 pay." : "Legacy High-3 pays 50% of High-3 pay at 20 years, plus 2.5% per additional year."} There is a hard 20-year cliff under either system — no partial pension below 20 years of service. <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(pensionStart/12)}/mo). {steady.pensionNote}
            {" "}Survivor Benefit Plan (SBP) election isn&apos;t modeled — it would cost 6.5% of the elected base for a 55% survivor annuity.
          </PensionResultBox>
        </>)}

        {pensionType === "generic" && (<>
          <div className="rc-inputs">
            <Field label="Monthly pension benefit" hint="A known benefit amount — no formula, straight from the plan's statement."><NumberInput value={s.genericPensionMonthly} onChange={set("genericPensionMonthly")} prefix="$" suffix="/mo" /></Field>
            <Field label={<>Yearly increase (COLA)<TrustBadge id="pension.generic.cola_default" /></>} hint="How much the pension rises each year after it starts. It starts at 0 because most private pensions never rise. To find yours, look for 'cost-of-living adjustment' in your plan's summary or benefit statement."><NumberInput value={s.genericCola} onChange={set("genericCola")} suffix="%" /></Field>
            <Field label="Pension starts at" hint="The age the benefit statement says payments begin."><NumberInput value={s.pensionAge} onChange={set("pensionAge")} /></Field>
          </div>
          <PensionResultBox>
            <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(pensionStart)}/yr</b> ({usd0(Number(s.genericPensionMonthly)||0)}/mo). Survivor election isn&apos;t modeled for a generic pension; enter your own reduced-survivor amount instead if that applies.
          </PensionResultBox>
        </>)}
        <PensionColaNote s={s} set={set} pensionType={pensionType} pension={pensionStart} />
      </>)}
    </Section>
  );
}
