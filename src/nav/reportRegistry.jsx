import { Gauge, TrendingUp, PieChart, Landmark, ShieldAlert, BookOpen, Home, Wallet } from "lucide-react";
import { C } from "../components/theme.js";
import { LOCATIONS, SOURCES, TAX_YEAR } from "../retirementData.js";
import { LongTermCareFacts, SourcesAndAssumptions, TAXABLE_ACCOUNT_NOTE, buildPlannerNotes } from "../components/provenance/index.jsx";
import { Staircase } from "../components/charts/Staircase.jsx";
import { YearByYear } from "../components/charts/YearByYear.jsx";
import { PortfolioFlows } from "../components/charts/PortfolioFlows.jsx";
import { LongRun } from "../components/charts/LongRun.jsx";
import { RealizedSpending } from "../components/charts/RealizedSpending.jsx";
import { Places } from "../components/charts/Places.jsx";
import { Compare } from "../components/charts/Compare.jsx";
import { IncomeMix } from "../components/charts/IncomeMix.jsx";
import { ClaimTiming } from "../components/charts/ClaimTiming.jsx";
import { BridgeSummary } from "../components/results/BridgeSummary.jsx";
import { HeadroomCard } from "../components/results/HeadroomCard.jsx";
import { AccumulationSummary } from "../components/results/AccumulationSummary.jsx";
import { Stats } from "../components/results/Stats.jsx";
import { RiskTable } from "../components/results/RiskTable.jsx";
import { Inheritance as InheritanceResult } from "../components/results/Inheritance.jsx";
import { DualTaxExposure } from "../components/results/DualTaxExposure.jsx";
import { InvestmentRecommendations } from "../components/results/InvestmentRecommendations.jsx";
import { resolveWithdrawalRate } from "../finance/plan.js";

/**
 * buildReportSections(ctx) — single source of truth for the generated report. Groups the
 * existing result/chart components into ordered, navigable sections `{ id, num, title,
 * render }`. The headline verdict is pinned separately by ReportShell, so it is not
 * repeated here. Every render() returns existing components unchanged (props from ctx).
 */
