// Fetch job: Daily Treasury Par Real Yield Curve Rates (Treasury interest rate XML feed, no key).
//
// Built and tested against a real response recorded on 2026-12-25
// (../fixtures/treasury-real-yield.response.xml). Which maturities to read, and which parameter
// each one feeds, is set in data/sources/treasury.real-yield-curve.yaml under job_config.
//
// The feed is an Atom document with one <entry> per business day. This file reads it with plain
// pattern matching on purpose: no XML library is needed for five numbers, and anything that does
// not look exactly like the recorded shape is an error, never a guess.
//
// A job only reads and proposes. It never writes a file.

import { excerpt, readBody } from "./shared.mjs";

export const source = "treasury.real-yield-curve";

const ym = (date) => date.slice(0, 7).replace("-", "");

/** The month before a YYYY-MM-DD date, as YYYYMM. */
export function previousMonth(today) {
  const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return ym(d.toISOString());
}

/** The address to call for one month (YYYYMM). Exported so the test shows exactly what is requested. */
export function requestUrl(src, yyyymm) {
  return `${src.endpoint}?data=${src.job_config.data}&field_tdr_date_value_month=${yyyymm}`;
}

/** Every day in one feed document: [{ date, fields: { TC_10YEAR: 2.87, ... }, text }]. */
export function readEntries(xml) {
  if (typeof xml !== "string" || !/<feed[\s>]/.test(xml)) throw new Error(`response is not an Atom feed (it starts: ${excerpt(xml, 120) || "nothing, the body is empty"})`);
  const entries = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const props = /<m:properties>([\s\S]*?)<\/m:properties>/.exec(m[1]);
    if (!props) throw new Error("an entry has no m:properties block");
    const fields = {};
    for (const f of props[1].matchAll(/<d:([A-Za-z0-9_]+)[^>]*>([^<]*)<\/d:\1>/g)) fields[f[1]] = f[2].trim();
    const date = /^(\d{4}-\d{2}-\d{2})T/.exec(fields.NEW_DATE ?? "")?.[1];
    if (!date) throw new Error(`an entry has no readable NEW_DATE: ${props[1].replace(/\s+/g, " ").slice(0, 200)}`);
    entries.push({ date, fields, text: props[1].replace(/\s+/g, " ").trim() });
  }
  // Every day in the document must have been read. If the feed starts writing its entries
  // another way, some would be skipped silently and "the newest day" would be the wrong day.
  const opened = (xml.match(/<entry[\s>/]/g) ?? []).length;
  if (opened !== entries.length) throw new Error(`the feed has ${opened} entries but ${entries.length} could be read; the shape of the feed has changed`);
  return entries;
}

/** Turn one feed document into proposals. An empty month returns []. */
export function parse(xml, src, { url, retrieved }) {
  const entries = readEntries(xml).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!entries.length) return [];
  const cfg = src.job_config ?? {};
  const chosen = cfg.keep === "latest" ? [entries.at(-1)] : entries;
  const proposals = [];
  for (const e of chosen) {
    for (const s of cfg.series ?? []) {
      const raw = e.fields[s.field];
      const value = Number(raw);
      // A field we cannot read is an error, never a guess.
      if (raw === undefined || raw === "" || !Number.isFinite(value)) {
        throw new Error(`no readable ${s.field} for ${e.date}: ${e.text.slice(0, 200)}`);
      }
      proposals.push({ paramId: s.param, effective: e.date, value, evidence: { url, retrieved, excerpt: e.text } });
    }
  }
  return proposals;
}

export async function fetchLatest({ fetch, source: src, today }) {
  // Early in a month the feed for that month can be empty, so fall back one month.
  for (const month of [ym(today), previousMonth(today)]) {
    const url = requestUrl(src, month);
    const res = await fetch(url, { headers: { accept: "application/xml" } });
    const proposals = parse(await readBody(res, src.endpoint), src, { url, retrieved: today });
    if (proposals.length) return proposals;
  }
  throw new Error("the feed returned no entries for this month or the month before");
}
