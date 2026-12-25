// Fetch job: Treasury Reporting Rates of Exchange (Fiscal Data API, no key).
//
// Built and tested against a real response recorded on 2026-12-25
// (../fixtures/treasury-fx.response.json). Which currencies to read, and which parameter each
// one feeds, is set in data/sources/treasury.fiscal-data-fx.yaml under job_config, not here.
//
// A job only reads and proposes. It never writes a file.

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
  if (!body || !Array.isArray(body.data)) throw new Error("response has no data array");
  const wanted = new Map((src.job_config?.series ?? []).map((s) => [s.match, s.param]));
  const proposals = [];
  for (const row of body.data) {
    const paramId = wanted.get(row.country_currency_desc);
    if (!paramId) continue;
    const value = Number(row.exchange_rate);
    const effective = row.effective_date ?? row.record_date;
    // A row we cannot read is an error, never a guess.
    if (!Number.isFinite(value) || !/^\d{4}-\d{2}-\d{2}$/.test(effective ?? "")) {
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
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${src.endpoint}`);
  return parse(await res.json(), src, { url, retrieved: today });
}
