import { describe, expect, it } from "vitest";
import {
  MAX_PROFILE_FILE_CHARS, MAX_PROFILE_NAME, PROFILE_FORMAT, PROFILE_FORMAT_VERSION, cleanProfileName, compareDataVersions,
  dataVersionNotice, makeProfileRecord, migrateProfile, parseProfileFile, plansEqual, profileFileName, readProfileRecord,
  sanitizePlan, serializeProfile,
} from "./profileFile.js";
import { makeExamplePlan } from "./builtin.js";
import { makeDefaultPlan } from "../defaultPlan.js";
import { BASE_YEAR, DATA_VERSION } from "../data/registry.js";

const SAVED_AT = "2026-12-25T00:00:00.000Z";
const record = (over = {}) => ({ ...makeProfileRecord({ name: "My plan", plan: makeExamplePlan(), savedAt: SAVED_AT, appVersion: "9.9.9" }), ...over });

describe("a profile record", () => {
  it("carries the format, the name, when it was saved, and the data it was made with", () => {
    const r = record();
    expect(r.format).toBe(PROFILE_FORMAT);
    expect(r.formatVersion).toBe(PROFILE_FORMAT_VERSION);
    expect(r.name).toBe("My plan");
    expect(r.savedAt).toBe(SAVED_AT); // passed in; the module never reads the clock
    expect(r.appVersion).toBe("9.9.9");
    expect(r.dataVersion).toBe(DATA_VERSION);
    expect(r.baseYear).toBe(BASE_YEAR);
    expect(Object.keys(r).sort()).toEqual(["appVersion", "baseYear", "dataVersion", "format", "formatVersion", "name", "plan", "savedAt"]);
  });

  it("survives a round trip through a file, for both built-in households", () => {
    for (const plan of [makeExamplePlan(), makeDefaultPlan()]) {
      const text = serializeProfile(makeProfileRecord({ name: "Round trip", plan, savedAt: SAVED_AT, appVersion: "1" }));
      const res = parseProfileFile(text);
      expect(res.ok).toBe(true);
      expect(res.warnings).toEqual([]);
      expect(plansEqual(res.profile.plan, plan)).toBe(true);
      expect(res.profile.name).toBe("Round trip");
      expect(res.profile.dataVersion).toBe(DATA_VERSION);
    }
  });

  it("keeps a user's edits, including rows they added and settings stored beside a mode", () => {
    const plan = makeExamplePlan();
    plan.savings = 250000;
    plan.properties = [{ id: "prop-1", label: "Cabin", place: "US -- national average", value: 200000, year: 2040, strategy: "sell", on: true }];
    plan.returnModel = { mode: "glidepath", equityPctNow: 70, equityPctAtRetire: 30 };
    plan.bucketSplit = { mode: "pct", deferredPct: 60, taxablePct: 30, rothPct: 10 };
    plan.retireHousing = { tenure: "own", homeValue: 300000 };
    const res = parseProfileFile(serializeProfile(makeProfileRecord({ name: "Edited", plan, savedAt: SAVED_AT, appVersion: "1" })));
    expect(res.ok).toBe(true);
    expect(res.warnings).toEqual([]);
    expect(plansEqual(res.profile.plan, plan)).toBe(true);
  });
});

describe("reading a file that is not a good profile", () => {
  it.each([
    ["", /empty/i],
    ["   ", /empty/i],
    ["{not json", /could not be read/i],
    ["[1,2,3]", /not a Nest & Next profile/i],
    [JSON.stringify({ format: "something-else", formatVersion: 1, plan: {} }), /not a Nest & Next profile/i],
    [JSON.stringify({ format: PROFILE_FORMAT, plan: {} }), /format version/i],
    [JSON.stringify({ format: PROFILE_FORMAT, formatVersion: PROFILE_FORMAT_VERSION + 1, plan: {} }), /newer version/i],
    [JSON.stringify({ format: PROFILE_FORMAT, formatVersion: 1, plan: "nope" }), /no plan/i],
  ])("refuses %j", (text, why) => {
    const res = parseProfileFile(text);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(why);
  });

  it("refuses a file too large to be a profile, before parsing it", () => {
    const res = parseProfileFile(" ".repeat(MAX_PROFILE_FILE_CHARS) + "{}");
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/too large/i) });
  });

  it("refuses anything that is not text", () => {
    expect(parseProfileFile(null).ok).toBe(false);
    expect(parseProfileFile({ format: PROFILE_FORMAT }).ok).toBe(false);
    expect(readProfileRecord("text").ok).toBe(false);
  });
});

