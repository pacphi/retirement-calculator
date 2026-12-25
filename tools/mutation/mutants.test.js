// @vitest-environment node
// Keeps the hand-written mutant list usable: every mutant must still find its text in the
// source file and must change it. This does NOT run the mutants (that takes minutes; see
// docs/mutation-check.md).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyMutant } from "./hand-mutants.mjs";
import { MUTANTS, TESTS } from "./mutants.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const read = (f) => readFileSync(resolve(root, f), "utf8");

describe("hand-written mutants", () => {
  it("each has a unique id, a file with tests, and a plain statement of the mistake", () => {
    expect(new Set(MUTANTS.map((m) => m.id)).size).toBe(MUTANTS.length);
    for (const m of MUTANTS) {
      expect(TESTS[m.file], m.id).toBeTruthy();
      expect(m.mistake.length, m.id).toBeGreaterThan(15);
    }
  });

  it("each still applies to the current source and changes it", () => {
    for (const m of MUTANTS) {
      const before = read(m.file);
      const after = applyMutant(before, m);
      expect(after, m.id).not.toBe(before);
      expect(after.includes(m.replace), m.id).toBe(true);
    }
  });

  it("every listed test file exists", () => {
    for (const files of Object.values(TESTS)) for (const f of files) expect(() => read(f), f).not.toThrow();
  });

  it("refuses a mutant whose text is missing or ambiguous", () => {
    expect(() => applyMutant("a b a", { id: "x", file: "f", find: "c", replace: "d" })).toThrow(/not in f/);
    expect(() => applyMutant("a b a", { id: "x", file: "f", find: "a", replace: "d" })).toThrow(/occurs 2 times/);
    expect(applyMutant("a b a", { id: "x", file: "f", find: "a", replace: "d", nth: 2 })).toBe("a b d");
    expect(() => applyMutant("a b a", { id: "x", file: "f", find: "a", replace: "d", nth: 3 })).toThrow(/nth is 3/);
  });
});
