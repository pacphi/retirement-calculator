// Where the bounds of the official data series (tier A) come from, with the arithmetic.
//
//   pnpm data:bounds            print the table (markdown)
//
// A refresh may merge a new value by itself only inside the parameter's bounds. This tool
// pools the series of each source into a family, reads the family's history ON FILE, and works
// out the bounds the rule in data/refresh-settings.yaml (bounds) gives. It compares them with
// the bounds on file and says, per family: as the rule gives, wider than the rule asks, or
// tighter than the rule asks (review). It changes nothing and never fails a build: a refresh
// adds values, so what the rule asks can move; a person then widens the bound.
//
// The same table is docs/data/bounds.md (tools/registry/docs.mjs).
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRegistry } from "../registry/lib.mjs";
import { tableCell } from "./lib.mjs";
import { DEFAULT_BOUNDS_RULE, loadSettings } from "./settings.mjs";

const num = (x, digits = 2) => (Number.isInteger(x) ? String(x) : Number(x.toFixed(digits)).toString());

/**
 * One row per source that feeds tier A series: what is on file for the whole family.
 * Only plain numbers count; a series' values are taken in date order.
 * @param {Record<string, object>} params built registry params
 */
export function familyStats(params) {
  const families = new Map();
  for (const [id, p] of Object.entries(params)) {
    if (p.tier !== "A" || !p.bounds) continue;
    const key = p.source?.id ?? "(no source)";
    if (!families.has(key)) families.set(key, { sourceId: key, series: [], points: 0, lowest: Infinity, highest: -Infinity, largestStepPct: 0, largestStepAt: null });
    const f = families.get(key);
    const values = p.values.filter(([, v]) => typeof v === "number").sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    f.series.push({ id, bounds: p.bounds, cadence: p.cadence });
    f.points += values.length;
    for (let i = 0; i < values.length; i += 1) {
      const [date, v] = values[i];
      f.lowest = Math.min(f.lowest, v);
      f.highest = Math.max(f.highest, v);
      if (i === 0 || values[i - 1][1] === 0) continue;
      const pct = Math.abs((v - values[i - 1][1]) / values[i - 1][1]) * 100;
      if (pct > f.largestStepPct) {
        f.largestStepPct = pct;
        f.largestStepAt = `${id}, ${values[i - 1][0]} to ${date}`;
      }
    }
  }
  return [...families.values()].sort((a, b) => (a.sourceId < b.sourceId ? -1 : 1));
}

/**
 * What the rule gives for one family, or null when the family has too few values to derive from.
 * @returns {{ maxChangePct: number, minAtMost: number, maxAtLeast: number } | null}
 */
export function derivedBounds(family, rule = DEFAULT_BOUNDS_RULE) {
  if (family.points < rule.minPoints || family.largestStepPct === 0) return null;
  const raw = family.largestStepPct * rule.stepMargin;
  // Round up to a multiple, with a hair of tolerance so 30.0000001 does not become 35.
  const maxChangePct = Math.ceil(raw / rule.roundStepTo - 1e-9) * rule.roundStepTo;
  return { maxChangePct, minAtMost: family.lowest / rule.levelMargin, maxAtLeast: family.highest * rule.levelMargin };
}

/**
 * Compare one series' bounds on file with what the rule gives.
 * status: "as derived" | "wider" (looser than the rule; allowed, says so) | "review" (tighter
 * than the rule asks, or a derived family whose series is marked judgment) | "judgment".
 */
export function judgeSeries(bounds, derived) {
  if (!derived) return bounds.basis === "judgment" ? { status: "judgment", notes: [] } : { status: "review", notes: ["marked derived, but its source has too few values on file to derive from"] };
  if (bounds.basis !== "derived") return { status: "review", notes: ["its source has enough values on file to derive from, but it is marked judgment"] };
  const notes = [];
  let status = "as derived";
  if (bounds.max_change_pct == null) { status = "review"; notes.push("no largest move is set"); }
  else if (bounds.max_change_pct < derived.maxChangePct) { status = "review"; notes.push(`largest move ${bounds.max_change_pct}% is tighter than the ${derived.maxChangePct}% the rule gives`); }
  else if (bounds.max_change_pct > derived.maxChangePct) { status = "wider"; notes.push(`largest move ${bounds.max_change_pct}% is wider than the ${derived.maxChangePct}% the rule gives`); }
  if (bounds.min == null || bounds.min > derived.minAtMost) { status = "review"; notes.push(`lowest value ${bounds.min} is above ${num(derived.minAtMost)} (lowest on file divided by the level margin)`); }
  if (bounds.max == null || bounds.max < derived.maxAtLeast) { status = "review"; notes.push(`highest value ${bounds.max} is below ${num(derived.maxAtLeast)} (highest on file times the level margin)`); }
  return { status, notes };
}

