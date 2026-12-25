import { C, tint } from "../theme.js";
import { Field, NumberInput, Segmented, Section } from "../atoms/index.jsx";
import { ownBenefitAtClaimMonthly, proratedFraEstimate, ssJobCovered } from "../../calculatorCore.js";
import {
  SS_OASI_PAYABLE_SHARE, SS_OASI_SHORTFALL_YEAR, SS_PAYABLE_SHARE, SS_SHORTFALL_YEAR, SS_TRUSTEES_REPORT_YEAR,
} from "../../retirementData.js";
import { usd0 } from "../format.js";
import { WhereFrom } from "../provenance/index.jsx";

const SSA_FRA_URL = "https://secure.ssa.gov/myssa/bec-plan-prep-ui/bec-home";
const pct = (x) => Math.round(x * 100);

/**
 * "Does this job pay into Social Security?" for one person on the income estimate.
 * Some public pensions replace Social Security: no tax paid in, no benefit earned. The
 * starting answer comes from the pension plan's record; the user can change it.
 */
function CoveredQuestion({ who, label, s, set }) {
  const key = who === "A" ? "ssCoveredA" : "ssCoveredB";
  const covered = ssJobCovered(s, who);
  return (
    <Field label={label} hint="Some teacher and public-safety pensions take the place of Social Security. Your pay stub shows it: look for a Social Security (FICA or OASDI) deduction.">
      <Segmented aria-label={label} value={covered} onChange={set(key)} options={[{label:"Yes",value:true},{label:"No",value:false}]} />
      {!covered && (
        <span role="note" aria-label="Social Security coverage" style={{ display:"block", fontSize:11.5, color:C.clay, marginTop:6, lineHeight:1.5 }}>
          This job does not pay into Social Security, so the income estimate counts <b>$0</b> from it. If you earned a benefit from other work, switch to <b>SSA statement</b> and enter the amount from your statement.
        </span>
      )}
    </Field>
  );
}

/**
 * Step four — When work stops & benefits begin.
 *
 * @param {{ s: object, set: function, sFull: object }} props
 */
