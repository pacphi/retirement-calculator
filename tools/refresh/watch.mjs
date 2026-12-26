#!/usr/bin/env node
// Page watch: notice when a source page changes, so a person re-reads it.
//
//   node tools/refresh/watch.mjs                 check every web-page and file source
//   node tools/refresh/watch.mjs --source <id>   check one
//   node tools/refresh/watch.mjs --report w.md   also save the report
//
// It fetches each source address, strips the markup, and compares a hash of the remaining text
// with the one stored under data/.watch/. It NEVER changes a value in the registry. A changed
// page is only a prompt to look: many pages change for reasons that have nothing to do with
// the numbers (a new banner, a date stamp).
//
// What each answer means (the choices behind them are in data/refresh-settings.yaml, watch):
//   first-seen      no earlier record; the page was stored. Never reported as changed.
//   unchanged       same text as last time.
//   changed         different text. A person re-reads the source.
//   could-not-read  the site refused a program (HTTP 401, 403, 429) or showed a "prove you are
//                   human" page. Says nothing about the page itself. Nothing is stored.
//   not-found       HTTP 404 or 410: the page moved or was removed. A person finds the new address.
//   unreachable     no answer, a timeout or a server error. Usually temporary. Nothing is stored.
//   manual          the source file says `watch: manual`: a person reads it; the watch does not call it.
//
// A source may also set `watch_url`: the address to watch when `url` is a dated page that will
// never change (a news release), for example the publisher's page that lists each year's release.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSources } from "../registry/lib.mjs";
import { pageText } from "./lib.mjs";
import { politeFetch } from "./net.mjs";
import { DEFAULT_NETWORK, DEFAULT_WATCH, loadSettings, SETTINGS_FILE } from "./settings.mjs";

export const hashOf = (body) => createHash("sha256").update(pageText(body)).digest("hex");
const hashBytes = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** True when a page's text opens with the wording of a "prove you are human" page. */
export function looksBlocked(text, { blockedMarkers, blockedMarkerWindowChars }) {
  const top = pageText(text).slice(0, blockedMarkerWindowChars).toLowerCase();
  return blockedMarkers.find((m) => top.includes(m.toLowerCase())) ?? null;
}

const TEXTUAL = /^(text\/|application\/(json|xml|xhtml\+xml|atom\+xml|rss\+xml))/i;

/**
 * The address a page was finally answered from, when the site sent the reader on to another
 * one. Null when it answered where it was asked, or when only the things that do not make an
 * address stale differ: http against https, "www.", a trailing slash, letter case of the host.
 * A source whose address forwards still works today, but forwards are how a page moves before
 * the old address is switched off, so the report lists them for a person to update.
 */
export function movedTo(asked, answered) {
  if (!answered || typeof answered !== "string") return null;
  const norm = (u) => {
    try {
      const x = new URL(u);
      return `${x.hostname.toLowerCase().replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`;
    } catch {
      return u;
    }
  };
  return norm(asked) === norm(answered) ? null : answered;
}

/**
 * Read one address and return what the watch should conclude from it.
 * @returns {Promise<{ outcome: "read", hash: string } | { outcome: "could-not-read"|"not-found"|"unreachable", detail: string }>}
 */
