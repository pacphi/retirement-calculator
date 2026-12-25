import { INVESTMENT_FUNDS, ALLOCATION_SPLIT } from "./investmentData.js";

/**
 * Derives the household's investment phase from existing plan ages/stop-ages
 * (no new input — see step 3 "Timing"). "both" covers the retirement-transition
 * year, when one spouse has stopped working and the other has not.
 */
export function derivePhase({ ageA, stopA, ageB, stopB }) {
  const retiredA = ageA >= stopA;
  const retiredB = ageB >= stopB;
  if (retiredA && retiredB) return "decumulation";
  if (!retiredA && !retiredB) return "accumulation";
  return "both";
}

/** Is any fund in this risk tier limited to accredited investors? (Decides whether the step asks.) */
export function hasAccreditedOnlyFunds(riskTolerance, funds = INVESTMENT_FUNDS) {
  return funds.some((f) => f.accreditedOnly && f.riskTiers.includes(riskTolerance));
}

// Funds that track the same index are one choice, not several. Keep the first fund of each
// `indexGroup` as the row and list the rest as alternatives, so three S&P 500 funds are never
// shown as if they spread risk three ways.
function mergeSameIndex(funds) {
  const rows = [];
  const byGroup = new Map();
  for (const fund of funds) {
    const row = fund.indexGroup ? byGroup.get(fund.indexGroup) : null;
    if (row) {
      row.alternatives.push(fund);
      continue;
    }
    const fresh = { fund, alternatives: [], weight: Number(fund.coreWeight) > 0 ? Number(fund.coreWeight) : 1 };
    if (fund.indexGroup) byGroup.set(fund.indexGroup, fresh);
    rows.push(fresh);
  }
  return rows;
}

// Split an asset class's share across its rows in proportion to each row's weight.
function splitByWeight(rows, pct) {
  const total = rows.reduce((sum, r) => sum + r.weight, 0);
  return rows.map(({ fund, alternatives, weight }) => ({ fund, alternatives, targetPct: total > 0 ? (pct * weight) / total : 0 }));
}

/**
 * Recommends funds for a risk tier × phase, per ALLOCATION_SPLIT. Not an optimizer — a simple,
 * auditable rule: funds that track the same index are merged into one row (the others ride
 * along as `alternatives`), then each asset class's share is split by `coreWeight`.
 *
 * @param {{ riskTolerance: string, phase: string, accreditedInvestor?: boolean, funds?: object[] }} args
 *   `funds` defaults to the curated list; tests pass their own.
 * @returns {Array<{ fund: object, alternatives: object[], targetPct: number }>}
 */
export function recommendFunds({ riskTolerance, phase, accreditedInvestor, funds = INVESTMENT_FUNDS }) {
  const split = ALLOCATION_SPLIT[riskTolerance][phase];
  const eligible = funds.filter(
    (f) => f.riskTiers.includes(riskTolerance) && f.phases.includes(phase) && (!f.accreditedOnly || accreditedInvestor)
  );
  const equityFunds = eligible.filter((f) => f.assetClass === "equity");
  const bondFunds = eligible.filter((f) => f.assetClass === "bond");

  if (split.equity > 0 && equityFunds.length === 0) {
    throw new Error(`recommendFunds: no equity funds available for riskTolerance=${riskTolerance}, phase=${phase}`);
  }
  if (split.bond > 0 && bondFunds.length === 0) {
    throw new Error(`recommendFunds: no bond funds available for riskTolerance=${riskTolerance}, phase=${phase}`);
  }

  const equityRows = splitByWeight(mergeSameIndex(equityFunds), split.equity);
  const bondRows = splitByWeight(mergeSameIndex(bondFunds), split.bond);

  return [...equityRows, ...bondRows].sort((a, b) => b.targetPct - a.targetPct);
}

/** Tax-efficiency note: bond/income funds are generally better held tax-advantaged. */
export function accountNote(account, recommendation) {
  const hasBond = recommendation.some((r) => r.fund.assetClass === "bond" && r.targetPct > 0);
  if (account.type === "taxable" && hasBond) {
    return "Consider holding bond/income funds in tax-advantaged accounts rather than taxable.";
  }
  return null;
}

/** Balance-weighted dollar allocation of each account across a recommendation. */
export function allocateAccounts(accounts, recommendation) {
  return (accounts || [])
    .filter((a) => Number(a.balance) > 0)
    .map((account) => ({
      account,
      lines: recommendation.map((r) => ({
        fund: r.fund,
        amount: (Number(account.balance) || 0) * (r.targetPct / 100),
      })),
      note: accountNote(account, recommendation),
    }));
}
