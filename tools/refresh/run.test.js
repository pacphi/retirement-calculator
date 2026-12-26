// @vitest-environment node
// End-to-end tests of the runner on a throwaway data folder. Everything here is SYNTHETIC:
// the source, the parameters, the "job" and its responses are made up to exercise the rules.
// They are not evidence that any real service works (see jobs/jobs.test.js for that).
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildRegistry } from "../registry/lib.mjs";
import { refresh } from "./run.mjs";

const TODAY = "2027-02-01";
const PARAMS = `# Synthetic parameters for the runner tests.


synthetic.rate:
  label: Synthetic rate
  unit: percent
  tier: A
  confidence: official
  indexation: n/a
  cadence: monthly
  next_expected: null
  review_by: 2027-03-01
  last_verified: 2026-12-02
  source:
    id: synthetic.api
  bounds: {min: 0, max: 10, max_change_pct: 50, basis: judgment, why: "Synthetic bounds, chosen for this test only."}
  values:
    2026-12-01: 2

synthetic.law:
  label: Synthetic limit set by law
  unit: USD
  tier: B
  confidence: law
  indexation: cpi
  cadence: yearly
  next_expected: 2026-11-15
  review_by: 2026-12-31
  last_verified: 2026-01-05
  source:
    id: synthetic.api
  values:
    2026-01-01: 1000
`;
const source = (over = "") => `id: synthetic.api
publisher: Synthetic Publisher
name: Synthetic API
kind: api
url: https://example.org/synthetic
docs: https://example.org/synthetic/docs
endpoint: https://example.org/synthetic/api
auth:
  type: none
  env: null
  renewal: null
limits: null
terms: Synthetic.
attribution: null
tier: A
cadence: monthly
release_timing: Synthetic.
job: tools/refresh/jobs/synthetic.mjs
job_status: untested
status: documented
checked: null
checked_how: Synthetic record for tests.
prompt: Synthetic.
${over}`;
const META = '# Data release.\ndata_version: "2026.1"\nbase_year: 2026\nreleased: "2026-12-25"\n';
const ev = { url: "https://example.org/synthetic/api", retrieved: TODAY, excerpt: "synthetic" };

let root;
const read = (rel) => readFileSync(join(root, rel), "utf8");
const setup = (src = source()) => {
  root = mkdtempSync(join(tmpdir(), "refresh-test-"));
  mkdirSync(join(root, "data", "params"), { recursive: true });
  mkdirSync(join(root, "data", "sources"), { recursive: true });
  writeFileSync(join(root, "data", "meta.yaml"), META);
  writeFileSync(join(root, "data", "params", "synthetic.yaml"), PARAMS);
  writeFileSync(join(root, "data", "sources", "synthetic.api.yaml"), src);
};
const run = (proposals, extra = {}) => refresh({
  root, today: TODAY, fetchImpl: async () => { throw new Error("the synthetic job does not use the network"); }, env: {},
  loadJob: async () => ({ source: "synthetic.api", fetchLatest: typeof proposals === "function" ? proposals : async () => proposals }),
  ...extra,
});

