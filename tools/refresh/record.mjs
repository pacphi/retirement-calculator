// Save what each service really sent, exactly as the fetch job asked for it and received it.
//
//   pnpm data:record                       every source with a job whose key is available
//   pnpm data:record --source <id>         one source
//   pnpm data:record --report <file>       also write the report (markdown) to a file
//
// This runs the job's own fetchLatest() with a fetch that keeps a copy of every reply, so the
// recording is the very request the job makes today, not a hand-built one. It changes NO data:
// nothing under data/ is written. Each reply is saved unedited under
// tools/refresh/fixtures/live/ with one <source id>.meta.json beside it: the addresses asked,
// the status, a checksum of each body, how many figures the job read from them, and how those
// figures compare with the values on file at that moment.
//
// A key, where a source needs one, is used for the call and replaced with REDACTED in every
// address and body before anything is saved or printed.
//
// The Data recordings workflow (.github/workflows/data-record.yml) runs this and opens a pull
// request with the files. The build machine cannot reach the services, so this is the only way
// a raw reply gets on file. See docs/data-operations.md.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildRegistry, loadSources } from "../registry/lib.mjs";
import { envFor, recordingExt, redact, tableCell } from "./lib.mjs";
import { politeFetch } from "./net.mjs";
import { DEFAULT_NETWORK, loadSettings, SETTINGS_FILE } from "./settings.mjs";

export const LIVE_DIR = join("tools", "refresh", "fixtures", "live");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * How the figures a job read compare with what is on file. A report for a person, not a test:
 * a difference is expected whenever a publisher revised a value or released a new one.
 * @param {Array<{ paramId: string, effective: string, value: unknown }>} proposals
 * @param {Record<string, { values: Array<[string, unknown]> }>} params the built registry's params
 */
export function compareWithFile(proposals, params) {
  const out = { equal: 0, different: [], not_on_file: [], unknown_parameter: [] };
  for (const p of proposals) {
    const rec = params[p.paramId];
    if (!rec) {
      out.unknown_parameter.push(p.paramId);
      continue;
    }
    const hit = rec.values.find(([date]) => date === p.effective);
    if (!hit) out.not_on_file.push({ paramId: p.paramId, effective: p.effective, recorded: p.value });
    else if (same(hit[1], p.value)) out.equal += 1;
    else out.different.push({ paramId: p.paramId, effective: p.effective, recorded: p.value, on_file: hit[1] });
  }
  return out;
}

/**
 * Run one source's job against the live service and save every reply it received.
 * @returns {Promise<{ sourceId: string, status: "ok"|"failed"|"skipped", message: string, files: string[], meta: object|null }>}
 */
export async function recordJob({ root, sourceId, today, fetchImpl, env = {}, loadJob, runUrl = null }) {
  const dataDir = join(root, "data");
  const { sources } = loadSources(dataDir);
  const src = sources[sourceId];
  if (!src) throw new Error(`no source "${sourceId}" under data/sources`);
  if (!src.job) throw new Error(`source "${sourceId}" has no fetch job, so there is no request to record`);
  const needsKey = src.auth?.type && src.auth.type !== "none";
  const key = needsKey ? env[src.auth.env] : "";
  if (needsKey && !key) return { sourceId, status: "skipped", message: `no key configured (${src.auth.env})`, files: [], meta: null };

  const replies = [];
  const keeping = async (url, init) => {
    const res = await fetchImpl(url, init);
    const text = typeof res.text === "function" ? await res.text() : "";
    replies.push({ url: String(url), method: init?.method ?? "GET", status: res.status ?? null, contentType: res.headers?.get?.("content-type") ?? null, text });
    // Hand the job a reply it can still read: the body was consumed above.
    return { ok: res.ok, status: res.status, headers: res.headers, text: async () => text, json: async () => JSON.parse(text) };
  };

  let proposals = null;
  let message = "";
  try {
    const mod = await loadJob(src.job);
    if (mod.source !== sourceId) throw new Error(`job file says it serves "${mod.source}"`);
    const read = await mod.fetchLatest({ fetch: keeping, env: envFor(src, env), source: src, today });
    if (!Array.isArray(read)) throw new Error("job did not return a list of figures");
    proposals = read;
  } catch (e) {
    message = redact(e.message, key);
  }

  // Nothing came back at all (the service could not be reached): there is nothing to save,
  // and an earlier recording of this source stays as it is.
  if (!replies.length) return { sourceId, status: "failed", message: message || "the job made no request", files: [], meta: null };

  const dir = join(root, LIVE_DIR);
  mkdirSync(dir, { recursive: true });
  // Replace this source's earlier recording as a whole: stale reply files must not linger.
  for (const f of readdirSync(dir)) if (f.startsWith(`${sourceId}.`)) rmSync(join(dir, f));
  const files = [];
  const requests = replies.map((r, i) => {
    const body = redact(r.text, key);
    const name = `${sourceId}.${i + 1}.${recordingExt(r.contentType, body)}`;
    writeFileSync(join(dir, name), body);
    files.push(join(LIVE_DIR, name));
    return { file: name, method: r.method, url: redact(r.url, key), status: r.status, content_type: r.contentType, characters: body.length, sha256: sha256(body) };
  });
  const meta = {
    source: sourceId,
    job: src.job,
    retrieved: today,
    run: runUrl,
    recorded_by: "pnpm data:record (tools/refresh/record.mjs): the job's own requests, replies saved as received",
    note: needsKey ? "Any copy of the key was replaced with REDACTED before saving." : "This source needs no key.",
    job_result: proposals ? "ok" : "failed",
    job_message: message,
    requests,
    figures_read: proposals ? proposals.length : null,
    compared_with_values_on_file: proposals ? compareWithFile(proposals, buildRegistry(dataDir).params) : null,
  };
  const metaName = `${sourceId}.meta.json`;
  writeFileSync(join(dir, metaName), `${JSON.stringify(meta, null, 2)}\n`);
  files.push(join(LIVE_DIR, metaName));
  return { sourceId, status: proposals ? "ok" : "failed", message, files, meta };
}

