// Reads data/refresh-settings.yaml: the maintainer-tunable choices of the refresh framework.
// lib.mjs stays free of file access; run.mjs passes these settings in.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SETTINGS_FILE = "data/refresh-settings.yaml";
export const CADENCES = ["daily", "monthly", "quarterly", "twice-yearly", "yearly", "on-law-change", "ad-hoc"];

/** Problems with a parsed settings file, in plain words. Empty when it is usable. */
export function validateSettings(s) {
  const e = [];
  if (!s || typeof s !== "object") return [`${SETTINGS_FILE}: must be a map`];
  const words = s.auto_merge?.on_words;
  if (!Array.isArray(words) || !words.length || words.some((w) => typeof w !== "string" || !w.trim())) {
    e.push("auto_merge.on_words: list at least one word that switches automatic merging on");
  }
  if (!s.auto_merge?.rationale) e.push("auto_merge.rationale: say why (this is a choice)");
  const w = s.review_window_days;
  if (!w || typeof w !== "object") e.push("review_window_days: must be a map of cadence to days");
  else {
    for (const c of CADENCES) if (!Number.isInteger(w[c]) || w[c] < 1) e.push(`review_window_days.${c}: must be a whole number of days`);
    for (const k of Object.keys(w)) if (k !== "rationale" && !CADENCES.includes(k)) e.push(`review_window_days.${k}: not a cadence the registry uses`);
    if (!w.rationale) e.push("review_window_days.rationale: say why (this is a choice)");
  }
  return e;
}

/** @returns {{ autoMergeOnWords: string[], reviewWindowDays: Record<string, number> }} */
export function loadSettings(root = ROOT) {
  const raw = YAML.parse(readFileSync(join(root, SETTINGS_FILE), "utf8"));
  const problems = validateSettings(raw);
  if (problems.length) throw new Error(`${SETTINGS_FILE} is not usable:\n- ${problems.join("\n- ")}`);
  const reviewWindowDays = Object.fromEntries(CADENCES.map((c) => [c, raw.review_window_days[c]]));
  return { autoMergeOnWords: raw.auto_merge.on_words.map((x) => x.trim().toLowerCase()), reviewWindowDays };
}
