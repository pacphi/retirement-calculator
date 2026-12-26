// @vitest-environment node
// data/refresh-settings.yaml: the choices a maintainer may tune. These tests read the real file.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { AUTO_MERGE_ON_WORDS, REVIEW_WINDOW_DAYS, bumpDates, addDays } from "./lib.mjs";
import { loadParams } from "../registry/lib.mjs";
import { CADENCES, DEFAULT_BOUNDS_RULE, SETTINGS_FILE, loadSettings, validateSettings } from "./settings.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const raw = () => YAML.parse(readFileSync(resolve(root, SETTINGS_FILE), "utf8"));

describe("refresh settings file", () => {
  it("is usable and says why each choice was made", () => {
    expect(validateSettings(raw())).toEqual([]);
    expect(raw().auto_merge.rationale.length).toBeGreaterThan(40);
    expect(raw().review_window_days.rationale.length).toBeGreaterThan(40);
  });

  it("matches the built-in values, so a run without the file behaves the same", () => {
    const s = loadSettings(root);
    expect(s.reviewWindowDays).toEqual(REVIEW_WINDOW_DAYS);
    expect(s.autoMergeOnWords).toEqual(AUTO_MERGE_ON_WORDS);
    expect(s.boundsRule).toEqual(DEFAULT_BOUNDS_RULE);
  });

  it("the bounds rule says why, and a broken one is refused in plain words", () => {
    expect(raw().bounds.rationale.length).toBeGreaterThan(40);
    const bad = raw();
    bad.bounds = { step_margin: 0.5, round_step_to: 0, level_margin: "two", min_points: 1 };
    expect(validateSettings(bad)).toEqual([
      "bounds.step_margin: must be a number, 1 or more",
      "bounds.round_step_to: must be a whole number, 1 or more",
      "bounds.level_margin: must be a number, 1 or more",
      "bounds.min_points: must be a whole number, 2 or more",
      "bounds.rationale: say why (this is a choice)",
    ]);
    const none = raw();
    delete none.bounds;
    expect(validateSettings(none).join()).toMatch(/bounds: must be a map/);
  });

  it("never lists a word that reads as off, or an empty word, as switching automatic merging on", () => {
    for (const w of loadSettings(root).autoMergeOnWords) expect(["off", "false", "0", "no", ""]).not.toContain(w);
  });

  it("covers every cadence a parameter uses", () => {
    const { params } = loadParams(resolve(root, "data"));
    const used = new Set(Object.values(params).map((p) => p.cadence));
    for (const c of used) expect(CADENCES, c).toContain(c);
  });

  it("rejects a broken file in plain words", () => {
    expect(validateSettings(null)).toEqual([`${SETTINGS_FILE}: must be a map`]);
    const bad = raw();
    bad.auto_merge.on_words = [];
    bad.review_window_days.monthly = "soon";
    bad.review_window_days.weekly = 10;
    delete bad.review_window_days.rationale;
    expect(validateSettings(bad)).toEqual([
      "auto_merge.on_words: list at least one word that switches automatic merging on",
      "review_window_days.monthly: must be a whole number of days",
      "review_window_days.weekly: not a cadence the registry uses",
      "review_window_days.rationale: say why (this is a choice)",
    ]);
  });

  it("the review window passed in is the one used", () => {
    expect(bumpDates({ cadence: "monthly" }, "2027-01-03", { monthly: 40 }).review_by).toBe(addDays("2027-01-03", 40));
  });
});

// Issue #103: an official series may merge by itself only when a value is inside its bounds,
// so every such series needs bounds, and what is on file must already satisfy them.
describe("bounds on official data series (tier A)", () => {
  const { params } = loadParams(resolve(root, "data"));
  const tierA = Object.entries(params).filter(([, p]) => p.tier === "A");
  const numbers = (v) => (typeof v === "number" ? [v] : Array.isArray(v) ? v.flatMap(numbers) : v && typeof v === "object" ? Object.values(v).flatMap(numbers) : []);

  it("every tier A number has a lowest and a highest believable value", () => {
    expect(tierA.length).toBeGreaterThan(0);
    const missing = tierA.filter(([, p]) => !p.bounds || typeof p.bounds.min !== "number" || typeof p.bounds.max !== "number").map(([id]) => id);
    expect(missing).toEqual([]);
  });

  it("every value on file is inside its own bounds", () => {
    const outside = [];
    for (const [id, p] of tierA) {
      for (const [date, value] of Object.entries(p.values)) {
        for (const n of numbers(value)) if (n < p.bounds.min || n > p.bounds.max) outside.push(`${id} ${date}: ${n}`);
      }
    }
    expect(outside).toEqual([]);
  });

  it("no step between two dated values on file is larger than the largest believable move", () => {
    const tooBig = [];
    for (const [id, p] of tierA) {
      const limit = p.bounds.max_change_pct;
      if (typeof limit !== "number") continue;
      const series = Object.entries(p.values).filter(([, v]) => typeof v === "number").sort(([a], [b]) => (a < b ? -1 : 1));
      for (let i = 1; i < series.length; i += 1) {
        const [, prev] = series[i - 1];
        const [date, now] = series[i];
        const pct = prev === 0 ? 0 : Math.abs((now - prev) / prev) * 100;
        if (pct > limit) tooBig.push(`${id} ${date}: ${pct.toFixed(1)}% > ${limit}%`);
      }
    }
    expect(tooBig).toEqual([]);
  });
});