/** The report a person reads: one row per source, then every difference. */
export function recordReport(results, today) {
  const lines = [`# Raw replies recorded ${today}`, "", "| Source | Result | Replies saved | Figures read | Equal to file | Different | Not on file |", "| --- | --- | --- | --- | --- | --- | --- |"];
  for (const r of results) {
    const c = r.meta?.compared_with_values_on_file;
    const result = r.status === "ok" ? "ok" : `${r.status}: ${r.message}`;
    lines.push(`| \`${r.sourceId}\` | ${tableCell(result)} | ${r.meta?.requests.length ?? 0} | ${r.meta?.figures_read ?? ""} | ${c?.equal ?? ""} | ${c?.different.length ?? ""} | ${c?.not_on_file.length ?? ""} |`);
  }
  const diffs = results.flatMap((r) => (r.meta?.compared_with_values_on_file?.different ?? []).map((d) => ({ ...d, sourceId: r.sourceId })));
  if (diffs.length) {
    lines.push("", "## Figures that differ from the values on file", "", "A difference means the publisher revised a figure, or the value on file was entered differently. The next refresh run will propose it as a revision for a person to approve.", "", "| Parameter | In effect from | Recorded | On file |", "| --- | --- | --- | --- |");
    for (const d of diffs) lines.push(`| \`${d.paramId}\` | ${d.effective} | \`${JSON.stringify(d.recorded)}\` | \`${JSON.stringify(d.on_file)}\` |`);
  }
  lines.push("", "No data was changed. The replies are under `tools/refresh/fixtures/live/`, each source with its `.meta.json`.", "");
  return lines.join("\n");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const today = arg("--today") ?? new Date().toISOString().slice(0, 10);
  const network = existsSync(join(root, SETTINGS_FILE)) ? loadSettings(root).network : DEFAULT_NETWORK;
  const { sources } = loadSources(join(root, "data"));
  const only = arg("--source");
  const ids = Object.keys(sources).filter((id) => sources[id].job).filter((id) => !only || id === only).sort();
  if (!ids.length) {
    console.error(only ? `source "${only}" has no job (or does not exist)` : "no source has a job");
    process.exit(1);
  }
  const runUrl = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null;
  const results = [];
  for (const id of ids) {
    results.push(await recordJob({
      root, sourceId: id, today, env: process.env, runUrl,
      fetchImpl: politeFetch(globalThis.fetch, network),
      loadJob: (path) => import(pathToFileURL(join(root, path)).href),
    }));
  }
  const report = recordReport(results, today);
  console.log(report);
  if (arg("--report")) writeFileSync(arg("--report"), report);
  // A job that failed is still reported and its replies are still saved; the exit code says so.
  if (results.some((r) => r.status === "failed")) process.exit(2);
}