export function buildReportSections(ctx) {
  const { s } = ctx;
  return [
    {
      id: "verdict", num: 1, title: "Verdict", icon: Gauge,
      render: () => (
        <>
          <HeadroomCard headroom={ctx.headroom} horizon={ctx.horizon} />
          <Stats steady={ctx.steady} simSS={ctx.simSS} simNo={ctx.simNo} horizon={ctx.horizon} swr={resolveWithdrawalRate(s).rate} />
        </>
      ),
    },
    {
      id: "income", num: 2, title: "Income", icon: TrendingUp,
      render: () => (
        <>
          <Staircase
            compRows={ctx.compRows} benefitsOnAge={ctx.steady.startAgeA} depAge={ctx.simSS.depAge} floorAtDep={ctx.floorAtDep} needAtDep={ctx.needAtDep}
            hasRental={ctx.hasRental} pensionOn={s.pensionOn} spendBasis={s.spendBasis} retireLoc={s.retireLoc}
            onRetireLocChange={ctx.set("retireLoc")} ageA={s.ageA} onYbyOpen={ctx.setYbyOpen} onSelectYear={ctx.setSelYear}
            compTip={ctx.compTip} spendingShape={s.spendingShape} housing={s.housing} relocationYear={s.relocationYear} workLoc={s.workLoc}
            printWidth={ctx.printWidth}
          />
          <IncomeMix incomeStack={ctx.incomeStack} steadyGross={ctx.steady.gross} />
          <ClaimTiming s={s} rows={ctx.simSS.rows} steadyNet={ctx.steady.net} printWidth={ctx.printWidth} />
          <YearByYear
            rows={ctx.simSS.rows} depAge={ctx.depAge} inputs={s} selYear={ctx.selYear} onYearChange={ctx.setSelYear}
            playing={ctx.playing} onSetPlaying={ctx.setPlaying} view={ctx.ybyView} onViewChange={ctx.setYbyView}
            open={ctx.ybyOpen} onToggleOpen={() => ctx.setYbyOpen((o) => !o)} printWidth={ctx.printWidth}
          />
        </>
      ),
    },
    {
      id: "portfolio", num: 3, title: "Portfolio", icon: PieChart,
      render: () => (
        <>
          {ctx.yearsToRet > 0 && <AccumulationSummary accumulation={ctx.accumulation} retYear={ctx.retYear} />}
          <BridgeSummary rows={ctx.simSS.rows} steadyStartAge={ctx.steady.startAgeA} />
          <PortfolioFlows
            invRows={ctx.invRows} firstRmdAge={ctx.firstRmdAge} view={ctx.invView} onViewChange={ctx.setInvView}
            withdrawalOrder={s.withdrawalOrder} onWithdrawalOrderChange={ctx.set("withdrawalOrder")} printWidth={ctx.printWidth}
          />
          <LongRun
            balRows={ctx.balRows} sellDots={ctx.sellDots} mc={ctx.mc} mcRunning={ctx.mcRunning} onRunMc={ctx.runMc}
            horizon={ctx.horizon} ssMode={s.ssMode} effHaircut={ctx.effHaircut} mcSummaryLines={ctx.mcSummaryLines}
            showStress={s.showStress} hasShock={ctx.hasEmergent} printWidth={ctx.printWidth}
          />
          <RealizedSpending realizedSpending={ctx.mc?.realizedSpending ?? null} />
        </>
      ),
    },
    {
      id: "investmentRecommendations", num: 4, title: "Investment Recommendations", icon: Wallet,
      render: () => <InvestmentRecommendations s={s} />,
    },
    {
      id: "taxes", num: 5, title: "Taxes & Location", icon: Landmark,
      render: () => (
        <>
          <DualTaxExposure
            s={s}
            steadyIncomeMix={{
              ss: ctx.steady.ssHouse,
              ssTaxablePortion: ctx.steady.taxDetails?.taxableSocialSecurity,
              pension: ctx.steady.pension,
              deferredWithdrawal: ctx.steady.wd * (s.tradFrac || 0.7),
              // The engine's own figure and the household it was figured for (state tables need these).
              residenceTax: ctx.steady.taxDetails?.stateTax,
              ...ctx.steady.residence,
            }}
          />
          <Places
            locRows={ctx.locRows} steadyNet={ctx.steady.net} couple={ctx.couple} onCoupleChange={ctx.setCouple}
            stage={ctx.stage} onStageChange={ctx.setStage} openLoc={ctx.openLoc} onToggle={ctx.setOpenLoc}
            sFactor={ctx.sFactor} retYear={ctx.retYear} inflFactor={ctx.inflFactor} inflation={s.inflation}
            yearsToRet={ctx.yearsToRet} stateCode={s.stateCode} retireLoc={s.retireLoc}
            steadyIncomeMix={{
              ss: ctx.steady.ssHouse,
              ssTaxablePortion: ctx.steady.taxDetails?.taxableSocialSecurity,
              pension: ctx.steady.pension,
              deferredWithdrawal: ctx.steady.wd * (s.tradFrac || 0.7),
              // The engine's own figure and the household it was figured for (state tables need these).
              residenceTax: ctx.steady.taxDetails?.stateTax,
              ...ctx.steady.residence,
            }}
          />
          <Compare
            cmpA={ctx.cmpA} cmpB={ctx.cmpB} onPickA={ctx.setCmpA} onPickB={ctx.setCmpB} stage={ctx.stage}
            couple={ctx.couple} sFactor={ctx.sFactor} steadyNet={ctx.steady.net} inflFactor={ctx.inflFactor} retYear={ctx.retYear}
          />
        </>
      ),
    },
    {
      id: "estate", num: 6, title: "Estate", icon: Home,
      render: () => <InheritanceResult s={s} setProperty={ctx.setProperty} />,
    },
    {
      id: "risks", num: 7, title: "Risks", icon: ShieldAlert,
      render: () => (
        <RiskTable
          sFull={ctx.sFull} sTrust={ctx.sTrust} sNone={ctx.sNone} sChosen={ctx.steady} simFull={ctx.simFull} simTrust={ctx.simTrust}
          simNone={ctx.simNone} simChosen={ctx.simSS} s={s} effHaircut={ctx.effHaircut} effCutYear={ctx.effCutYear} horizon={ctx.horizon}
        />
      ),
    },
    { id: "reference", num: 8, title: "Reference", icon: BookOpen, render: () => <ReferenceSection s={s} effHaircut={ctx.effHaircut} effCutYear={ctx.effCutYear} /> },
  ];
}