export async function readPage(url, fetchImpl, conf) {
  let res;
  try {
    res = await fetchImpl(url, { redirect: "follow", headers: { accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8" } });
  } catch (e) {
    return { outcome: "unreachable", detail: e.message };
  }
  if (!res.ok) {
    if (conf.blockedStatuses.includes(res.status)) return { outcome: "could-not-read", detail: `the site refused a program (HTTP ${res.status})` };
    if (res.status === 404 || res.status === 410) return { outcome: "not-found", detail: `HTTP ${res.status}` };
    return { outcome: "unreachable", detail: `HTTP ${res.status}` };
  }
  try {
    const type = res.headers?.get?.("content-type") ?? "";
    // A PDF or a spreadsheet is compared byte for byte; a page is compared by its text.
    if (type && !TEXTUAL.test(type) && typeof res.arrayBuffer === "function") {
      return { outcome: "read", hash: hashBytes(Buffer.from(await res.arrayBuffer())), movedTo: movedTo(url, res.url) };
    }
    const text = await res.text();
    const marker = looksBlocked(text, conf);
    if (marker) return { outcome: "could-not-read", detail: `the site showed a check page ("${marker}") instead of the source` };
    if (!pageText(text)) return { outcome: "could-not-read", detail: "the page came back with no text (it may need a browser to show its content)" };
    return { outcome: "read", hash: hashOf(text), movedTo: movedTo(url, res.url) };
  } catch (e) {
    return { outcome: "unreachable", detail: `the answer could not be read: ${e.message}` };
  }
}

/**
 * @returns {Promise<{ rows: Array<{ id, url, state: "first-seen"|"unchanged"|"changed"|"could-not-read"|"not-found"|"unreachable"|"manual", detail? }>, report: string }>}
 */
export async function watch({ root, today, only = null, fetchImpl, write = true, settings = null }) {
  const conf = settings ?? (existsSync(join(root, SETTINGS_FILE)) ? loadSettings(root).watch : DEFAULT_WATCH);
  const { sources } = loadSources(join(root, "data"));
  const dir = join(root, "data", ".watch");
  const ids = Object.keys(sources).filter((id) => ["web-page", "file"].includes(sources[id].kind)).filter((id) => !only || id === only).sort();
  const rows = [];
  for (const id of ids) {
    const src = sources[id];
    const url = src.watch_url ?? src.url;
    if (src.watch === "manual") {
      rows.push({ id, url, state: "manual", detail: `${src.watch_reason ?? "no reason given"} Last read by a person: ${src.checked ?? "never, on a recorded date"}.` });
      continue;
    }
    const file = join(dir, `${id}.json`);
    const prev = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
    const got = await readPage(url, fetchImpl, conf);
    if (got.outcome !== "read") {
      // Not "changed": keep the old record untouched and say what happened.
      rows.push({ id, url, state: got.outcome, detail: got.detail });
      continue;
    }
    // A record made for another address (the source's url or watch_url was edited) starts over.
    const comparable = prev && (prev.url ?? url) === url;
    const state = !comparable ? "first-seen" : prev.hash === got.hash ? "unchanged" : "changed";
    const streak = state === "changed" ? (prev.streak ?? 0) + 1 : 0;
    const noisy = streak >= conf.noisyAfterChanges;
    rows.push({
      id, url, state, noisy, movedTo: got.movedTo ?? null,
      detail: state === "changed" ? `last seen unchanged on ${prev.checked}${noisy ? `; changed at each of the last ${streak} checks` : ""}` : undefined,
    });
    if (write) {
      mkdirSync(dir, { recursive: true });
      const record = { id, url, hash: got.hash, checked: today, changed: state === "changed" ? today : comparable ? prev.changed ?? null : null, streak };
      writeFileSync(file, `${JSON.stringify(record, null, 1)}\n`);
    }
  }
  return { rows, report: watchReport(rows, today) };
}

/** The report, as Markdown. Pure: the same rows always give the same text. */
export function watchReport(rows, today) {
  const list = (state) => rows.filter((r) => r.state === state);
  const n = (state) => list(state).length;
  const out = [
    `# Source page watch ${today}`,
    "",
    `${rows.length} sources: ${n("changed")} changed, ${n("unchanged")} unchanged, ${n("first-seen")} stored for the first time, ${n("could-not-read")} could not be read by a program, ${n("not-found")} not found, ${n("unreachable")} unreachable, ${n("manual")} read by a person only.`,
    "",
  ];
  if (n("first-seen") && n("first-seen") === rows.length - n("manual") - n("could-not-read") - n("not-found") - n("unreachable")) {
    out.push("This is a first run for every page that could be read: there was nothing to compare with, so nothing is reported as changed. The next run compares against today.", "");
  }
  if (n("changed")) {
    out.push("## Changed: re-read these and compare with the registry", "");
    for (const r of list("changed")) out.push(`- \`${r.id}\` <${r.url}> (${r.detail}). Use the prompt in \`data/sources/${r.id}.yaml\`.`);
    out.push("");
    if (list("changed").some((r) => r.noisy)) {
      out.push("A page that changes at every check is probably changing for reasons other than its numbers (a date stamp, a rotating banner). If a re-read finds nothing new, set `watch: manual` with a `watch_reason` in its source file so it stops raising the alarm, and rely on its `review_by` date.", "");
    }
  }
  const moved = rows.filter((r) => r.movedTo);
  if (moved.length) {
    out.push("## Answered from another address: update the address on file", "");
    out.push("These pages were read, but the site sent the reader on to a different address first. A forward is how a page moves before the old address is switched off. Open the new address, check it is the same source, and put it in the source record.", "");
    for (const r of moved) out.push(`- \`${r.id}\` <${r.url}> now answers from <${r.movedTo}>. Update \`data/sources/${r.id}.yaml\`.`);
    out.push("");
  }
  if (n("not-found")) {
    out.push("## Not found: the page moved or was removed", "");
    for (const r of list("not-found")) out.push(`- \`${r.id}\` <${r.url}>: ${r.detail}. Find where the publisher moved it, update the address in \`data/sources/${r.id}.yaml\`, and re-read the source.`);
    out.push("");
  }
  if (n("could-not-read")) {
    out.push("## Could not be read by a program", "");
    out.push("This says nothing about the page. The site refuses automated readers or shows a check first. Do not try to get around it: open the page in a browser. If it always refuses, set `watch: manual` with a `watch_reason` in the source file.", "");
    for (const r of list("could-not-read")) out.push(`- \`${r.id}\` <${r.url}>: ${r.detail}.`);
    out.push("");
  }
  if (n("unreachable")) {
    out.push("## Unreachable this time", "");
    out.push("No answer, a timeout or a server error. Usually temporary; it matters if the same page is listed again next week.", "");
    for (const r of list("unreachable")) out.push(`- \`${r.id}\` <${r.url}>: ${r.detail}.`);
    out.push("");
  }
  if (n("manual")) {
    out.push("## Read by a person only (not called by the watch)", "");
    for (const r of list("manual")) out.push(`- \`${r.id}\` <${r.url}>: ${r.detail}`);
    out.push("");
  }
  out.push("A changed page changes no value. Nothing is entered until a person has read the source.", "");
  return out.join("\n");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const network = existsSync(join(root, SETTINGS_FILE)) ? loadSettings(root).network : DEFAULT_NETWORK;
  const result = await watch({ root, today: arg("--today") ?? new Date().toISOString().slice(0, 10), only: arg("--source"), fetchImpl: politeFetch(globalThis.fetch, network) });
  console.log(result.report);
  if (arg("--report")) writeFileSync(arg("--report"), result.report);
}
