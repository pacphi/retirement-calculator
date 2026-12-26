// Fetch job: BEA regional price parities by state and by metropolitan area (needs a key).
//
// Built and tested against real replies recorded on 2026-12-26 by the Data recordings workflow
// (../fixtures/bea-rpp.response.*.json). Which tables, which line, which areas, and which
// parameter each area feeds is set in data/sources/bea.regional-price-parities.yaml under
// job_config, not here.
//
// One request per table: every state, or every metropolitan area, for the last five years.
// The job keeps only the areas listed in job_config.
//
// A job only reads and proposes. It never writes a file. BEA takes the key in the address, so
// the address kept as evidence is written with REDACTED in its place.

import { excerpt, readJson } from "./shared.mjs";

export const source = "bea.regional-price-parities";

/** The address to call for one table. Exported so the test can show exactly what is requested. */
export function requestUrl(src, table, key) {
  const cfg = src.job_config ?? {};
  return `${src.endpoint}?UserID=${key}&method=GetData&datasetname=${cfg.dataset}&TableName=${table.name}&LineCode=${table.line_code}&GeoFips=${table.geo_fips}&Year=${cfg.year}&ResultFormat=json`;
}

/** Turn one table's reply into proposals. Throws when the reply is not the expected shape. */
export function parse(body, table, { url, retrieved }) {
  const results = body?.BEAAPI?.Results;
  // BEA's guide: an error comes back as Results.Error with a code and a description, HTTP 200.
  if (results?.Error) throw new Error(`BEA answered with an error (code ${excerpt(results.Error.APIErrorCode, 10)}): ${excerpt(results.Error.APIErrorDescription) || "no text given"}`);
  if (!results || !Array.isArray(results.Data)) throw new Error(`response has no Results.Data list (it starts: ${excerpt(JSON.stringify(body), 120)})`);
  // The reply says what it is. If the table or the line is not the one job_config names, stop.
  if (results.PublicTable !== table.public_table) throw new Error(`asked for "${table.public_table}", response says "${excerpt(results.PublicTable, 80)}"`);
  if (results.Statistic !== table.statistic) throw new Error(`line ${table.line_code} of ${table.name} is "${excerpt(results.Statistic, 80)}", not "${table.statistic}" as job_config expects`);
  if (results.UnitOfMeasure !== "Index") throw new Error(`expected an index, response says the unit is "${excerpt(results.UnitOfMeasure, 40)}"`);
  const code = `${table.name}-${table.line_code}`;
  const proposals = [];
  for (const area of table.areas ?? []) {
    const rows = results.Data.filter((r) => r.GeoFips === area.geo_fips);
    if (!rows.length) throw new Error(`no rows for ${area.name} (${area.geo_fips}) in ${table.name}; check job_config`);
    for (const row of rows) {
      const value = Number(row.DataValue);
      if (row.GeoName !== area.name) throw new Error(`area ${area.geo_fips} is named "${excerpt(row.GeoName, 100)}", not "${area.name}" as job_config expects`);
      if (row.Code !== code || row.CL_UNIT !== "Index" || row.UNIT_MULT !== "0" || !/^\d{4}$/.test(row.TimePeriod ?? "") || typeof row.DataValue !== "string" || !/^\d+(\.\d+)?$/.test(row.DataValue) || value <= 0) {
        throw new Error(`unreadable row for ${area.name}: ${excerpt(JSON.stringify(row))}`);
      }
      proposals.push({ paramId: area.param, effective: `${row.TimePeriod}-01-01`, value, evidence: { url, retrieved, excerpt: JSON.stringify(row) } });
    }
  }
  return proposals;
}

export async function fetchLatest({ fetch, env, source: src, today }) {
  const key = env?.[src.auth.env];
  if (!key) throw new Error(`no key (${src.auth.env})`);
  const out = [];
  for (const table of src.job_config?.tables ?? []) {
    const res = await fetch(requestUrl(src, table, key), { headers: { accept: "application/json" } });
    out.push(...parse(await readJson(res, src.endpoint), table, { url: requestUrl(src, table, "REDACTED"), retrieved: today }));
  }
  return out;
}
