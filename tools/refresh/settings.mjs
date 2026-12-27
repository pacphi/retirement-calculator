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
  const n = s.network;
  if (!n || typeof n !== "object") e.push("network: must be a map (timeout_seconds, user_agent, rationale)");
  else {
    if (!Number.isInteger(n.timeout_seconds) || n.timeout_seconds < 1 || n.timeout_seconds > 300) e.push("network.timeout_seconds: must be a whole number from 1 to 300");
    if (typeof n.user_agent !== "string" || !n.user_agent.trim()) e.push("network.user_agent: say who is calling");
    if (n.retries != null && (!Number.isInteger(n.retries) || n.retries < 0 || n.retries > 3)) e.push("network.retries: must be a whole number from 0 to 3, or left out (0)");
    if (n.retry_wait_seconds != null && (!Number.isInteger(n.retry_wait_seconds) || n.retry_wait_seconds < 0 || n.retry_wait_seconds > 60)) e.push("network.retry_wait_seconds: must be a whole number from 0 to 60, or left out (0)");
    if (!n.rationale) e.push("network.rationale: say why (this is a choice)");
  }
  const wt = s.watch;
  if (!wt || typeof wt !== "object") e.push("watch: must be a map (blocked_statuses, blocked_markers, ...)");
  else {
    if (!Array.isArray(wt.blocked_statuses) || wt.blocked_statuses.some((x) => !Number.isInteger(x) || x < 400 || x > 599)) e.push("watch.blocked_statuses: must be a list of HTTP error numbers");
    if (!Array.isArray(wt.blocked_markers) || wt.blocked_markers.some((x) => typeof x !== "string" || x.trim().length < 6)) e.push("watch.blocked_markers: must be a list of phrases of six characters or more");
    if (!Number.isInteger(wt.blocked_marker_window_chars) || wt.blocked_marker_window_chars < 1) e.push("watch.blocked_marker_window_chars: must be a whole number of characters");
    if (!Number.isInteger(wt.noisy_after_changes) || wt.noisy_after_changes < 2) e.push("watch.noisy_after_changes: must be a whole number, 2 or more");
    if (!wt.rationale) e.push("watch.rationale: say why (this is a choice)");
  }
  const b = s.bounds;
  if (!b || typeof b !== "object") e.push("bounds: must be a map (step_margin, round_step_to, level_margin, min_points, rationale)");
  else {
    if (typeof b.step_margin !== "number" || b.step_margin < 1) e.push("bounds.step_margin: must be a number, 1 or more");
    if (!Number.isInteger(b.round_step_to) || b.round_step_to < 1) e.push("bounds.round_step_to: must be a whole number, 1 or more");
    if (typeof b.level_margin !== "number" || b.level_margin < 1) e.push("bounds.level_margin: must be a number, 1 or more");
    if (!Number.isInteger(b.min_points) || b.min_points < 2) e.push("bounds.min_points: must be a whole number, 2 or more");
    if (!b.rationale) e.push("bounds.rationale: say why (this is a choice)");
  }
  return e;
}

// The values used when a data folder has no settings file (a test's temporary copy). A test
// keeps them the same as data/refresh-settings.yaml.
export const DEFAULT_NETWORK = { timeoutSeconds: 30, userAgent: "nest-and-next-data-refresh (+https://github.com/pacphi/retirement-calculator)", retries: 1, retryWaitSeconds: 5 };
export const DEFAULT_BOUNDS_RULE = { stepMargin: 1.5, roundStepTo: 5, levelMargin: 2, minPoints: 20 };
export const DEFAULT_WATCH = {
  blockedStatuses: [401, 403, 429],
  blockedMarkers: ["Verify you are human", "Just a moment...", "Attention Required!", "Access Denied"],
  blockedMarkerWindowChars: 600,
  noisyAfterChanges: 3,
};

/**
 * @returns {{ autoMergeOnWords: string[], reviewWindowDays: Record<string, number>,
 *   network: { timeoutSeconds: number, userAgent: string, retries: number, retryWaitSeconds: number },
 *   watch: { blockedStatuses: number[], blockedMarkers: string[], blockedMarkerWindowChars: number, noisyAfterChanges: number } }}
 */
export function loadSettings(root = ROOT) {
  const raw = YAML.parse(readFileSync(join(root, SETTINGS_FILE), "utf8"));
  const problems = validateSettings(raw);
  if (problems.length) throw new Error(`${SETTINGS_FILE} is not usable:\n- ${problems.join("\n- ")}`);
  const reviewWindowDays = Object.fromEntries(CADENCES.map((c) => [c, raw.review_window_days[c]]));
  return {
    autoMergeOnWords: raw.auto_merge.on_words.map((x) => x.trim().toLowerCase()),
    reviewWindowDays,
    network: { timeoutSeconds: raw.network.timeout_seconds, userAgent: raw.network.user_agent.trim(), retries: raw.network.retries ?? 0, retryWaitSeconds: raw.network.retry_wait_seconds ?? 0 },
    boundsRule: { stepMargin: raw.bounds.step_margin, roundStepTo: raw.bounds.round_step_to, levelMargin: raw.bounds.level_margin, minPoints: raw.bounds.min_points },
    watch: {
      blockedStatuses: raw.watch.blocked_statuses,
      blockedMarkers: raw.watch.blocked_markers.map((x) => x.trim()),
      blockedMarkerWindowChars: raw.watch.blocked_marker_window_chars,
      noisyAfterChanges: raw.watch.noisy_after_changes,
    },
  };
}
