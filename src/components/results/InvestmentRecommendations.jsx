import { C } from "../theme.js";
import { usd0 } from "../format.js";
import { derivePhase, recommendFunds, allocateAccounts, hasAccreditedOnlyFunds } from "../../investmentAdvisor.js";
import { TrustBadge, WhereFrom } from "../provenance/index.jsx";

const PHASE_LABEL = { accumulation: "Accumulation (while working)", decumulation: "Decumulation (in retirement)" };

/** "0.03% a year ($3 per $10,000)" — the yearly cost in words a reader can check. */
export function costText(fund) {
  if (fund.expenseRatio == null) return fund.feeNote || "Cost not listed";
  const pct = +(fund.expenseRatio * 100).toFixed(3);
  const per10k = Math.round(fund.expenseRatio * 1000000) / 100; // dollars per $10,000, to the cent
  const dollars = Number.isInteger(per10k) ? `$${per10k}` : `$${per10k.toFixed(2)}`;
  return `${pct}% a year (${dollars} per $10,000)`;
}

function AllocationTable({ recommendation }) {
  const cell = { padding: "7px 8px", borderBottom: `1px solid ${C.line}`, verticalAlign: "top" };
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, marginBottom: 14 }}>
      <thead>
        <tr>
          {["Fund", "What it holds", "Yearly cost", "Target %"].map((h) => (
            <th key={h} style={{ textAlign: h === "Target %" ? "right" : "left", fontSize: 10.5, textTransform: "uppercase", letterSpacing: 0.4, color: C.mut, fontWeight: 600, padding: "6px 8px", borderBottom: `1px solid ${C.line}` }}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {recommendation.map(({ fund, alternatives = [], targetPct }) => (
          <tr key={fund.id}>
            <td style={cell}>
              <span style={{ fontFamily: "'JetBrains Mono',monospace", fontWeight: 600 }}>{fund.ticker}</span> · {fund.name}
              <div style={{ fontSize: 11, color: C.mut }}>{fund.category} · {fund.vehicle}</div>
              {alternatives.length > 0 && (
                <div style={{ fontSize: 11, color: C.mut, marginTop: 2 }}>
                  Same thing from another company: {alternatives.map((a) => `${a.ticker} (${a.provider})`).join(", ")}. They track the same index, so pick one. Owning all of them does not spread your risk.
                </div>
              )}
            </td>
            <td style={cell}>{fund.holds}</td>
            <td style={cell}>
              {costText(fund)}
              <br />
              <a href={fund.citation} target="_blank" rel="noreferrer" style={{ color: C.brassDeep, fontSize: 11 }}>Fund details ↗</a>
              {" · "}
              <a href={fund.signupUrl} target="_blank" rel="noreferrer" style={{ color: C.brassDeep, fontWeight: 700, fontSize: 11 }}>Get started ↗</a>
            </td>
            <td style={{ ...cell, textAlign: "right", fontFamily: "'JetBrains Mono',monospace" }}>
              {targetPct.toFixed(0)}%
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AccountBreakdown({ accounts, recommendation }) {
  const allocations = allocateAccounts(accounts, recommendation);
  if (!allocations.length) {
    return <div style={{ fontSize: 12.5, color: C.mut, marginBottom: 14 }}>Add accounts in the Investments step to see a per-account breakdown.</div>;
  }
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, marginBottom: 14 }}>
      <thead>
        <tr>
          {["Account", "Fund", "Amount", "Note"].map((h) => (
            <th key={h} style={{ textAlign: h === "Amount" ? "right" : "left", fontSize: 10.5, textTransform: "uppercase", letterSpacing: 0.4, color: C.mut, fontWeight: 600, padding: "6px 8px", borderBottom: `1px solid ${C.line}` }}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {allocations.flatMap(({ account, lines, note }) =>
          lines.map((line, i) => (
            <tr key={`${account.id}-${line.fund.id}`}>
              <td style={{ padding: "7px 8px", borderBottom: `1px solid ${C.line}` }}>{i === 0 ? account.name : ""}</td>
              <td style={{ padding: "7px 8px", borderBottom: `1px solid ${C.line}`, fontFamily: "'JetBrains Mono',monospace" }}>{line.fund.ticker}</td>
              <td style={{ padding: "7px 8px", borderBottom: `1px solid ${C.line}`, textAlign: "right", fontFamily: "'JetBrains Mono',monospace" }}>{usd0(line.amount)}</td>
              <td style={{ padding: "7px 8px", borderBottom: `1px solid ${C.line}`, fontSize: 11, color: C.mut }}>{i === 0 ? note ?? "—" : ""}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

/**
 * Investment Recommendations — self-contained report section. Derives the
 * household's phase from existing plan ages (no new input), recommends
 * curated funds per risk tier × phase, and renders a per-account breakdown
 * when the user entered accounts in the Investments step.
 *
 * @param {{ s: object }} props
 */
export function InvestmentRecommendations({ s }) {
  const phase = derivePhase(s);
  const previewBothPhases = !!s.previewBothPhases && phase !== "both";
  const phases = phase === "both" || previewBothPhases ? ["accumulation", "decumulation"] : [phase];
  const riskTolerance = s.riskTolerance || "moderate";
  const accreditedInvestor = !!s.accreditedInvestor;

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: "16px 18px", marginBottom: 16 }}>
      <div style={{ fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: C.brassDeep, fontWeight: 700 }}>Investment recommendations</div>
      <h3 style={{ margin: "2px 0 10px", fontFamily: "'Newsreader',serif", fontWeight: 500, fontSize: 19, color: C.ink }}>
        Example funds for your risk tolerance and phase
      </h3>

      <div role="note" style={{ fontSize: 11.5, color: C.mut, lineHeight: 1.5, padding: "8px 10px", background: "var(--surface-2)", borderRadius: 8, marginBottom: 14, borderLeft: `3px solid ${C.clay}` }}>
        Planning-grade, not advice-grade. Not a fiduciary recommendation. These are examples of low-cost funds, not picks.
        We show what each fund holds and what it costs. We do not show past returns, because a good past does not predict the future.
      </div>

      <div style={{ fontSize: 12, color: C.slate, lineHeight: 1.5, marginBottom: 12 }}>
        The split between stocks and bonds below is a rule of thumb.<TrustBadge id="invest.allocation_split" />
        <WhereFrom ids={["invest.allocation_split", "invest.funds"]} label="Where these funds and mixes come from" style={{ marginTop: 4 }} />
      </div>

      {hasAccreditedOnlyFunds(riskTolerance) && !accreditedInvestor && (
        <div role="note" style={{ fontSize: 11.5, color: C.mut, lineHeight: 1.5, padding: "8px 10px", background: "var(--surface-2)", borderRadius: 8, marginBottom: 14, borderLeft: `3px solid ${C.brass}` }}>
          Some aggressive-tier options require accredited-investor status — check the box on the Investments step to include them.
        </div>
      )}

      {previewBothPhases && (
        <div role="note" style={{ fontSize: 11.5, color: C.mut, lineHeight: 1.5, padding: "8px 10px", background: "var(--surface-2)", borderRadius: 8, marginBottom: 14, borderLeft: `3px solid ${C.brass}` }}>
          Previewing both phases — your actual phase based on your ages is {PHASE_LABEL[phase].toLowerCase()}. Turn this off on the Investments step to see only your actual phase.
        </div>
      )}

      {phases.map((p) => {
        const recommendation = recommendFunds({ riskTolerance, phase: p, accreditedInvestor });
        return (
          <div key={p} style={{ marginBottom: 18 }}>
            <h4 style={{ margin: "0 0 8px", fontSize: 14.5, fontWeight: 600, color: C.ink }}>{PHASE_LABEL[p]}</h4>
            <AllocationTable recommendation={recommendation} />
            <AccountBreakdown accounts={s.investmentAccounts} recommendation={recommendation} />
          </div>
        );
      })}
    </div>
  );
}