export function Timing({ s, set, sFull }) {
  return (
    <Section eyebrow="Step four" title="When work stops & benefits begin">
      <div className="rc-inputs">
        <Field label="You stop working at"><NumberInput value={s.stopA} onChange={set("stopA")} /></Field>
        <Field label="Spouse stops at"><NumberInput value={s.stopB} onChange={set("stopB")} /></Field>
        <Field label="Your SS claim age" hint="62–70. +8%/yr to delay."><NumberInput value={s.claimA} onChange={set("claimA")} min={62} /></Field>
        <Field label="Spouse SS claim age"><NumberInput value={s.claimB} onChange={set("claimB")} min={62} /></Field>
      </div>
      <Field label="Your SS estimate source" hint="SSA statement is best. Income estimate is only a fallback.">
        <Segmented value={s.ssModeA} onChange={set("ssModeA")} options={[{label:"Income estimate",value:"estimate"},{label:"SSA statement",value:"statement"}]} />
      </Field>
      <Field label="Spouse SS estimate source">
        <Segmented value={s.ssModeB} onChange={set("ssModeB")} options={[{label:"Income estimate",value:"estimate"},{label:"SSA statement",value:"statement"}]} />
      </Field>
      {s.ssModeA==="estimate" && <CoveredQuestion who="A" label="Does your job pay into Social Security?" s={s} set={set} />}
      {s.ssModeB==="estimate" && <CoveredQuestion who="B" label="Does your spouse's job pay into Social Security?" s={s} set={set} />}
      {(s.ssModeA==="estimate" || s.ssModeB==="estimate") && (
        <div role="note" style={{ fontSize:12, color:C.clay, background:"color-mix(in srgb, var(--neg) 8%, var(--surface))", border:`1px solid ${tint(C.clay, 25)}`, borderRadius:8, padding:"9px 11px", lineHeight:1.5, marginTop:8 }}>
          ⚠ The income estimate assumes a full 35-year Social Security career. It <b>overstates</b> the benefit for a shorter covered career and <b>understates</b> it for anyone not currently earning. Prefer your SSA statement.
        </div>
      )}
      {(s.ssModeA==="statement" || s.ssModeB==="statement") && (
        <>
          <div style={{ fontSize:12, color:C.slate, marginTop:8, lineHeight:1.5 }}>
            Enter your <b>age-67 (full retirement age) monthly amount × 12</b>, from{" "}
            <a href={SSA_FRA_URL} target="_blank" rel="noreferrer" style={{ color:C.brassDeep, fontWeight:600 }}>ssa.gov → my Social Security</a>. Your claim age below adjusts it (62 ≈ −30%, 70 ≈ +24%).
          </div>
          <div className="rc-inputs">
            {s.ssModeA==="statement" && (
              <Field label="Your FRA benefit (age 67)" hint={`At your claim age (${s.claimA}): ${usd0(ownBenefitAtClaimMonthly((Number(s.ssFraA)||0)/12, s.claimA))}/mo`}>
                <NumberInput value={s.ssFraA} onChange={set("ssFraA")} prefix="$" suffix="/yr" />
              </Field>
            )}
            {s.ssModeB==="statement" && (
              <Field label="Spouse FRA benefit (age 67)" hint={`At the spouse's claim age (${s.claimB}): ${usd0(ownBenefitAtClaimMonthly((Number(s.ssFraB)||0)/12, s.claimB))}/mo · suggested from ${s.pYears} covered yrs: ${usd0(proratedFraEstimate(Number(s.incomeB)||0, s.pYears))}/yr`}>
                <NumberInput value={s.ssFraB} onChange={set("ssFraB")} prefix="$" suffix="/yr" />
              </Field>
            )}
          </div>
        </>
      )}
      <div style={{ fontSize:12, color:C.slate, background:"var(--surface-2)", borderRadius:8, padding:"9px 11px", lineHeight:1.5 }}>
        Scheduled benefits: your SS <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(sFull.ssA)}</b>, spouse SS <b style={{fontFamily:"'JetBrains Mono',monospace",color:C.ink}}>{usd0(sFull.ssB)}</b>/yr at full funding. The income estimate uses SSA bend points; your SSA statement is usually more reliable.
      </div>
      <div style={{ marginTop:14 }}>
        <Field label="Social Security funding scenario" hint={`The ${SS_TRUSTEES_REPORT_YEAR} Trustees report projects the retirement and disability funds together can pay ${pct(SS_PAYABLE_SHARE)}% of benefits from ${SS_SHORTFALL_YEAR} unless Congress acts. The retirement fund on its own runs short sooner: ${pct(SS_OASI_PAYABLE_SHARE)}% from ${SS_OASI_SHORTFALL_YEAR}.`}>
          <Segmented value={s.ssMode} onChange={set("ssMode")} options={[
            {label:"Congress acts · 100%",value:"full"},
            {label:`Trustees · ${pct(SS_PAYABLE_SHARE)}%`,value:"trustees"},
            {label:`Retirement fund alone · ${pct(SS_OASI_PAYABLE_SHARE)}%`,value:"oasi"},
            {label:"Custom",value:"custom"},
          ]} />
        </Field>
        <WhereFrom ids={["us.ss.trust_fund.payable_share", "us.ss.trust_fund.shortfall_year"]} label="Where the Social Security funding figures come from" style={{ margin:"-8px 0 12px" }} />
        {s.ssMode==="custom" && (
          <div className="rc-inputs">
            <Field label={`Benefits payable — ${s.ssHaircut}%`}>
              <input type="range" min={0} max={100} step={1} value={s.ssHaircut} onChange={(e)=>set("ssHaircut")(Number(e.target.value))} style={{ width:"100%", accentColor:C.brass }} />
            </Field>
            <Field label="Reduction starts"><NumberInput value={s.ssCutYear} onChange={set("ssCutYear")} /></Field>
          </div>
        )}
        {s.ssMode==="trustees" && (
          <Field label="Reduction starts" hint={`${SS_SHORTFALL_YEAR} is the Trustees' year for the two funds together.`}>
            <NumberInput value={s.ssCutYear} onChange={set("ssCutYear")} />
          </Field>
        )}
        {s.ssMode==="oasi" && (
          <div role="note" style={{ fontSize:12, color:C.slate, lineHeight:1.5, marginTop:6 }}>
            Benefits are cut to {pct(SS_OASI_PAYABLE_SHARE)}% from {SS_OASI_SHORTFALL_YEAR}. This is what current law provides for: the retirement fund cannot borrow from the disability fund.
          </div>
        )}
      </div>
    </Section>
  );
}