describe("checking a plan from a file", () => {
  const example = makeExamplePlan();

  it("fills missing fields from the example and reports nothing for them", () => {
    const { plan, warnings } = sanitizePlan({ savings: 5 });
    expect(plan.savings).toBe(5);
    expect(plan.ageA).toBe(example.ageA);
    expect(plan.housing).toEqual(example.housing);
    expect(Object.keys(plan).sort()).toEqual(Object.keys(example).sort());
    expect(warnings).toEqual([]);
  });

  it("drops fields the app does not know", () => {
    const { plan } = sanitizePlan({ ...example, notAField: 1, onload: "alert(1)" });
    expect(plan).not.toHaveProperty("notAField");
    expect(plan).not.toHaveProperty("onload");
  });

  it("replaces a value of the wrong kind and says so", () => {
    const { plan, warnings } = sanitizePlan({ ...example, savings: { $gt: 1 }, properties: "all of them", housing: 7, incomeA: "lots", pensionOn: "yes" });
    expect(plan.savings).toBe(example.savings);
    expect(plan.properties).toEqual(example.properties);
    expect(plan.housing).toEqual(example.housing);
    expect(plan.incomeA).toBe(example.incomeA);
    expect(plan.pensionOn).toBe(example.pensionOn);
    expect(warnings).toHaveLength(5);
    for (const w of warnings) expect(w).toMatch(/example|usual/);
  });

  it("accepts an empty number box and a cleared field", () => {
    const { plan, warnings } = sanitizePlan({ ...example, contrib: "", savings: null });
    expect(plan.contrib).toBe("");
    expect(plan.savings).toBeNull();
    expect(warnings).toEqual([]);
  });

  it("replaces a choice that is not on the list (a place, a state, a pension type, a mode)", () => {
    const { plan, warnings } = sanitizePlan({
      ...example, retireLoc: "Atlantis", workLoc: "ZZ", stateCode: "ZZ", pensionType: "lottery", plan: 9,
      housing: { ...example.housing, tenure: "squat" }, returnModel: { mode: "moon" }, withdrawalOrder: ["roth", "roth", "roth"],
    });
    expect(plan.retireLoc).toBe(example.retireLoc);
    expect(plan.workLoc).toBe(example.workLoc);
    expect(plan.stateCode).toBeNull();
    expect(plan.pensionType).toBe(example.pensionType);
    expect(plan.plan).toBe(example.plan);
    expect(plan.housing.tenure).toBe("rent");
    expect(plan.returnModel.mode).toBe(example.returnModel.mode);
    expect(plan.withdrawalOrder).toEqual(example.withdrawalOrder);
    expect(warnings).toHaveLength(8);
  });

  it("keeps a valid choice", () => {
    const { plan, warnings } = sanitizePlan({ ...example, retireLoc: "Portugal", stateCode: "TX", withdrawalOrder: ["roth", "taxable", "deferred"] });
    expect(plan.retireLoc).toBe("Portugal");
    expect(plan.stateCode).toBe("TX");
    expect(plan.withdrawalOrder).toEqual(["roth", "taxable", "deferred"]);
    expect(warnings).toEqual([]);
  });

  it("keeps only readable rows in a list, and gives a row an id if it has none", () => {
    const { plan, warnings } = sanitizePlan({ ...example, events: [{ label: "Roof", on: true, year: 2030, amount: 9000 }, "junk", 7] });
    expect(plan.events).toHaveLength(1);
    expect(plan.events[0]).toMatchObject({ label: "Roof", amount: 9000 });
    expect(plan.events[0].id).toBe("imported-events-0");
    expect(warnings.join(" ")).toMatch(/left out/);
  });

  it("never copies keys that could change how objects behave", () => {
    const hostile = JSON.parse('{"__proto__":{"polluted":true},"travel":{"__proto__":{"polluted":true},"constructor":{"x":1},"on":true},"housing":{"prototype":1}}');
    const { plan } = sanitizePlan(hostile);
    expect({}.polluted).toBeUndefined();
    expect(Object.hasOwn(plan, "__proto__")).toBe(false);
    expect(Object.hasOwn(plan.travel, "constructor")).toBe(false);
    expect(Object.hasOwn(plan.housing, "prototype")).toBe(false);
    expect(plan.travel.on).toBe(true);
  });

  it("holds only plain data: no huge strings, no numbers that are not numbers", () => {
    const { plan } = sanitizePlan({ ...example, properties: [{ id: "p", label: "x".repeat(5000), value: 1 }], afc: "y".repeat(5000) });
    expect(plan.properties[0].label.length).toBe(2000);
    expect(plan.afc.length).toBe(2000);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
  });

  it("does not change the plan it was given", () => {
    const before = JSON.stringify(example);
    sanitizePlan(example);
    expect(JSON.stringify(example)).toBe(before);
  });

  it("returns the example when handed something that is not a plan at all", () => {
    for (const junk of [null, 7, "plan", [1, 2]]) {
      expect(plansEqual(sanitizePlan(junk).plan, example)).toBe(true);
    }
  });
});

