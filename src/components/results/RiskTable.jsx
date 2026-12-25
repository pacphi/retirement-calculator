import { C } from "../theme.js";
import { usd0 } from "../format.js";
import { SS_OASI_PAYABLE_SHARE, SS_OASI_SHORTFALL_YEAR, SS_PAYABLE_SHARE, SS_SHORTFALL_YEAR, SS_TRUSTEES_REPORT_YEAR } from "../../retirementData.js";
import { WhereFrom } from "../provenance/index.jsx";

const pct = (share) => Math.round(share * 100);
const COUNT_WORDS = { 3: "three", 4: "four" };

/**
 * RiskTable — Social Security risk assessment panel.
 *
 * Three cases are always shown: full benefits, the Trustees' case for the two funds together,
 * and no benefits at all. When the plan uses another case (the retirement fund alone, or the
 * user's own figures) that case is added as a fourth row, so the row the plan is built on is
 * always in the table and always marked.
 *
 * @param {{ sFull: object, sTrust: object, sNone: object, sChosen?: object, simFull: object, simTrust: object, simNone: object, simChosen?: object, s: object, effHaircut: number, effCutYear?: number, horizon: number }} props
 */
export function RiskTable({ sFull, sTrust, sNone, sChosen, simFull, simTrust, simNone, simChosen, s, effHaircut, effCutYear, horizon }) {
  const rows = [
    { key:"full", share:1, lab:"Congress acts — 100%", st:sFull, sim:simFull, on:s.ssMode==="full" },
    { key:"trustees", share:SS_PAYABLE_SHARE, lab:`Trustees' ${pct(SS_PAYABLE_SHARE)}% from ${Number(s.ssCutYear)||SS_SHORTFALL_YEAR}`, st:sTrust, sim:simTrust, on:s.ssMode==="trustees" },
    { key:"none", share:0, lab:"SS eliminated — 0% (stress test)", st:sNone, sim:simNone, on:effHaircut===0 },
  ];
  // The plan's own case, when it is none of the three above.
  if (!rows.some(r => r.on) && sChosen && simChosen) {
    const from = effCutYear ?? (s.ssMode==="oasi" ? SS_OASI_SHORTFALL_YEAR : Number(s.ssCutYear)||SS_SHORTFALL_YEAR);
    const lab = s.ssMode==="oasi"
      ? `Retirement fund alone — ${pct(effHaircut)}% from ${from}`
      : `Your own case — ${pct(effHaircut)}% from ${from}`;
    rows.push({ key:"chosen", share:effHaircut, lab, st:sChosen, sim:simChosen, on:true });
    rows.sort((a, b) => b.share - a.share);
  }
  const ssShare = sFull.gross>0 ? sFull.ssHouse/sFull.gross : 0;
  const drop = sFull.net - sTrust.net;
  const okTrust = sTrust.net >= sTrust.targetNeed;
  const okNone = sNone.net >= sNone.targetNeed;
  return (
    <div style={{ background:C.panel, border:`1px solid ${C.line}`, borderRadius:14, padding:"16px 18px", marginBottom:16 }}>
      <div style={{ fontSize:11, letterSpacing:1.5, textTransform:"uppercase", color:C.brassDeep, fontWeight:700 }}>Risk assessment</div>
      <h3 style={{ margin:"2px 0 4px", fontFamily:"'Newsreader',serif", fontWeight:500, fontSize:20 }}>If Social Security is cut</h3>
      <p style={{ margin:"0 0 12px", fontSize:12.5, color:C.slate, lineHeight:1.55 }}>
        The {SS_TRUSTEES_REPORT_YEAR} Trustees report projects the retirement and disability funds together run short in {SS_SHORTFALL_YEAR}. Benefits don't stop: payroll taxes coming in would still pay {Math.round(SS_PAYABLE_SHARE*100)}% of scheduled benefits unless Congress acts, as it did in 1983. (The retirement fund on its own runs short sooner: {Math.round(SS_OASI_PAYABLE_SHARE*100)}% from {SS_OASI_SHORTFALL_YEAR}.) Here are {COUNT_WORDS[rows.length] ?? rows.length} cases against your plan:
      </p>
      <WhereFrom ids={["us.ss.trust_fund.payable_share", "us.ss.trust_fund.shortfall_year"]} label="Where the Social Security funding figures come from" style={{ marginBottom:10 }} />
      <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12.5 }}>
        <thead><tr style={{ color:C.mut, fontSize:11 }}>
          <th style={{ textAlign:"left", fontWeight:600, padding:"3px 0" }}>Scenario</th>
          <th style={{ textAlign:"right", fontWeight:600 }}>SS/yr</th>
          <th style={{ textAlign:"right", fontWeight:600 }}>Income/yr</th>
          <th style={{ textAlign:"right", fontWeight:600 }}>Lasts</th>
        </tr></thead>
        <tbody>
          {rows.map(r=>(
            <tr key={r.key} aria-current={r.on ? "true" : undefined} style={{ borderTop:`1px solid ${C.line}`, background:r.on?"var(--surface-2)":"transparent" }}>
              <td style={{ padding:"7px 0", color:C.inkSoft, fontWeight:r.on?700:400 }}>{r.on?"▸ ":""}{r.lab}</td>
              <td style={{ textAlign:"right", fontFamily:"'JetBrains Mono',monospace", color:C.slate }}>{usd0(r.st.ssHouse)}</td>
              <td style={{ textAlign:"right", fontFamily:"'JetBrains Mono',monospace", color:C.ink, fontWeight:600 }}>{usd0(r.st.net)}</td>
              <td style={{ textAlign:"right", fontFamily:"'JetBrains Mono',monospace", color: r.sim.depAge?C.clay:C.viridian }}>{r.sim.depAge?`age ${r.sim.depAge}`:`${horizon}+`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginTop:12, fontSize:12.5, color:C.inkSoft, lineHeight:1.55, background:"var(--surface-2)", borderRadius:9, padding:"10px 12px" }}>
        Social Security is about <b style={{color:C.ink}}>{Math.round(ssShare*100)}%</b> of your retirement income, so the Trustees' {Math.round(SS_PAYABLE_SHARE*100)}% case trims roughly <b style={{color:C.ink}}>{usd0(drop)}/yr</b> — and you'd still be <b style={{color:okTrust?C.viridian:C.clay}}>{okTrust?"on track":"short of your goal"}</b>. Even if it were eliminated entirely (a deliberate worst case, not a forecast), your {s.pensionOn ? "pension and savings" : "savings"} would carry you {okNone?"and still meet the goal":`to age ${simNone.depAge||95}`}.{s.pensionOn ? " A pension is not affected by any of this." : ""}
      </div>
    </div>
  );
}
