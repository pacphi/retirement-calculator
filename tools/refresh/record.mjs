// Save what each service really sent, exactly as the fetch job asked for it and received it.
//
//   pnpm data:record                       every source with a job, and every source that has
//                                          documented requests (probes) but no job yet,
//                                          when its key is available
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
// A source with no job yet (a parser is only written against a real reply) has its documented
// requests sent instead: the `probes` in its source file. That is how the first real reply
// from a keyed service gets on file.
//
// A key, where a source needs one, is used for the call and replaced with REDACTED in every
// address and body before anything is saved or printed. If any copy of the key is still found
// after that, nothing is saved for that source.
//
// The Data recordings workflow (.github/workflows/data-record.yml) runs this and opens a pull
// request with the files. The build machine cannot reach the services, so this is the only way
// a raw reply gets on file. See docs/data-operations.md.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildRegistry, loadSources } from "../registry/lib.mjs";
import { envFor, fillProbe, recordingExt, redact, stillHoldsKey, tableCell } from "./lib.mjs";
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

const KEY_SURVIVED = "a reply still held the key after it was taken out; nothing was saved for this source";

/**
 * Write a source's replies under the live folder, key removed. Returns null, and writes
 * nothing, if any copy of the key is still present after redaction.
 */
function saveReplies({ root, sourceId, replies, key }) {
  const cleaned = replies.map((r) => ({ ...r, body: redact(r.text, key), shownUrl: redact(r.url, key) }));
  if (cleaned.some((r) => stillHoldsKey(r.body, key) || stillHoldsKey(r.shownUrl, key))) return null;
  const dir = join(root, LIVE_DIR);
  mkdirSync(dir, { recursive: true });
  // Replace this source's earlier recording as a whole: stale reply files must not linger.
  for (const f of readdirSync(dir)) if (f.startsWith(`${sourceId}.`)) rmSync(join(dir, f));
  const files = [];
  const requests = cleaned.map((r, i) => {
    const name = `${sourceId}.${i + 1}.${recordingExt(r.contentType, r.body)}`;
    writeFileSync(join(dir, name), r.body);
    files.push(join(LIVE_DIR, name));
    return { ...(r.probe ? { probe: r.probe } : {}), file: name, method: r.method, url: r.shownUrl, status: r.status, content_type: r.contentType, characters: r.body.length, sha256: sha256(r.body) };
  });
  return { dir, files, requests };
}

/**
 * Send documented requests and keep every reply. Returns the replies and, for each request that
 * failed or was answered with an error, a line saying so (with the key taken out).
 */
async function sendProbes(probes, key, fetchImpl) {
  const replies = [];
  const problems = [];
  for (const probe of probes) {
    const req = fillProbe(probe, key);
    try {
      const res = await fetchImpl(req.url, { method: req.method, headers: req.headers, body: req.body });
      const text = typeof res.text === "function" ? await res.text() : "";
      replies.push({ probe: probe.name, url: req.url, method: req.method, status: res.status ?? null, contentType: res.headers?.get?.("content-type") ?? null, text });
      if (!res.ok) problems.push(`${probe.name}: HTTP ${res.status}`);
      // HTTP 200 with an error message inside (BEA does this for a key that is not active).
      else if (probe.error_when_contains && text.includes(probe.error_when_contains)) {
        problems.push(`${probe.name}: the service answered with an error message (${redact(text, key).replace(/\s+/g, " ").slice(-160)})`);
      }
    } catch (e) {
      problems.push(`${probe.name}: ${redact(e.message, key)}`);
    }
  }
  return { replies, problems };
}

/**
 * For a source that has no job yet: send the requests documented in its source file (its
 * `probes`) and save every reply that comes back, whatever its status. A reply that says
 * "no" (a refusal, an error message) is evidence too. No figure is read and no data changes.
 * @returns {Promise<{ sourceId: string, status: "ok"|"failed"|"skipped", message: string, files: string[], meta: object|null }>}
 */
