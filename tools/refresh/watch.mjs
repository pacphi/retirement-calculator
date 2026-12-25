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

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSources } from "../registry/lib.mjs";
import { pageText } from "./lib.mjs";

export const hashOf = (body) => createHash("sha256").update(pageText(body)).digest("hex");

/**
 * @returns {Promise<{ rows: Array<{ id, url, state: "first-seen"|"unchanged"|"changed"|"unreachable", detail? }>, report: string }>}
 */
export async function watch({ root, today, only = null, fetchImpl, write = true }) {
  const { sources } = loadSources(join(root, "data"));
  const dir = join(root, "data", ".watch");
  const ids = Object.keys(sources).filter((id) => ["web-page", "file"].includes(sources[id].kind)).filter((id) => !only || id === only).sort();
  const rows = [];
  for (const id of ids) {
    const { url } = sources[id];
    const file = join(dir, `${id}.json`);
    const prev = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
    let hash;
    try {
      const res = await fetchImpl(url, { redirect: "follow" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      hash = hashOf(await res.text());
    } catch (e) {
      // Unreachable is not "changed": keep the old record and say so.
      rows.push({ id, url, state: "unreachable", detail: e.message });
      continue;
    }
    const state = !prev ? "first-seen" : prev.hash === hash ? "unchanged" : "changed";
    rows.push({ id, url, state, detail: state === "changed" ? `last seen unchanged on ${prev.checked}` : undefined });
    if (write) {
      mkdirSync(dir, { recursive: true });
      const record = { id, url, hash, checked: today, changed: state === "changed" ? today : prev?.changed ?? null };
      writeFileSync(file, `${JSON.stringify(record, null, 1)}\n`);
    }
  }
  const list = (state) => rows.filter((r) => r.state === state);
  const out = [`# Source page watch ${today}`, "", `${rows.length} pages checked: ${list("changed").length} changed, ${list("unreachable").length} unreachable, ${list("first-seen").length} seen for the first time.`, ""];
  if (list("changed").length) {
    out.push("## Changed: re-read these and compare with the registry", "");
    for (const r of list("changed")) out.push(`- \`${r.id}\` <${r.url}> (${r.detail}). Use the prompt in \`data/sources/${r.id}.yaml\`.`);
    out.push("");
  }
  if (list("unreachable").length) {
    out.push("## Could not be reached", "");
    for (const r of list("unreachable")) out.push(`- \`${r.id}\` <${r.url}>: ${r.detail}. Some sites refuse automated readers; open it in a browser before deciding the link is dead.`);
    out.push("");
  }
  out.push("A changed page changes no value. Nothing is entered until a person has read the source.", "");
  return { rows, report: out.join("\n") };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const result = await watch({ root, today: arg("--today") ?? new Date().toISOString().slice(0, 10), only: arg("--source"), fetchImpl: globalThis.fetch });
  console.log(result.report);
  if (arg("--report")) writeFileSync(arg("--report"), result.report);
}
