// Refresh framework: pure helpers. No network and no file access in this file, so every
// rule here can be unit-tested. run.mjs, impact.mjs and watch.mjs do the reading and writing.
//
// The contract in one paragraph: a fetch JOB reads one source and returns PROPOSALS
// ({ paramId, effective, value, evidence }). It never writes a file. The framework checks each
// proposal against the parameter's own rules (type, bounds, largest believable change, an
// optional second source). Only a proposal that passes is written, as a NEW dated line in the
// parameter's YAML file. A failed fetch or a failed check changes nothing.

import YAML from "yaml";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s) => typeof s === "string" && DATE_RE.test(s) && !Number.isNaN(Date.parse(s));

/** YAML output options. They match the files under data/ so an edit leaves the rest untouched. */
export const YAML_OPTS = { lineWidth: 132, flowCollectionPadding: false };

export const addDays = (date, days) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// How long a job-fed number may go without a successful refresh before it is reported as
// stale. Roughly two missed runs of a monthly job, or one missed release for slower series.
export const REVIEW_WINDOW_DAYS = {
  daily: 75,
  monthly: 75,
  quarterly: 150,
  "twice-yearly": 270,
  yearly: 400,
  "on-law-change": 400,
  "ad-hoc": 400,
};

/**
 * The dates to write after a successful check on `today`.
 * - last_verified becomes today.
 * - review_by moves to today + the window for the cadence, and never moves backwards.
 * - next_expected is cleared: a job-fed number is watched through review_by instead.
 */
export function bumpDates(record, today) {
  const window = REVIEW_WINDOW_DAYS[record.cadence] ?? 400;
  const candidate = addDays(today, window);
  const reviewBy = record.review_by && record.review_by > candidate ? record.review_by : candidate;
  return { last_verified: today, review_by: reviewBy, next_expected: null };
}

const kindOf = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Check the shape of what a job returned. A job that returns anything else is broken, and
 * nothing from it is used.
 */