beforeEach(() => setup());
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("refresh runner", () => {
  it("writes an accepted value, bumps the version, logs it, and leaves a valid registry", async () => {
    const r = await run([{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5, evidence: ev }]);
    expect(r).toMatchObject({ changed: true, auto: true, version: "2026.2" });
    expect(read("data/params/synthetic.yaml")).toContain("    2026-12-01: 2\n    2027-01-01: 2.5\n");
    expect(read("data/meta.yaml")).toContain('data_version: "2026.2"');
    expect(read("data/CHANGELOG.md")).toContain("| Synthetic rate<br>`synthetic.rate` | new value | `2` | `2.5` | 2027-01-01 | `synthetic.api` |");
    const built = buildRegistry(join(root, "data"));
    expect(built.dataVersion).toBe("2026.2");
    expect(built.params["synthetic.rate"].values.at(-1)).toEqual(["2027-01-01", 2.5]);
    expect(built.params["synthetic.rate"].lastVerified).toBe(TODAY);
  });

  it("keeps a snapshot of the release it replaces and of the new one, and says how the change may merge", async () => {
    const r = await run([{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5, evidence: ev }]);
    const before = JSON.parse(read("data/releases/2026.1.json"));
    const after = JSON.parse(read("data/releases/2026.2.json"));
    expect(before.params["synthetic.rate"].values).toEqual([["2026-12-01", 2]]);
    expect(after.params["synthetic.rate"].values).toEqual([["2026-12-01", 2], ["2027-01-01", 2.5]]);
    expect(after.dataVersion).toBe("2026.2");
    // A newest value of a tier A series, inside its bounds. Nobody has switched automatic
    // merging on, so it waits for a person, and the note says it would otherwise qualify.
    expect(r.plan).toMatchObject({ mode: "review", label: "data:review", eligible: true });
    // With the switch on, the same change may merge by itself.
    rmSync(root, { recursive: true, force: true });
    setup();
    const on = await run([{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5, evidence: ev }], { autoMergeSwitch: "on" });
    expect(on.plan).toMatchObject({ mode: "auto", label: "data:auto" });
  });

  it("never overwrites a snapshot of the outgoing release that is already on file", async () => {
    mkdirSync(join(root, "data", "releases"), { recursive: true });
    writeFileSync(join(root, "data", "releases", "2026.1.json"), '{"kept":true}\n');
    await run([{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5, evidence: ev }]);
    expect(read("data/releases/2026.1.json")).toBe('{"kept":true}\n');
    expect(existsSync(join(root, "data", "releases", "2026.2.json"))).toBe(true);
  });

  it("a tier B change is written for review but is never auto-mergeable", async () => {
    const r = await run([{ paramId: "synthetic.law", effective: "2027-01-01", value: 1030, evidence: ev }]);
    expect(r).toMatchObject({ changed: true, auto: false });
    expect(r.plan).toMatchObject({ mode: "review", label: "data:review" });
    expect(r.report).toContain("**needs a person**");
  });

  it("a failed fetch changes nothing", async () => {
    const before = [read("data/params/synthetic.yaml"), read("data/meta.yaml")];
    const r = await run(async () => { throw new Error("HTTP 503 from the synthetic service"); });
    expect(r).toMatchObject({ changed: false, auto: false, version: null });
    expect(r.jobs[0]).toMatchObject({ status: "failed", message: "HTTP 503 from the synthetic service" });
    expect([read("data/params/synthetic.yaml"), read("data/meta.yaml")]).toEqual(before);
    expect(existsSync(join(root, "data", "CHANGELOG.md"))).toBe(false);
    expect(r.report).toContain("A failed or skipped job changes nothing.");
  });

  it("a value that fails a check is rejected and nothing is written for it", async () => {
    const before = read("data/params/synthetic.yaml");
    // One run per bad value: a job that gives two different values for one figure in the same
    // run is stopped as a whole (see hardening.test.js), which is a different rule.
    const cases = [
      [{ paramId: "synthetic.rate", effective: "2027-01-01", value: 40, evidence: ev }, /above bounds\.max 10/],      // above max
      [{ paramId: "synthetic.rate", effective: "2027-01-01", value: 3.5, evidence: ev }, /moved 75\.0% from 2/],      // +75% in one step
      [{ paramId: "synthetic.unknown", effective: "2027-01-01", value: 1, evidence: ev }, /unknown parameter "synthetic.unknown"/], // not in the registry
      [{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5 }, /evidence is required/],                    // no evidence
    ];
    for (const [bad, message] of cases) {
      const r = await run([bad]);
      expect(r.changed).toBe(false);
      expect(read("data/params/synthetic.yaml")).toBe(before);
      expect(r.report).toMatch(message);
    }
    // Good and bad values for different figures in one run: the bad one is dropped, the run goes on.
    const mixed = await run([
      { paramId: "synthetic.unknown", effective: "2027-01-01", value: 1, evidence: ev },
      { paramId: "synthetic.rate", effective: "2027-01-01", value: 40, evidence: ev },
    ]);
    expect(mixed.jobs[0].status).toBe("ok");
    expect(mixed.changed).toBe(false);
  });

  it("an unchanged value only moves the verification dates: no version bump, no log entry", async () => {
    const r = await run([{ paramId: "synthetic.rate", effective: "2026-12-01", value: 2, evidence: ev }]);
    expect(r).toMatchObject({ changed: false, version: null });
    expect(read("data/params/synthetic.yaml")).toContain("  last_verified: 2027-02-01\n");
    expect(read("data/meta.yaml")).toBe(META);
    expect(existsSync(join(root, "data", "CHANGELOG.md"))).toBe(false);
  });

  it("a dry run reports the change and writes nothing", async () => {
    const before = [read("data/params/synthetic.yaml"), read("data/meta.yaml")];
    const r = await run([{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5, evidence: ev }], { dryRun: true });
    expect(r.report).toContain("dry run: nothing was written");
    expect(r.report).toContain("`2.5`");
    expect([read("data/params/synthetic.yaml"), read("data/meta.yaml")]).toEqual(before);
  });

  it("skips a keyed source when its secret is not set, and says which secret", async () => {
    rmSync(root, { recursive: true, force: true });
    setup(source().replace("  type: none\n  env: null", "  type: api-key\n  env: SYNTHETIC_API_KEY")
      .replace("limits: null", "signup:\n  url: https://example.org/synthetic/signup\n  priority: later\n  steps: null\n  unlocks: Synthetic.\n  read_from: Synthetic.\nlimits: null"));
    const r = await run([{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5, evidence: ev }]);
    expect(r.jobs[0]).toMatchObject({ status: "skipped", message: "no key configured (set the SYNTHETIC_API_KEY secret)" });
    expect(r.changed).toBe(false);
    const withKey = await run([{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5, evidence: ev }], { env: { SYNTHETIC_API_KEY: "synthetic" } });
    expect(withKey.changed).toBe(true);
  });

  it("refuses a job file that claims to serve a different source", async () => {
    const r = await refresh({ root, today: TODAY, fetchImpl: null, env: {}, loadJob: async () => ({ source: "other.api", fetchLatest: async () => [] }) });
    expect(r.jobs[0]).toMatchObject({ status: "failed", message: 'job file says it serves "other.api"' });
  });

  it("passes the source record, clock and fetch to the job, and can run one source by id", async () => {
    let seen;
    await run(async (args) => { seen = args; return []; }, { only: "synthetic.api" });
    expect(seen.source.endpoint).toBe("https://example.org/synthetic/api");
    expect(seen.today).toBe(TODAY);
    expect(typeof seen.fetch).toBe("function");
    await expect(run([], { only: "no.such.source" })).rejects.toThrow(/has no job/);
  });
});