/** Every family with its arithmetic and each distinct set of bounds on file. */
export function boundsTable(params, rule = DEFAULT_BOUNDS_RULE) {
  return familyStats(params).map((f) => {
    const derived = derivedBounds(f, rule);
    const groups = new Map();
    for (const s of f.series) {
      const key = JSON.stringify([s.bounds.min ?? null, s.bounds.max ?? null, s.bounds.max_change_pct ?? null, s.bounds.basis ?? null]);
      if (!groups.has(key)) groups.set(key, { bounds: s.bounds, ids: [], ...judgeSeries(s.bounds, derived) });
      groups.get(key).ids.push(s.id);
    }
    return { ...f, derived, groups: [...groups.values()] };
  });
}

const STATUS_WORDS = {
  "as derived": "as the rule gives",
  wider: "wider than the rule asks",
  review: "REVIEW",
  judgment: "our judgment (too few values on file to derive)",
};

/** The page a person reads. */
export function boundsMarkdown(table, rule = DEFAULT_BOUNDS_RULE) {
  const out = [
    "A refresh may merge a new value by itself only inside the parameter's bounds. This page shows, for every official data series (tier A), where its bounds come from.",
    "",
    `The rule (\`data/refresh-settings.yaml\`, \`bounds\`): pool every series of one source; the largest believable move is the largest move on file in that pool times ${rule.stepMargin}, rounded up to a multiple of ${rule.roundStepTo}; the lowest believable value is at most the lowest on file divided by ${rule.levelMargin}; the highest is at least the highest on file times ${rule.levelMargin}. A source with fewer than ${rule.minPoints} values on file is not derived; its bounds are our judgment and each parameter says why.`,
    "",
    "The history used is what is on file, not ten years from the publisher. A refresh adds values, so a row can turn to REVIEW by itself; a person then widens that bound. Nothing here fails a build.",
    "",
  ];
  for (const f of table) {
    out.push(`## \`${f.sourceId}\``, "");
    out.push(`${f.series.length} series, ${f.points} values on file, from ${num(f.lowest, 3)} to ${num(f.highest, 3)}.${f.largestStepAt ? ` Largest move between two dated values: ${num(f.largestStepPct)}% (\`${f.largestStepAt.split(",")[0]}\`,${f.largestStepAt.split(",").slice(1).join(",")}).` : " No series has two values yet."}`, "");
    if (f.derived) {
      out.push(`The rule gives: largest move ${num(f.largestStepPct)}% × ${rule.stepMargin} = ${num(f.largestStepPct * rule.stepMargin)}%, rounded up to **${f.derived.maxChangePct}%**; lowest value at most ${num(f.lowest, 3)} ÷ ${rule.levelMargin} = **${num(f.derived.minAtMost)}**; highest value at least ${num(f.highest, 3)} × ${rule.levelMargin} = **${num(f.derived.maxAtLeast)}**.`, "");
    } else {
      out.push(`Not derived: ${f.points} values on file is fewer than ${rule.minPoints}${f.points >= rule.minPoints ? ", or no series has two values" : ""}.`, "");
    }
    out.push("| Bounds on file | Series | Status | Reason on the parameter |", "| --- | --- | --- | --- |");
    for (const g of f.groups) {
      const b = g.bounds;
      const onFile = `${b.min ?? "none"} to ${b.max ?? "none"}; largest move ${b.max_change_pct == null ? "not limited" : `${b.max_change_pct}%`}`;
      const status = `${STATUS_WORDS[g.status]}${g.notes.length ? `: ${g.notes.join("; ")}` : ""}`;
      out.push(`| ${onFile} | ${g.ids.length === 1 ? `\`${g.ids[0]}\`` : `${g.ids.length} (\`${g.ids[0]}\` … \`${g.ids.at(-1)}\`)`} | ${tableCell(status)} | ${tableCell(b.why ?? "(none)")} |`);
    }
    out.push("");
  }
  return out.join("\n");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const rule = loadSettings(root).boundsRule;
  const table = boundsTable(buildRegistry(join(root, "data")).params, rule);
  console.log(`# Bounds of the official data series\n\n${boundsMarkdown(table, rule)}`);
  const review = table.flatMap((f) => f.groups.filter((g) => g.status === "review").map((g) => `${f.sourceId}: ${g.notes.join("; ")}`));
  if (review.length) console.error(`\n${review.length} to review:\n- ${review.join("\n- ")}`);
}
