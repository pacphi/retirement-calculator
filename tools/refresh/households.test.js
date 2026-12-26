// @vitest-environment node
// The impact report's sample households (data/sample-households.yaml): each is one of the
// app's built-in profiles or a named variation of one.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { BUILTIN_PROFILES, builtinProfile } from "../../src/profiles/builtin.js";
import { planFor, validateHouseholds } from "./households.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const list = YAML.parse(readFileSync(resolve(root, "data", "sample-households.yaml"), "utf8"));
const fake = (id) => (id === "base" ? { make: () => ({ ageA: 50, ageB: 48, stopB: 67, status: "married" }) } : null);

describe("planFor: a built-in profile with named changes", () => {
  it("applies the changes and leaves every other field as the profile has it", () => {
    expect(planFor({ profile: "base", changes: { status: "single" } }, fake)).toEqual({ ageA: 50, ageB: 48, stopB: 67, status: "single" });
    expect(planFor({ profile: "base" }, fake)).toEqual({ ageA: 50, ageB: 48, stopB: 67, status: "married" });
  });
  it('copies another field of the profile for a value written "=field"', () => {
    expect(planFor({ profile: "base", changes: { stopB: "=ageB" } }, fake).stopB).toBe(48);
  });
  it("refuses a profile that is not built in, a field the plan does not have, and a copy from nowhere", () => {
    expect(() => planFor({ profile: "nobody" }, fake)).toThrow(/"nobody" is not a built-in profile/);
    expect(() => planFor({ profile: "base", changes: { stopBB: 60 } }, fake)).toThrow(/"stopBB" is not a field of the plan/);
    expect(() => planFor({ profile: "base", changes: { stopB: "=ageC" } }, fake)).toThrow(/"ageC" is not a field of the plan/);
  });
});

describe("validateHouseholds", () => {
  const ok = { id: "one", label: "A household to test with", profile: "base", changes: {}, shows: "what kind of data moves it" };
  it("accepts a good list and names each problem in plain words", () => {
    expect(validateHouseholds([ok], fake)).toEqual([]);
    expect(validateHouseholds([], fake)).toEqual(["the file must be a list of households"]);
    const problems = validateHouseholds([ok, { ...ok }, { ...ok, id: "Two Words", label: "short", shows: "", plan: {}, changes: { nope: 1 } }], fake).join("\n");
    expect(problems).toMatch(/household 2 \(one\): id is used twice/);
    expect(problems).toMatch(/id must be lower-case words joined by hyphens/);
    expect(problems).toMatch(/label must say who this is/);
    expect(problems).toMatch(/shows must say what kind of data moves it/);
    expect(problems).toMatch(/"plan" is not a known field/);
    expect(problems).toMatch(/"nope" is not a field of the plan/);
  });
});

describe("the sample households on file", () => {
  it("are valid: built-in profiles, real plan fields, unique ids", () => {
    expect(validateHouseholds(list, builtinProfile)).toEqual([]);
  });
  it("include each built-in profile unchanged, under its own id", () => {
    for (const p of BUILTIN_PROFILES) {
      const h = list.find((x) => x.id === p.id);
      expect(h, p.id).toBeTruthy();
      expect(h.profile).toBe(p.id);
      expect(h.changes ?? {}).toEqual({});
      expect(planFor(h, builtinProfile)).toEqual(p.make());
    }
  });
  it("every other household is a variation that really differs from its profile", () => {
    for (const h of list.filter((x) => Object.keys(x.changes ?? {}).length)) {
      expect(planFor(h, builtinProfile), h.id).not.toEqual(builtinProfile(h.profile).make());
    }
    expect(list.length).toBeGreaterThanOrEqual(5);
  });
});
