// Plain-language lines about a US state's income tax profile, for the wizard and the report.
//
// Two kinds of profile (see US_STATE_TAX in retirementData.js):
//   - basis "model": the figures come from a table computed with PolicyEngine US. The lines
//     quote the model's answers for the example households named in the registry
//     (us.state.tax_model). No figure and no household is typed in here.
//   - basis "curated": an older hand-set flat rate.
// Every line is an estimate; the caller shows the "Estimate" badge and the WhereFrom control.
import { STATE_TAX_MODEL } from "../retirementData.js";

const usd = (x) => `$${Math.round(Math.max(0, Number(x) || 0)).toLocaleString("en-US")}`;
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** Kinds of income the model never taxes in this state for people 65 or older, as words. */
export function untaxedAt65plus(profile, model = STATE_TAX_MODEL) {
  if (profile?.basis !== "model" || !profile.hasIncomeTax) return [];
  return Object.entries(profile.taxes65plus)
    .filter(([, taxed]) => !taxed)
    .map(([type]) => lowerFirst(model.incomeTypes[type].replace(/ \(.*\)$/, "")));
}

/**
 * One sentence for the "where you work now" picker.
 * @returns {string|null}
 */
export function workStateNote(profile, model = STATE_TAX_MODEL) {
  if (!profile) return null;
  if (profile.basis === "model") {
    if (!profile.hasIncomeTax) return `${profile.name}: no state income tax on wages.`;
    return `${profile.name}: about ${usd(profile.examples.worker)} a year in state income tax for this example: ${lowerFirst(model.referenceHouseholds.worker)}. Your own figure is read from the same table.`;
  }
  if (profile.wageRate === 0) return `${profile.name}: no wage income tax while working here.`;
  return `${profile.name}: ~${(profile.wageRate * 100).toFixed(2)}% state wage tax applied to employment income before retirement.`;
}

/**
 * Lines for the "where you'll retire" picker and the report.
 * @returns {string[]} empty when there is no profile
 */
export function retireStateLines(profile, model = STATE_TAX_MODEL) {
  if (!profile) return [];
  if (profile.basis === "model") {
    if (!profile.hasIncomeTax) {
      return [`${profile.name}: no state income tax. Social Security, pensions and withdrawals are free of state income tax.`];
    }
    const ex = profile.examples;
    const adds = profile.socialSecurityAdds;
    const line = (key) => `${model.referenceHouseholds[key]}: about ${usd(ex[key])} a year in state income tax.`;
    const lines = [
      `${profile.name}, from a tax model's table. Examples:`,
      `${line("retiredCouple")} ${adds.retiredCouple > 0 ? `Their Social Security adds about ${usd(adds.retiredCouple)} of that.` : "Their Social Security adds nothing to it."}`,
      line("retiredSingle"),
      line("earlyRetiredCouple"),
    ];
    const free = untaxedAt65plus(profile, model);
    if (free.length) lines.push(`Never taxed here at 65 or older in the model, at any income on its table: ${free.join("; ")}.`);
    lines.push("Your own figure is read from the same table for your ages and income.");
    return lines;
  }
  if (profile.retireRate === 0) {
    return [`${profile.name}: no state income tax — SS, pension, and withdrawals are state-tax-free.`];
  }
  const parts = [];
  if (!profile.taxesSS) parts.push("SS exempt");
  if (profile.pensionExclusion === "full") parts.push("pension fully exempt");
  else if (profile.pensionExclusion > 0) parts.push(`first $${(profile.pensionExclusion / 1000).toFixed(0)}k pension exempt`);
  if (!profile.taxesTradWithdrawal) parts.push("IRA/401(k) withdrawals exempt");
  const exemptions = parts.length ? ` (${parts.join(", ")})` : "";
  return [`${profile.name}: ~${(profile.retireRate * 100).toFixed(2)}% effective state income tax on retirement income${exemptions}. A hand-set flat rate, not from the tax model.`];
}

/** Where the model's figures for this profile come from, in one short sentence. */
export function modelCreditLine(profile, model = STATE_TAX_MODEL) {
  if (profile?.basis !== "model") return null;
  const m = profile.model;
  // A state the model was not trusted for in its newest run keeps its last table (the
  // registry lists these under us.state.tax_model `carried`). Say which year is on screen.
  const newest = model?.model?.taxYear;
  const kept = Number.isFinite(newest) && m.taxYear < newest
    ? ` The model was not used for this state for ${newest}, so the ${m.taxYear} table is still in use.`
    : "";
  return `Computed with ${m.name} ${m.version} for tax year ${m.taxYear}. An estimate, not the state's own worksheet.${kept}`;
}
