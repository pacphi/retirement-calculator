import { hasParam, param } from "../../data/registry.js";
import { placeProfileId } from "./planParams.js";

const pct = (x) => `${Math.round(x * 100)}%`;
const usd = (x) => `$${Math.round(x).toLocaleString("en-US")}`;
const fact = (id) => (hasParam(id) ? param(id) : null);

const placeOf = (name) => {
  const id = placeProfileId(name);
  return id ? param(id) : null;
};

/**
 * Planner's notes written from the user's own answers. Each note appears only when its
 * condition is true for this plan, so nobody reads advice about a home they do not own.
 * Figures come from the plan or the registry; none are typed in here.
 *
 * @param {object} s plan state (see src/defaultPlan.js)
 * @param {{ payableShare?: number, shortfallYear?: number }} [ctx] Social Security scenario in use
 * @returns {Array<{ id: string, title: string, body: string }>}
 */
export function buildPlannerNotes(s = {}, ctx = {}) {
  const notes = [];
  const retire = placeOf(s.retireLoc);
  const homes = (s.properties || []).filter((p) => p?.on);
  const usHomes = homes.filter((p) => placeOf(p.place)?.region === "US");
  const foreignHomes = homes.filter((p) => { const pl = placeOf(p.place); return pl && pl.region !== "US"; });
  const names = (list) => list.map((p) => p.label || p.place).join(" and ");

  if (usHomes.length > 0) {
    const r = fact("model.inheritance.us");
    notes.push({
      id: "us-home",
      title: `${names(usHomes)}: compare selling, renting and living in it.`,
      body: `When someone inherits a US home, its tax cost usually resets to the value on the date of death, so a sale soon after often has little gains tax. ${r ? `This plan keeps about ${pct(r.sellNet)} of the price after selling costs, or about ${pct(r.rentYield)} of the value a year in rent after costs. Owning it costs about ${pct(r.ownRate)} of its value a year in property tax, insurance and upkeep. These three figures are our assumptions, not quotes.` : ""}`.trim(),
    });
  }

  if (foreignHomes.length > 0) {
    const r = fact("model.inheritance.foreign");
    notes.push({
      id: "foreign-home",
      title: `${names(foreignHomes)}: check the local taxes before you sell.`,
      body: `A home in another country can be taxed there when it changes hands and again when it is sold, and the US may not give credit for all of it. ${r ? `This plan keeps about ${pct(r.sellNet)} of the price after a sale and counts about ${pct(r.ownRate)} of the value a year to own it. Both are our assumptions, and the real cost can be much higher.` : ""} Ask a cross-border tax professional before acting.`.replace(/\s+/g, " ").trim(),
    });
    if (foreignHomes.some((p) => Number(p.value) > 100000)) {
      notes.push({
        id: "form-3520",
        title: "File the paperwork.",
        body: "A foreign inheritance over $100,000 must be reported to the IRS on Form 3520. Foreign bank accounts can need their own reports (FBAR and FATCA). These are reports, not taxes, but the penalties for missing them are steep.",
      });
    }
  }

  if (s.ssMode !== "full") {
    const share = Number.isFinite(ctx.payableShare) ? ctx.payableShare : null;
    notes.push({
      id: "social-security",
      title: "A Social Security cut is a risk you can size.",
      body: `If Congress does nothing, the program's trustees expect it to pay part of each check, not zero. ${share != null && ctx.shortfallYear ? `This plan pays ${pct(share)} of each check from ${ctx.shortfallYear}.` : ""} Use the funding setting in the Timing step to test other cases. Waiting to claim also raises the check a surviving spouse keeps.`.replace(/\s+/g, " ").trim(),
    });
  }

  const youngest = Math.min(Number(s.ageA) || 0, Number(s.ageB) || Number(s.ageA) || 0);
  const firstStop = Math.min(Number(s.stopA) || 99, Number(s.stopB) || 99);
  const gapBefore65 = firstStop < 65 || (youngest < 65 && firstStop <= youngest);
  if (gapBefore65 && retire) {
    const limit = fact("us.health.aca.credit_income_limit_fpl");
    const us = retire.region === "US";
    notes.push({
      id: "pre-65-health",
      title: "Health insurance before 65 is its own bill.",
      body: us
        ? `Medicare starts at 65. Until then this plan counts about ${usd(retire.hcPre)} a month per couple for health insurance in ${retire.name} (an estimate), then about ${usd(retire.hcPost)} a month after 65.${limit ? ` Help with marketplace premiums stops once income passes ${limit} times the poverty line. One dollar over that line can cost the whole credit.` : ""}`
        : `Medicare does not pay for care outside the US. This plan counts about ${usd(retire.hcPre)} a month per couple for health cover in ${retire.name} before 65 and about ${usd(retire.hcPost)} after (both estimates).`,
    });
  }

  if (retire && retire.region !== "US") {
    notes.push({
      id: "cross-border",
      title: `Living in ${retire.name}: two tax systems apply.`,
      body: `The US taxes its citizens on income from anywhere in the world. A tax treaty, where there is one, and the foreign tax credit are what keep the same dollar from being taxed twice. The extra tax this plan counts for ${retire.name} is an estimate. Talk to a cross-border tax specialist before you move.`,
    });
  }

  if (!s.ltc?.on) {
    const need = fact("us.health.ltc.share_needing_care");
    const years = fact("us.health.ltc.avg_years_of_need");
    notes.push({
      id: "long-term-care",
      title: "Long-term care is not in this plan yet.",
      body: `${need != null ? `About ${Math.round(need * 100)} in 100 people turning 65 will need serious help with daily living at some point${years != null ? `, for about ${Math.round(years)} years on average` : ""} (HHS). ` : ""}Turn on long-term care in the Strategy & assumptions step to see what a few years of care would do to your savings.`,
    });
  }

  return notes;
}
