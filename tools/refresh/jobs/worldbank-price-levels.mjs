// Fetch job: World Bank price level index for household spending (Indicators API v2, no key).
//
// Built and tested against a real response recorded on 2026-12-25
// (../fixtures/worldbank-price-levels.response.json). The indicator, the first year to ask
// for, and the parameter each country feeds are set in
// data/sources/worldbank.price-level-index.yaml under job_config, not here.
//
// The response is a two-element array: paging information, then one row per country and year.
// A year with no figure comes back with "value": null and is skipped.
//
// A job only reads and proposes. It never writes a file.

import { excerpt, readJson } from "./shared.mjs";

export const source = "worldbank.price-level-index";

export function requestUrl(src, today) {
  const cfg = src.job_config ?? {};
  const countries = (cfg.countries ?? []).map((c) => c.iso3).join(";");
  const thisYear = Number(String(today).slice(0, 4));
  // Ask for enough rows that the answer fits on one page; parse() refuses a paged answer.
  const perPage = Math.max(50, (cfg.countries ?? []).length * (thisYear - cfg.since_year + 1));
  return `${src.endpoint}/country/${countries}/indicator/${cfg.indicator}?format=json&date=${cfg.since_year}:${thisYear}&per_page=${perPage}`;
}

export function parse(body, src, { url, retrieved }) {
  const cfg = src.job_config ?? {};
  if (!Array.isArray(body) || body.length !== 2 || !body[0] || typeof body[0] !== "object") {
    // Anything else (an error message, a page of text) is shown as received, not interpreted.
    throw new Error(`response is not the [paging, rows] pair the Indicators API returns (it starts: ${excerpt(JSON.stringify(body), 160)})`);
  }
  const [paging, rows] = body;
  if (!Array.isArray(rows)) throw new Error(`the API returned no rows (it reports a total of ${paging.total ?? "unknown"}); check the country codes, the indicator and the years in job_config`);
  if (paging.pages !== 1) throw new Error(`response has ${paging.pages} pages; this job reads one page only (raise per_page)`);
  const wanted = new Map((cfg.countries ?? []).map((c) => [c.iso3, c.param]));
  const seen = new Set();
  const proposals = [];
  for (const row of rows) {
    if (row?.indicator?.id !== cfg.indicator) throw new Error(`expected indicator ${cfg.indicator}, response has ${row?.indicator?.id ?? "none"}`);
    const param = wanted.get(row.countryiso3code);
    if (!param) continue; // a country nobody asked for
    if (row.value === null) continue; // no figure for that year
    if (typeof row.value !== "number" || !/^\d{4}$/.test(row.date ?? "")) {
      throw new Error(`unreadable row for ${row.countryiso3code}: ${JSON.stringify({ date: row.date, value: row.value })}`);
    }
    seen.add(row.countryiso3code);
    proposals.push({
      paramId: param,
      effective: `${row.date}-01-01`,
      value: row.value,
      evidence: { url, retrieved, excerpt: `${row.country?.value ?? row.countryiso3code} ${row.date}: ${row.value} (${cfg.indicator}; series last updated ${paging.lastupdated})` },
    });
  }
  const missing = [...wanted.keys()].filter((iso3) => !seen.has(iso3));
  if (missing.length) throw new Error(`no values returned for: ${missing.join(", ")}`);
  return proposals;
}

export async function fetchLatest({ fetch, source: src, today }) {
  const url = requestUrl(src, today);
  const res = await fetch(url, { headers: { accept: "application/json" } });
  return parse(await readJson(res, src.endpoint), src, { url, retrieved: today });
}
