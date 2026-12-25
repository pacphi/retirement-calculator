import { C, FIGURE } from "../theme.js";
import { usd0 } from "../format.js";
import { TAX_YEAR } from "../../retirementData.js";
import { TAXABLE_ACCOUNT_NOTE, WhereFrom } from "../provenance/index.jsx";

// The rules behind the "Federal tax" tile.
const FEDERAL_TAX_IDS = [
  "us.fed.income_tax.brackets.single", "us.fed.income_tax.brackets.married",
  "us.fed.std_deduction.single", "us.fed.std_deduction.married",
  "us.fed.senior_bonus.amount", "us.fed.ss_benefit_tax.thresholds.married",
];

/**
 * Stats — 4-tile metrics grid.
 *
 * @param {{ steady: object, simSS: object, simNo: object, horizon: number, swr: number }} props
 */
export function Stats({ steady, simSS, simNo, horizon, swr }) {
  const lastsTxt = (d) => d ? `age ${d}` : `beyond ${horizon}`;
  return (
    <>
    <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:10, marginBottom:8 }}>
      {[
        { k:`Portfolio at age ${steady.startAgeA}`, v:usd0(steady.FV), s:`Invested savings + value of later property sales, when all income is flowing (work stopped, Social Security & pension started). @${(swr*100).toFixed(1)}% -> ${usd0(steady.wd)}/yr.` },
        { k:"Lifetime benefits", v:usd0(steady.guaranteed), s:`Social Security + pension before tax` },
        { k:"Savings last", v:lastsTxt(simSS.depAge), s:`After the taxes this model counts. Without SS: ${lastsTxt(simNo.depAge)}` },
        { k:"Federal tax", v:usd0(steady.tax), s:`Estimated with ${TAX_YEAR} federal rules` },
      ].map((x,idx)=>(
        <div key={idx} className="rc-stat" style={{ background:C.panel, border:`1px solid ${C.line}`, borderTop:`2px solid ${C.brass}`, borderRadius:12, padding:"14px 16px" }}>
          <div style={{ fontSize:11.5, color:C.slate, fontWeight:600, marginBottom:7 }}>{x.k}</div>
          <div style={{ ...FIGURE, fontSize:24, color:C.ink }}>{x.v}</div>
          <div style={{ fontSize:11.5, color:C.mut, marginTop:6, lineHeight:1.45 }}>{x.s}</div>
        </div>
      ))}
    </div>
    <div style={{ marginBottom:16, fontSize:11.5, color:C.mut, lineHeight:1.5 }}>
      {TAXABLE_ACCOUNT_NOTE}
      <WhereFrom ids={FEDERAL_TAX_IDS} label="Where the federal tax rules come from" style={{ marginTop:4 }} />
    </div>
    </>
  );
}
