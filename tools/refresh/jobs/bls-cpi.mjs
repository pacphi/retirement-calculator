// Fetch job: BLS Public Data API, consumer price index series (needs a key).
//
// Built and tested against real replies recorded on 2026-12-26 by the Data recordings workflow
// (../fixtures/bls-cpi.response.*.json). Which series to read, what each must be called, and
// which parameter each one feeds is set in data/sources/bls.public-data-api.yaml under
// job_config, not here.
//
// What it reads: the yearly average of each index (the rows BLS marks period "M13", "Annual").
// One request per series, in exactly the form that was recorded.
//
// A job only reads and proposes. It never writes a file. The key goes in the request body and
// nowhere else: not in an address, not in the evidence, not in an error message.

import { excerpt, readJson } from "./shared.mjs";

export const source = "bls.public-data-api";

/** The years asked for. BLS allows 20 years in one request with a key. */
export function yearRange(src, today) {
  const end = Number(today.slice(0, 4));
  return { start: end - (src.job_config?.years_back ?? 19), end };
}

/** The request body for one series. Exported so the test can show exactly what is sent. */
export function requestBody(src, seriesId, today, key) {
  const { start, end } = yearRange(src, today);
  return JSON.stringify({ seriesid: [seriesId], startyear: String(start), endyear: String(end), catalog: true, calculations: true, annualaverage: true, registrationkey: key });
}

/** Turn one reply into proposals for one series. Throws when the reply is not the expected shape. */
export function parse(body, series, { url, retrieved }) {
  if (!body || typeof body.status !== "string") throw new Error(`response has no status (it starts: ${excerpt(JSON.stringify(body), 120)})`);
  if (body.status !== "REQUEST_SUCCEEDED") {
    const said = Array.isArray(body.message) ? body.message.join(" ") : "";
    throw new Error(`BLS answered ${excerpt(body.status, 60)}${said ? `: ${excerpt(said)}` : ""}`);
  }
  const list = body.Results?.series;
  if (!Array.isArray(list) || list.length !== 1) throw new Error(`asked for one series, response holds ${Array.isArray(list) ? list.length : "no list of series"}`);
  const got = list[0];
  if (got.seriesID !== series.id) throw new Error(`asked for series ${series.id}, response is for ${excerpt(got.seriesID, 40)}`);
  // The catalog names the series. If BLS ever gives this id another meaning, stop.
  const title = got.catalog?.series_title;
  if (title !== series.title) throw new Error(`series ${series.id} is titled "${excerpt(title, 120)}", not "${series.title}" as job_config expects`);
  if (!Array.isArray(got.data)) throw new Error(`series ${series.id} has no data list`);
  const proposals = [];
  for (const row of got.data) {
    if (row.period !== "M13") continue; // monthly rows; the job reads the yearly average only
    const value = Number(row.value);
    if (row.periodName !== "Annual" || !/^\d{4}$/.test(row.year ?? "") || typeof row.value !== "string" || row.value.trim() === "" || !Number.isFinite(value) || value <= 0) {
      throw new Error(`unreadable yearly row for ${series.id}: ${excerpt(JSON.stringify(row))}`);
    }
    proposals.push({
      paramId: series.param, effective: `${row.year}-01-01`, value,
      evidence: { url, retrieved, excerpt: JSON.stringify({ seriesID: got.seriesID, year: row.year, period: row.period, periodName: row.periodName, value: row.value }) },
    });
  }
  if (!proposals.length) throw new Error(`no yearly average (period M13) in the reply for ${series.id}; was annualaverage sent?`);
  return proposals;
}

export async function fetchLatest({ fetch, env, source: src, today }) {
  const key = env?.[src.auth.env];
  if (!key) throw new Error(`no key (${src.auth.env})`);
  const out = [];
  for (const series of src.job_config?.series ?? []) {
    const res = await fetch(src.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: requestBody(src, series.id, today, key) });
    out.push(...parse(await readJson(res, src.endpoint), series, { url: src.endpoint, retrieved: today }));
  }
  return out;
}