describe("older and newer profiles", () => {
  it("brings a record up to the current format", () => {
    const r = migrateProfile({ format: PROFILE_FORMAT, formatVersion: 1, plan: {} });
    expect(r.formatVersion).toBe(PROFILE_FORMAT_VERSION);
  });

  it("reads a profile saved before a field existed, filling the new field from the example", () => {
    const old = record();
    delete old.plan.annualFee;
    delete old.plan.contribGrowth;
    const res = readProfileRecord(old);
    expect(res.ok).toBe(true);
    expect(res.profile.plan.annualFee).toBeNull();
    expect(res.profile.plan.contribGrowth).toBe("prices");
  });

  it("compares data versions by number, not by text", () => {
    expect(compareDataVersions("2026.3", "2026.3")).toBe(0);
    expect(compareDataVersions("2026.3", "2026.10")).toBe(-1);
    expect(compareDataVersions("2027.1", "2026.10")).toBe(1);
    expect(compareDataVersions("soon", "2026.1")).toBeNull();
  });

  it("says so, in one plain sentence, when a profile was saved with older data", () => {
    expect(dataVersionNotice("2026.3", "2026.3")).toBeNull();
    expect(dataVersionNotice("", "2026.3")).toBeNull();
    expect(dataVersionNotice("2026.1", "2026.3")).toBe(
      "Saved with data version 2026.1; the numbers behind the plan have been updated since. Your answers are unchanged; results may differ.",
    );
    expect(dataVersionNotice("2027.1", "2026.3")).toMatch(/newer than this app's \(2026\.3\)/);
    expect(dataVersionNotice("2026.2")).toMatch(/Saved with data version 2026\.2/); // against the app's own data
  });

  it("keeps the saved data version on the record it reads, and never touches the answers", () => {
    const res = readProfileRecord(record({ dataVersion: "2026.1" }));
    expect(res.profile.dataVersion).toBe("2026.1");
    expect(plansEqual(res.profile.plan, makeExamplePlan())).toBe(true);
  });
});

describe("names", () => {
  it("trims, squeezes spaces, strips control characters and caps the length", () => {
    expect(cleanProfileName("  My   plan \n")).toBe("My plan");
    expect(cleanProfileName("a\u0000b")).toBe("a b");
    expect(cleanProfileName("x".repeat(200))).toHaveLength(MAX_PROFILE_NAME);
    expect(cleanProfileName(null)).toBe("");
  });
  it("gives an imported profile a name when the file has none", () => {
    expect(readProfileRecord(record({ name: "" })).profile.name).toBe("Imported profile");
    expect(readProfileRecord(record({ name: 42 })).profile.name).toBe("42");
  });
  it("builds a safe file name", () => {
    expect(profileFileName("My plan: 2027 / final!")).toBe("nest-and-next-my-plan-2027-final.json");
    expect(profileFileName("../../etc")).toBe("nest-and-next-etc.json");
    expect(profileFileName("")).toBe("nest-and-next-profile.json");
  });
});

describe("plansEqual", () => {
  it("ignores field order and notices any changed answer", () => {
    const a = makeExamplePlan();
    const b = Object.fromEntries(Object.entries(makeExamplePlan()).reverse());
    expect(plansEqual(a, b)).toBe(true);
    b.housing = { ...b.housing, rent: b.housing.rent + 1 };
    expect(plansEqual(a, b)).toBe(false);
  });
});