export async function recordProbes({ root, sourceId, today, fetchImpl, env = {}, runUrl = null }) {
  const { sources } = loadSources(join(root, "data"));
  const src = sources[sourceId];
  if (!src) throw new Error(`no source "${sourceId}" under data/sources`);
  if (src.job) throw new Error(`source "${sourceId}" has a fetch job: record the job's own requests instead`);
  if (!Array.isArray(src.probes) || !src.probes.length) throw new Error(`source "${sourceId}" has no job and no documented requests (probes), so there is nothing to record`);
  const needsKey = src.auth?.type && src.auth.type !== "none";
  const key = needsKey ? env[src.auth.env] : "";
  if (needsKey && !key) return { sourceId, status: "skipped", message: `no key configured (${src.auth.env})`, files: [], meta: null };

  const { replies, problems } = await sendProbes(src.probes, key, fetchImpl);
  const message = problems.join("; ");
  if (!replies.length) return { sourceId, status: "failed", message: message || "no request was made", files: [], meta: null };

  const saved = saveReplies({ root, sourceId, replies, key });
  if (!saved) return { sourceId, status: "failed", message: KEY_SURVIVED, files: [], meta: null };
  const { dir, files, requests } = saved;
  const meta = {
    source: sourceId,
    job: null,
    probes: src.probes.map((p) => p.name),
    retrieved: today,
    run: runUrl,
    recorded_by: "pnpm data:record (tools/refresh/record.mjs): the requests documented under `probes` in the source file, replies saved as received",
    note: `${needsKey ? "Any copy of the key was replaced with REDACTED before saving." : "This source needs no key."} No job exists yet, so no figure was read from these replies.`,
    job_result: null,
    job_message: message,
    requests,
    figures_read: null,
    compared_with_values_on_file: null,
  };
  const metaName = `${sourceId}.meta.json`;
  writeFileSync(join(dir, metaName), `${JSON.stringify(meta, null, 2)}\n`);
  files.push(join(LIVE_DIR, metaName));
  return { sourceId, status: problems.length ? "failed" : "ok", message, files, meta };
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

  // Requests the job does not make yet (`pending: true` in the source file): send them too, so
  // their replies are on file before the job is extended to read them.
  const pending = (src.probes ?? []).filter((p) => p.pending === true);
  const extra = pending.length ? await sendProbes(pending, key, fetchImpl) : { replies: [], problems: [] };
  replies.push(...extra.replies);
  const pendingMessage = extra.problems.join("; ");

  // Nothing came back at all (the service could not be reached): there is nothing to save,
  // and an earlier recording of this source stays as it is.
  if (!replies.length) return { sourceId, status: "failed", message: message || pendingMessage || "the job made no request", files: [], meta: null };

  const saved = saveReplies({ root, sourceId, replies, key });
  if (!saved) return { sourceId, status: "failed", message: KEY_SURVIVED, files: [], meta: null };
  const { dir, files, requests } = saved;
  const meta = {
    source: sourceId,
    job: src.job,
    retrieved: today,
    run: runUrl,
    recorded_by: "pnpm data:record (tools/refresh/record.mjs): the job's own requests, replies saved as received",
    note: needsKey ? "Any copy of the key was replaced with REDACTED before saving." : "This source needs no key.",
    job_result: proposals ? "ok" : "failed",
    job_message: message,
    ...(pending.length ? { pending_probes: pending.map((p) => p.name), pending_message: pendingMessage } : {}),
    requests,
    figures_read: proposals ? proposals.length : null,
    compared_with_values_on_file: proposals ? compareWithFile(proposals, buildRegistry(dataDir).params) : null,
  };
  const metaName = `${sourceId}.meta.json`;
  writeFileSync(join(dir, metaName), `${JSON.stringify(meta, null, 2)}\n`);
  files.push(join(LIVE_DIR, metaName));
  // A pending request that failed is said out loud, but the job's own result stands beside it.
  const said = [message, pendingMessage && `pending request: ${pendingMessage}`].filter(Boolean).join("; ");
  return { sourceId, status: proposals && !pendingMessage ? "ok" : "failed", message: said, files, meta };
}

/** The report a person reads: one row per source, then every difference. */
export function recordReport(results, today) {
  const lines = [`# Raw replies recorded ${today}`, "", "| Source | Result | Replies saved | Figures read | Equal to file | Different | Not on file |", "| --- | --- | --- | --- | --- | --- | --- |"];
  for (const r of results) {
    const c = r.meta?.compared_with_values_on_file;
    const done = r.meta && !r.meta.job ? "ok (documented requests only; no job yet)" : "ok";
    const result = r.status === "ok" ? done : `${r.status}: ${r.message}`;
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
  const recordable = (id) => sources[id].job || (Array.isArray(sources[id].probes) && sources[id].probes.length);
  const ids = Object.keys(sources).filter(recordable).filter((id) => !only || id === only).sort();
  if (!ids.length) {
    console.error(only ? `source "${only}" has no job and no documented requests (or does not exist)` : "no source has a job or documented requests");
    process.exit(1);
  }
  const runUrl = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null;
  const results = [];
  for (const id of ids) {
    const common = { root, sourceId: id, today, env: process.env, runUrl, fetchImpl: politeFetch(globalThis.fetch, network) };
    results.push(sources[id].job
      ? await recordJob({ ...common, loadJob: (path) => import(pathToFileURL(join(root, path)).href) })
      : await recordProbes(common));
  }
  const report = recordReport(results, today);
  console.log(report);
  if (arg("--report")) writeFileSync(arg("--report"), report);
  // A job that failed is still reported and its replies are still saved; the exit code says so.
  if (results.some((r) => r.status === "failed")) process.exit(2);
}
