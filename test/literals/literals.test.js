// @vitest-environment node
// Keeps new rule figures out of the engine's code (issue #111). A number that is a law, a plan
// rule, an official figure or a choice belongs in the registry (data/params), where it has a
// source or a rationale and a review date. This test fails when src/finance gains a number that
// is not already on the allow-list.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { literalCounts, literalsIn, STRUCTURAL } from "./scan.js";

const root = resolve(import.meta.dirname, "..", "..");
const allowed = JSON.parse(readFileSync(resolve(import.meta.dirname, "allowed.json"), "utf8"));
const now = literalCounts(resolve(root, "src", "finance"));

describe("numbers written in the engine's code", () => {
  it("no file has a number that is not on the allow-list, or more of one than the list allows", () => {
    const added = [];
    for (const [file, tally] of Object.entries(now)) {
      for (const [number, count] of Object.entries(tally)) {
        const ok = allowed[file]?.[number] ?? 0;
        if (count > ok) added.push(`src/finance/${file}: ${number} appears ${count} time(s), the list allows ${ok}`);
      }
    }
    expect(added, [
      "A new number was written in src/finance.",
      "If it is a law, a plan rule, an official figure or a choice: put it in the registry (data/README.md) and read it with param().",
      "If it must wait for a registry record: name it in src/finance/ruleConstants.js and add it to docs/constants-in-code.md.",
      "If it is plain arithmetic (a loop limit, a rounding step): run `node test/literals/write-allowed.mjs` and say why in the commit.",
    ].join("\n")).toEqual([]);
  });

  it("the allow-list holds nothing the code no longer has (so it cannot hide a number that comes back)", () => {
    const stale = [];
    for (const [file, tally] of Object.entries(allowed)) {
      for (const [number, count] of Object.entries(tally)) {
        const have = now[file]?.[number] ?? 0;
        if (have < count) stale.push(`src/finance/${file}: ${number} is allowed ${count} time(s) but appears ${have}`);
      }
    }
    expect(stale, "A number left the code. Run `node test/literals/write-allowed.mjs` to tighten the list.").toEqual([]);
  });

  it("the scanner reads code, not comments or text", () => {
    const hits = literalsIn([
      "const a = 0.85 * x; // 42 is only a comment",
      "/* 77 in a block",
      "   88 still in the block */ const b = 65;",
      'const c = "age 62 with 5 years";',
      "const d = `${y} of 30`;",
      "const e = x1 + y2 + list[0] + 12 * 100;",
      "const f = 1e-9 + 3;",
    ].join("\n"));
    expect(hits.map((h) => [h.line, h.numbers])).toEqual([[1, ["0.85"]], [3, ["65"]], [7, ["1e-9", "3"]]]);
    expect([...STRUCTURAL]).toEqual(["0", "1", "2", "12", "100"]);
  });
});
