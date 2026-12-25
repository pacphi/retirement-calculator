#!/usr/bin/env node
// The list of addresses the weekly link check should open.
//
//   node tools/refresh/links.mjs                 print one address per line
//   node tools/refresh/links.mjs --map           print a Markdown table: address, where it is used
//   node tools/refresh/links.mjs --out a.txt --map-out b.md    write both files
//
// Why a list instead of pointing the link checker at the data files: a source file also holds
// addresses that are not pages. An API `endpoint` answers with an error when called without its
// parameters, a `probes` address holds the placeholder {KEY}, and a `cross_check` address is
// read by a job. Opening those reports "broken links" that are not broken. The jobs exercise
// the APIs; this list holds only the pages and files a person would open:
//   from each source:    url, docs, watch_url, signup.url
//   from each parameter: source.url (the exact page a value was read on)

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadParams, loadSources } from "../registry/lib.mjs";

/** @returns {Map<string, string[]>} address -> where it is used ("source irs.rmd (url)", ...) */
export function sourceLinks(dataDir) {
  const { sources } = loadSources(dataDir);
  const { params } = loadParams(dataDir);
  const links = new Map();
  const add = (url, where) => {
    if (typeof url !== "string" || !/^https?:\/\//.test(url) || /[{}]/.test(url)) return;
    if (!links.has(url)) links.set(url, []);
    links.get(url).push(where);
  };
  for (const [id, s] of Object.entries(sources)) {
    add(s.url, `source ${id} (url)`);
    add(s.docs, `source ${id} (docs)`);
    add(s.watch_url, `source ${id} (watch_url)`);
    add(s.signup?.url, `source ${id} (signup)`);
  }
  for (const [id, p] of Object.entries(params)) add(p.source?.url, `parameter ${id}`);
  return new Map([...links.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
}

export function linksMap(links) {
  const out = ["## Where each address is used", "", "| Address | Used by |", "| --- | --- |"];
  for (const [url, where] of links) {
    const shown = where.length > 4 ? `${where.slice(0, 4).join("; ")}; and ${where.length - 4} more` : where.join("; ");
    out.push(`| <${url}> | ${shown} |`);
  }
  return `${out.join("\n")}\n`;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const links = sourceLinks(join(root, "data"));
  const list = `${[...links.keys()].join("\n")}\n`;
  if (arg("--out")) writeFileSync(arg("--out"), list);
  if (arg("--map-out")) writeFileSync(arg("--map-out"), linksMap(links));
  if (!arg("--out") && !arg("--map-out")) process.stdout.write(args.includes("--map") ? linksMap(links) : list);
}