/**
 * Planner's notes (written from the user's own answers), the sources and assumptions this
 * plan uses (read from the parameter registry), and the disclaimer.
 */
function ReferenceSection({ s, effHaircut, effCutYear }) {
  const notes = buildPlannerNotes(s, { payableShare: effHaircut, shortfallYear: effCutYear });
  const retireIsUS = LOCATIONS.find((l) => l.name === s?.retireLoc)?.region === "US";
  return (
    <>
      <div style={{ background: "var(--surface-2)", border: `1px solid ${C.line}`, borderRadius: 14, padding: "16px 18px" }}>
        <h3 style={{ margin: "0 0 4px", fontFamily: "'Newsreader',serif", fontWeight: 500, fontSize: 18, color: C.ink }}>Planner's notes</h3>
        <p style={{ margin: "0 0 10px", fontSize: 12, color: C.mut, lineHeight: 1.5 }}>These notes are written from your answers. Change an answer and the notes change with it.</p>
        <ul aria-label="Planner's notes" style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {notes.map((n, idx) => (
            <li key={n.id} style={{ display: "flex", gap: 10, marginBottom: idx < notes.length - 1 ? 11 : 0 }}>
              <span aria-hidden="true" style={{ flexShrink: 0, width: 6, height: 6, borderRadius: 99, background: C.brass, marginTop: 6 }} />
              <div style={{ fontSize: 13, lineHeight: 1.5, color: C.inkSoft }}><b style={{ color: C.ink }}>{n.title}</b> {n.body}</div>
            </li>
          ))}
        </ul>
      </div>

      <SourcesAndAssumptions s={s} />

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 18px", marginTop: 16 }}>
        <h3 style={{ margin: "0 0 8px", fontFamily: "'Newsreader',serif", fontWeight: 500, fontSize: 18, color: C.ink }}>More to read</h3>
        <p style={{ margin: "0 0 10px", fontSize: 12.5, color: C.slate, lineHeight: 1.5 }}>
          Tools for checking your own numbers. The health-cost figures in this plan are estimates for each place; these pages give prices for your own situation.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "7px 12px", fontSize: 12.5 }}>
          {[
            ["KFF marketplace premium calculator", SOURCES.kffAca],
            ["Medicare premiums (CMS)", SOURCES.cmsMedicare],
          ].map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noreferrer" style={{ color: C.brassDeep, fontWeight: 700 }}>{label}</a>
          ))}
        </div>
      </div>

      <p style={{ fontSize: 11, color: C.mut, lineHeight: 1.5, marginTop: 16 }}>
        Estimates for planning only — not financial, tax, or legal advice. Figures are in today's dollars; breakdowns also show a
        future-dollar equivalent. Home sale, rent and carrying-cost figures are simple planning assumptions (listed above) and assume
        the estate stays under the federal estate-tax exemption — confirm the purchase history, currency basis, and treaty treatment
        with a {retireIsUS ? "tax" : "cross-border tax"} professional. {TAX_YEAR} federal brackets. Savings from living in an inherited home begin the year after it
        is inherited; one-time moving costs are not modeled. {TAXABLE_ACCOUNT_NOTE}
        {!s.ltc.on && <>{" "}Long-term care is not modeled. <LongTermCareFacts /> Turn it on under Strategy &amp; assumptions to stress-test.</>}
      </p>
    </>
  );
}
