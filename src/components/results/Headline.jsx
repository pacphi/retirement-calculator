import { C, FIGURE } from "../theme.js";
import { usd0 } from "../format.js";
import { resolveAnnualFee, resolveReturn } from "../../finance/returns.js";
import { SS_TRUSTEES_REPORT_YEAR } from "../../retirementData.js";

/**
 * Headline result panel — sustainable income after benefits start.
 *
 * @param {{ steady: object, s: object, mc: object|null, onTrack: boolean, effHaircut: number, effCutYear: number }} props
 */
export function Headline({ steady, s, mc, onTrack, effHaircut, effCutYear }) {
  // Use the preset-resolved return the engine actually projects with (a chosen
  // preset overrides the raw realReturn slider), so the caption matches the numbers.
  const grossReturn = resolveReturn(s.returnPreset, s.realReturn);
  // The projection compounds at the return left after yearly investment costs.
  const effReturn = grossReturn - resolveAnnualFee(s.annualFee);
  return (
    <div className="rc-stat" style={{ background:"var(--header-bg)", borderRadius:14, borderTop:"3px double var(--header-accent)", padding:"22px 24px", color:"var(--header-ink)", marginBottom:16 }}>
      <div style={{ fontSize:11, letterSpacing:1.8, textTransform:"uppercase", color:"var(--header-accent)", fontWeight:700, marginBottom:8 }}>Sustainable income after benefits start</div>
      <div style={{ display:"flex", alignItems:"baseline", gap:12, flexWrap:"wrap" }}>
        <div style={{ ...FIGURE, fontSize:46, color:"var(--header-ink)" }}>{usd0(steady.net)}</div>
        <div style={{ fontSize:13, color:"var(--header-mut)" }}>/ yr after federal tax · today's dollars</div>
      </div>
      <div style={{ marginTop:8, fontSize:13.5, lineHeight:1.55, color:"var(--header-mut)", maxWidth:"72ch" }}>
        {usd0(steady.net/12)}/mo starting around your age {steady.startAgeA} · spending need then {usd0(steady.targetNeed)}/yr{steady.liveSav>0?` · includes ${usd0(steady.liveSav)}/yr lower housing cost`:""}
      </div>
      <div style={{ fontSize:12.5, lineHeight:1.6, color:"var(--header-mut)", marginTop:6, maxWidth:"72ch" }}>
        You're modeling spending of <b>{usd0(steady.modeledSpend)}/yr</b>. At your withdrawal rate the plan can sustain up to <b>{usd0(steady.sustainableCapacity)}/yr</b> — assuming your base return holds, so this ceiling moves with the markets and isn't guaranteed.{steady.surplus>0 ? ` The ${usd0(steady.surplus)}/yr you don't spend stays invested as a buffer against weak returns, taxes, or long-term care — not a separate pot to draw on.` : ""}
      </div>
      <div style={{ marginTop:14, display:"inline-flex", alignItems:"center", gap:8, background:onTrack?"color-mix(in srgb, var(--pos) 22%, transparent)":"color-mix(in srgb, var(--neg) 22%, transparent)", border:`1px solid ${onTrack?C.viridian:C.clay}`, borderRadius:999, padding:"6px 13px", fontSize:13, fontWeight:600 }}>
        <span style={{ width:8, height:8, borderRadius:99, background:onTrack?"var(--header-pos)":"var(--header-neg)" }} />
        {onTrack ? `On track -- after-tax income covers the modeled spending need` : `Short of the modeled spending need`}
      </div>
      {!onTrack && <ShortfallWhy steady={steady} />}
      <div style={{ marginTop:10, fontSize:11.5, color:"var(--header-mut)" }}>
        Social Security modeled at {s.ssMode==="full" ? "100% (assumes Congress acts)" : `${Math.round(effHaircut*100)}% from ${effCutYear}${(s.ssMode==="trustees"||s.ssMode==="oasi")?` (${SS_TRUSTEES_REPORT_YEAR} Trustees report${s.ssMode==="oasi"?", retirement fund alone":""})`:""}`} · change it under Step two
      </div>
      <div style={{ marginTop:8, fontSize:11.5, color:"var(--header-mut)", lineHeight:1.5 }}>
        This figure assumes the same {(effReturn*100).toFixed(1)}% return above inflation every single year ({(grossReturn*100).toFixed(1)}% before investment costs). Real markets rise and fall, and a bad stretch early in retirement can leave less.{mc ? ` Monte Carlo median (P50): ${usd0(mc.sustainableIncome.p50)}/yr; 10th–90th pct ${usd0(mc.sustainableIncome.p10)}–${usd0(mc.sustainableIncome.p90)}/yr.` : ` Run Monte Carlo (below) for the realistic range.`}
      </div>
    </div>
  );
}

/**
 * ShortfallWhy — when the plan is short, break down WHY: the income sources that
 * make up after-tax income, the tax drag, the spending need, and the gap. All values
 * are read from the already-computed `steady` object (no recomputation). The engine
 * solves each year independently — there is no carried-forward shortfall — so a "short"
 * verdict means even guaranteed income plus the sustainable withdrawal can't cover the
 * year's need.
 */
function ShortfallWhy({ steady }) {
  const gap = Math.max(0, steady.targetNeed - steady.net);
  const rows = [
    { label: "Guaranteed income (Social Security + pension)", value: steady.guaranteed },
    ...(steady.rentInc > 0 ? [{ label: "Rental income", value: steady.rentInc }] : []),
    { label: "Sustainable portfolio withdrawal", value: steady.wd },
    { label: "Less federal & residence tax", value: -steady.tax, neg: true },
  ];
  const line = (label, value, opts = {}) => (
    <div style={{ display:"flex", justifyContent:"space-between", gap:12, fontSize:12.5, padding:"3px 0", color: opts.strong ? "var(--header-ink)" : "var(--header-mut)", fontWeight: opts.strong ? 700 : 400 }}>
      <span>{label}</span>
      <span style={{ fontFamily:"'JetBrains Mono',monospace", color: opts.neg ? "var(--header-neg)" : (opts.strong ? "var(--header-ink)" : "var(--header-mut)") }}>
        {opts.neg ? "-" : ""}{usd0(Math.abs(value))}{opts.suffix || ""}
      </span>
    </div>
  );
  return (
    <div style={{ marginTop:12, padding:"12px 14px", background:"color-mix(in srgb, var(--neg) 12%, transparent)", border:"1px solid color-mix(in srgb, var(--neg) 35%, transparent)", borderRadius:11 }}>
      <div style={{ fontSize:11, letterSpacing:1, textTransform:"uppercase", color:"var(--header-neg)", fontWeight:700, marginBottom:6 }}>
        Why it falls short
      </div>
      {rows.map((r) => line(r.label, r.value, { neg: r.neg }))}
      <div style={{ borderTop:"1px solid rgba(255,255,255,.14)", margin:"5px 0" }} />
      {line("After-tax income", steady.net, { strong: true })}
      {line("Modeled spending need", steady.targetNeed, { strong: true })}
      {line("Annual gap", gap, { strong: true, neg: true })}
      <div style={{ marginTop:8, fontSize:11.5, color:"var(--header-mut)", lineHeight:1.5 }}>
        Each year is modeled on its own — a shortfall isn't carried forward and compounded.
        A "short" verdict means that even guaranteed income plus the sustainable withdrawal
        doesn't cover this year's need. To close the gap, raise income (later claiming, larger
        portfolio), lower the spending need, or choose a lower-cost location.
      </div>
    </div>
  );
}
