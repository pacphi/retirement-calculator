// Fetch job: Treasury Reporting Rates of Exchange (Fiscal Data API, no key).
//
// Built and tested against a real response recorded on 2026-12-25
// (../fixtures/treasury-fx.response.json). Which currencies to read, and which parameter each
// one feeds, is set in data/sources/treasury.fiscal-data-fx.yaml under job_config, not here.
//
// A job only reads and proposes. It never writes a file.

import { excerpt, readJson } from "./shared.mjs";

export const source = "treasury.fiscal-data-fx";

const FIELDS = "record_date,country,currency,country_currency_desc,exchange_rate,effective_date";

/** The address to call. Exported so the test can show exactly what would be requested. */
export function requestUrl(src, today) {
  const cfg = src.job_config ?? {};
  const since = new Date(`${today}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - (cfg.lookback_days ?? 400));
  const names = (cfg.series ?? []).map((s) => s.match).join(",");
  const filter = `country_currency_desc:in:(${names}),record_date:gte:${since.toISOString().slice(0, 10)}`;
  return `${src.endpoint}?fields=${FIELDS}&filter=${encodeURI(filter)}&sort=-record_date&page[size]=200`;
}

/** Turn one API response into proposals. Throws when the response is not the expected shape. */
export function parse(body, src, { url, retrieved }) {
  // The documentation says an error is {"error": "<name>", "message": "<what to fix>"}.
  if (body && typeof body.error === "string") {
    throw new Error(`the API answered with an error: ${excerpt(body.error)}${body.message ? ` (${excerpt(body.message)})` : ""}`);
  }
  if (!body || !Array.isArray(body.data)) throw new Error(`response has no data array (it starts: ${excerpt(JSON.stringify(body), 120)})`);
  // One page only. The request asks for the newest 200 rows; if the service says there are
  // more pages, rows are missing from this answer and the job must not pretend otherwise.
  const pages = body.meta?.["total-pages"];
  if (!Number.isInteger(pages)) throw new Error("response has no meta.total-pages; the shape of the answer has changed");
  if (pages > 1) throw new Error(`response has ${pages} pages; this job reads one page only (shorten lookback_days in job_config)`);
  const wanted = new Map((src.job_config?.series ?? []).map((s) => [s.match, s.param]));
  const proposals = [];
  for (const row of body.data) {
    const paramId = wanted.get(row.country_currency_desc);
    if (!paramId) continue;
    const value = Number(row.exchange_rate);
    const effective = row.effective_date ?? row.record_date;
    // A row we cannot read is an error, never a guess. The service writes a missing figure as
    // the text "null" and every figure as text; Number("null") is not a number, so it stops here.
    if (typeof row.exchange_rate !== "string" || row.exchange_rate.trim() === "" || !Number.isFinite(value) || value <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(effective ?? "")) {
      throw new Error(`unreadable row for ${row.country_currency_desc}: ${JSON.stringify(row)}`);
    }
    proposals.push({ paramId, effective, value, evidence: { url, retrieved, excerpt: JSON.stringify(row) } });
  }
  const found = new Set(proposals.map((p) => p.paramId));
  const missing = [...wanted.entries()].filter(([, id]) => !found.has(id)).map(([name]) => name);
  if (missing.length) throw new Error(`no rows returned for: ${missing.join(", ")} (check the spelling in job_config.series)`);
  return proposals;
}

export async function fetchLatest({ fetch, source: src, today }) {
  const url = requestUrl(src, today);
  const res = await fetch(url, { headers: { accept: "application/json" } });
  return parse(await readJson(res, src.endpoint), src, { url, retrieved: today });
}
