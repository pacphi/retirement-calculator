// Fetch job: HUD Fair Market Rents by metropolitan area (needs a token).
//
// Built and tested against real replies recorded on 2026-12-26 by the Data recordings workflow
// (../fixtures/hud-fmr.response.*.json). Which areas, which home sizes, and which parameter
// each one feeds is set in data/sources/hud.fair-market-rents.yaml under job_config, not here.
//
// One request per state: HUD's reply lists every metropolitan area in the state for the newest
// fiscal year. The job keeps only the areas listed in job_config.
//
// A job only reads and proposes. It never writes a file. The token goes in a request header
// and nowhere else.

import { excerpt, readJson } from "./shared.mjs";

export const source = "hud.fair-market-rents";

/** The address to call for one state. Exported so the test can show exactly what is requested. */
export const requestUrl = (src, state) => `${src.endpoint}/statedata/${state}`;

/** The states to ask for, in the order job_config first names them. */
export const statesOf = (src) => [...new Set((src.job_config?.areas ?? []).map((a) => a.state))];

/**
 * The day a fiscal year's rents take effect. HUD's reply gives the fiscal year only ("2027");
 * job_config.fiscal_year_starts holds the month and day HUD's page gives (October 1 of the
 * year before).
 */
export function effectiveDate(src, fiscalYear) {
  const starts = src.job_config?.fiscal_year_starts;
  if (!/^\d{2}-\d{2}$/.test(starts ?? "")) throw new Error("job_config.fiscal_year_starts must be MM-DD");
  return `${Number(fiscalYear) - 1}-${starts}`;
}

/** The parameter one area's rent of one size feeds: the size's prefix, then the area's short name. */
export const paramIdFor = (size, area) => `${size.param_prefix}.${area.slug}`;

/** Turn one state's reply into proposals. Throws when the reply is not the expected shape. */
export function parse(body, src, state, { url, retrieved }) {
  const data = body?.data;
  if (!data || !Array.isArray(data.metroareas)) throw new Error(`response has no data.metroareas list (it starts: ${excerpt(JSON.stringify(body), 120)})`);
  if (!/^\d{4}$/.test(String(data.year ?? ""))) throw new Error(`response does not say which fiscal year it is for (year: ${excerpt(JSON.stringify(data.year), 20)})`);
  const sizes = src.job_config?.sizes ?? [];
  if (!sizes.length) throw new Error("job_config.sizes lists no home size to read");
  const effective = effectiveDate(src, data.year);
  const proposals = [];
  for (const area of (src.job_config?.areas ?? []).filter((a) => a.state === state)) {
    const row = data.metroareas.find((m) => m.code === area.code);
    if (!row) throw new Error(`no area ${area.code} (${area.name}) in the reply for ${state}; HUD may have redrawn its areas, check job_config`);
    if (row.metro_name !== area.name) throw new Error(`area ${area.code} is named "${excerpt(row.metro_name, 100)}", not "${area.name}" as job_config expects`);
    if (row.statecode !== state) throw new Error(`area ${area.code} came back under state ${excerpt(row.statecode, 10)}, not ${state}`);
    for (const size of sizes) {
      const value = row[size.field];
      // HUD sends whole dollars as numbers. Anything else is an error, never a guess.
      if (!Number.isInteger(value) || value <= 0) throw new Error(`unreadable ${size.field} rent for ${area.name}: ${excerpt(JSON.stringify(row))}`);
      proposals.push({
        paramId: paramIdFor(size, area), effective, value,
        evidence: { url, retrieved, excerpt: JSON.stringify({ year: data.year, code: row.code, metro_name: row.metro_name, [size.field]: value, "FMR Percentile": row["FMR Percentile"], smallarea_status: row.smallarea_status }) },
      });
    }
  }
  return proposals;
}

export async function fetchLatest({ fetch, env, source: src, today }) {
  const token = env?.[src.auth.env];
  if (!token) throw new Error(`no token (${src.auth.env})`);
  const out = [];
  for (const state of statesOf(src)) {
    const url = requestUrl(src, state);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    out.push(...parse(await readJson(res, url), src, state, { url, retrieved: today }));
  }
  return out;
}