export function validateProposalShape(p) {
  const e = [];
  if (!p || typeof p !== "object") return ["a proposal must be an object"];
  if (!p.paramId || typeof p.paramId !== "string") e.push("paramId is required");
  if (!isDate(p.effective)) e.push("effective must be a YYYY-MM-DD date");
  if (p.value === undefined || p.value === null) e.push("value is missing");
  if (typeof p.value === "number" && !Number.isFinite(p.value)) e.push("value is not a finite number");
  const ev = p.evidence;
  if (!ev || typeof ev !== "object") e.push("evidence is required");
  else {
    if (!/^https:\/\//.test(ev.url || "")) e.push("evidence.url must be an https address");
    if (!isDate(ev.retrieved)) e.push("evidence.retrieved must be a date");
    if (!ev.excerpt || typeof ev.excerpt !== "string") e.push("evidence.excerpt (the text the value was read from) is required");
  }
  return e;
}

/**
 * Decide what to do with one proposal for one parameter record (as written in YAML).
 * Returns { action, reasons, previous, needsReview, auto }.
 *   action "add"       a new dated value
 *   action "revise"    the source now gives a different value for a date already on file
 *   action "confirm"   the value on file for that date is unchanged
 *   action "reject"    failed a check; nothing is written
 * @param {object} record the parameter record
 * @param {object} proposal { paramId, effective, value, evidence }
 * @param {{ today: string, sourceId?: string, secondSource?: (p: object) => ({ agrees: boolean, detail?: string }|null) }} ctx
 */
export function evaluateProposal(record, proposal, ctx) {
  const reasons = [...validateProposalShape(proposal)];
  if (!record) return { action: "reject", reasons: [`unknown parameter "${proposal?.paramId}": add it under data/params first`], previous: null, needsReview: true, auto: false };
  if (reasons.length) return { action: "reject", reasons, previous: null, needsReview: true, auto: false };

  const { effective, value } = proposal;
  if (ctx.sourceId && record.source?.id !== ctx.sourceId) {
    reasons.push(`parameter is fed by source "${record.source?.id ?? "none"}", not "${ctx.sourceId}"`);
  }
  if (effective > ctx.today) reasons.push(`effective date ${effective} is in the future`);

  const dates = Object.keys(record.values ?? {});
  const onFile = Object.hasOwn(record.values ?? {}, effective) ? record.values[effective] : undefined;
  const earlier = dates.filter((d) => d < effective).sort();
  const previousDate = earlier.at(-1) ?? null;
  const previous = previousDate ? record.values[previousDate] : null;
  const sample = onFile !== undefined ? onFile : previous ?? record.values?.[dates[0]];

  if (sample !== undefined && sample !== null && kindOf(sample) !== kindOf(value)) {
    reasons.push(`value is a ${kindOf(value)} but the parameter holds a ${kindOf(sample)}`);
  }
  const b = record.bounds;
  if (b && typeof value === "number") {
    if (b.min != null && value < b.min) reasons.push(`value ${value} is below bounds.min ${b.min}`);
    if (b.max != null && value > b.max) reasons.push(`value ${value} is above bounds.max ${b.max}`);
    if (b.max_change_pct != null && typeof previous === "number" && previous !== 0) {
      const pct = Math.abs((value - previous) / previous) * 100;
      if (pct > b.max_change_pct) {
        reasons.push(`value moved ${pct.toFixed(1)}% from ${previous} (${previousDate}); the largest believable move is ${b.max_change_pct}%`);
      }
    }
  }
  if (reasons.length) return { action: "reject", reasons, previous, needsReview: true, auto: false };

  if (onFile !== undefined && same(onFile, value)) {
    return { action: "confirm", reasons: [], previous: onFile, needsReview: false, auto: true };
  }

  // A second source, when one is wired up, must agree before anything is written.
  const second = ctx.secondSource ? ctx.secondSource(proposal) : null;
  if (second && second.agrees === false) {
    return { action: "reject", reasons: [`second source disagrees${second.detail ? `: ${second.detail}` : ""}`], previous, needsReview: true, auto: false };
  }

  const action = onFile !== undefined ? "revise" : "add";
  // Only a brand-new, newest value of a tier A series may merge without a person. A revision,
  // a backfilled older date, or anything in tier B, C or D waits for review.
  const isNewest = dates.every((d) => d < effective);
  const auto = record.tier === "A" && action === "add" && isNewest;
  return { action, reasons: [], previous: action === "revise" ? onFile : previous, needsReview: !auto, auto };
}

const scalarish = (v) => v === null || ["number", "string", "boolean"].includes(typeof v);

/**
 * Write accepted changes into one YAML parameter file. Comments, key order and every
 * untouched record are preserved. Returns the new file text.
 * @param {string} text the file's current text
 * @param {Array<{ paramId: string, effective: string, value: any, action: "add"|"revise"|"confirm" }>} changes
 * @param {string} today
 */
export function applyToYaml(text, changes, today) {
  const doc = YAML.parseDocument(text);
  if (doc.errors.length) throw new Error(`cannot parse YAML: ${doc.errors[0].message}`);
  for (const c of changes) {
    const rec = doc.get(c.paramId, true);
    if (!YAML.isMap(rec)) throw new Error(`"${c.paramId}" is not in this file`);
    const values = rec.get("values", true);
    if (!YAML.isMap(values)) throw new Error(`"${c.paramId}" has no values map`);

    if (c.action === "add" || c.action === "revise") {
      const node = doc.createNode(c.value);
      if (YAML.isCollection(node) && node.items.every((i) => scalarish(YAML.isPair(i) ? i.value?.value : i?.value))) node.flow = true;
      const existing = values.items.find((p) => String(p.key?.value ?? p.key) === c.effective);
      if (existing) existing.value = node;
      else {
        const pair = doc.createPair(c.effective, node);
        const at = values.items.findIndex((p) => String(p.key?.value ?? p.key) > c.effective);
        if (at === -1) values.items.push(pair);
        else values.items.splice(at, 0, pair);
      }
    }
    const plain = rec.toJSON();
    const dates = bumpDates(plain, today);
    for (const [k, v] of Object.entries(dates)) {
      // Only rewrite a field that exists or needs a value; do not add noise to a record.
      if (rec.has(k) || v !== null) rec.set(k, v);
    }
  }
  return keepHeaderSpacing(text, doc.toString(YAML_OPTS));
}

/**
 * The YAML writer puts one blank line after a file's opening comment; the data files have two.
 * Keep whatever the file had, so a refresh never produces a whitespace-only diff.
 */
export function keepHeaderSpacing(original, output) {
  const had = /^((?:#.*\n)+)(\n*)/.exec(original);
  if (!had) return output;
  return output.replace(/^((?:#.*\n)+)\n*/, (_, comment) => `${comment}${had[2]}`);
}

/** "2026.1" -> "2026.2". The part before the dot is the base year and does not change here. */
export function nextDataVersion(version) {
  const m = /^(\d{4})\.(\d+)$/.exec(String(version));
  if (!m) throw new Error(`data_version "${version}" does not look like 2026.1`);
  return `${m[1]}.${Number(m[2]) + 1}`;
}

/** Edit data/meta.yaml in place (comments kept). */
export function bumpMeta(text, today) {
  const doc = YAML.parseDocument(text);
  const version = nextDataVersion(doc.get("data_version"));
  doc.set("data_version", version);
  doc.set("released", today);
  // Keep both values quoted, as the file is written by hand.
  for (const k of ["data_version", "released"]) {
    const node = doc.get(k, true);
    if (YAML.isScalar(node)) node.type = "QUOTE_DOUBLE";
  }
  return { text: keepHeaderSpacing(text, doc.toString(YAML_OPTS)), version };
}

const show = (v) => {
  if (v === null || v === undefined) return "—";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return `\`${s.length > 80 ? `${s.slice(0, 77)}...` : s}\``;
};
const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();

/**
 * One change-log section for a data release.
 * @param {{ version: string, today: string, changes: Array<object> }} release
 *   each change: { paramId, label, action, previous, value, effective, sourceId, evidenceUrl, auto }
 */
export function changelogSection({ version, today, changes }) {
  const rows = changes
    .filter((c) => c.action === "add" || c.action === "revise")
    .map((c) => `| ${cell(c.label)}<br>\`${c.paramId}\` | ${c.action === "revise" ? "revised" : "new value"} | ${show(c.previous)} | ${show(c.value)} | ${c.effective} | \`${c.sourceId}\` | <${c.evidenceUrl}> | ${c.auto ? "automatic" : "needs review"} |`);
  return [
    `## ${version} (${today})`,
    "",
    "| Parameter | Change | Was | Now | In effect from | Source | Evidence | Approval |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

export const CHANGELOG_HEADER = `# Data change log

Every change to a number in the registry, newest first. Sections are written by
\`pnpm data:refresh\`; a hand edit should add its own section in the same form.

`;

/** Put a new section under the header of data/CHANGELOG.md (creating the file text if empty). */
export function prependChangelog(existing, section) {
  const body = existing && existing.startsWith("# Data change log") ? existing.slice(CHANGELOG_HEADER.length) : (existing ?? "");
  return `${CHANGELOG_HEADER}${section}\n${body}`.replace(/\n{3,}/g, "\n\n");
}

/**
 * Markdown report of a run, for the terminal and for the pull-request body.
 * @param {{ today: string, dryRun: boolean, jobs: Array<object>, version: string|null }} run
 *   each job: { sourceId, status: "ok"|"failed"|"skipped", message?, results: [{ proposal, decision, label }] }
 */
export function runReport({ today, dryRun, jobs, version }) {
  const out = [`# Data refresh ${today}${dryRun ? " (dry run: nothing was written)" : ""}`, ""];
  const all = jobs.flatMap((j) => j.results.map((r) => ({ ...r, sourceId: j.sourceId })));
  const written = all.filter((r) => ["add", "revise"].includes(r.decision.action));
  const rejected = all.filter((r) => r.decision.action === "reject");
  const confirmed = all.filter((r) => r.decision.action === "confirm");
  out.push(`- Jobs run: ${jobs.length} (${jobs.filter((j) => j.status === "failed").length} failed, ${jobs.filter((j) => j.status === "skipped").length} skipped)`);
  out.push(`- Values ${dryRun ? "that would change" : "changed"}: ${written.length}`);
  out.push(`- Values confirmed unchanged: ${confirmed.length}`);
  out.push(`- Values rejected: ${rejected.length}`);
  if (version) out.push(`- New data version: ${version}`);
  out.push("");
  if (written.length) {
    out.push("## Changes", "", "| Parameter | Change | Was | Now | In effect from | Source | Approval |", "| --- | --- | --- | --- | --- | --- | --- |");
    for (const r of written) {
      out.push(`| ${cell(r.label)}<br>\`${r.proposal.paramId}\` | ${r.decision.action} | ${show(r.decision.previous)} | ${show(r.proposal.value)} | ${r.proposal.effective} | \`${r.sourceId}\` | ${r.decision.auto ? "automatic (tier A, inside bounds)" : "**needs a person**"} |`);
    }
    out.push("", "### Evidence", "");
    for (const r of written) out.push(`- \`${r.proposal.paramId}\` ${r.proposal.effective}: <${r.proposal.evidence.url}> read ${r.proposal.evidence.retrieved}: \`${cell(r.proposal.evidence.excerpt).slice(0, 300)}\``);
    out.push("");
  }
  if (rejected.length) {
    out.push("## Rejected (nothing written)", "");
    for (const r of rejected) out.push(`- \`${r.proposal?.paramId ?? "?"}\` from \`${r.sourceId}\`: ${r.decision.reasons.join("; ")}`);
    out.push("");
  }
  const problems = jobs.filter((j) => j.status !== "ok");
  if (problems.length) {
    out.push("## Jobs that did not run cleanly", "");
    for (const j of problems) out.push(`- \`${j.sourceId}\` ${j.status}: ${j.message}`);
    out.push("", "A failed or skipped job changes nothing. The values on file stay and will be reported as stale once their review date passes.", "");
  }
  return out.join("\n");
}

/** True when every written change may merge without a person. False when nothing was written. */
export function isAutoMergeable(jobs) {
  const written = jobs.flatMap((j) => j.results).filter((r) => ["add", "revise"].includes(r.decision.action));
  return written.length > 0 && written.every((r) => r.decision.auto) && jobs.every((j) => j.status !== "failed");
}

/** Text of a page with tags, scripts and runs of whitespace removed, for change detection. */
export function pageText(body) {
  return String(body)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
