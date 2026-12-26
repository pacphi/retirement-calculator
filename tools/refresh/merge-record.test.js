// @vitest-environment node
// The rule for automatic merging, the per-job secret scoping, and fixture recording.
// Everything here is SYNTHETIC: made-up jobs, keys and responses that exercise the rules.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { envFor, fillProbe, mergePlan, recordingExt, redact, REDACTED } from "./lib.mjs";
import { recordFixtures, refresh } from "./run.mjs";

const result = (action, { tier = "A", auto = action !== "reject" } = {}) => ({ tier, decision: { action, auto, reasons: [] }, proposal: { paramId: "synthetic.x" } });
const job = (results, status = "ok") => ({ sourceId: "synthetic.api", status, results });

describe("mergePlan: when a refresh pull request may merge by itself", () => {
  const ON = { switchValue: "on" };
  it("auto: switched on, only newest values of tier A series, every check passed", () => {
    const plan = mergePlan([job([result("add"), result("confirm")])], ON);
    expect(plan).toMatchObject({ mode: "auto", label: "data:auto", reasons: [] });
    expect(plan.note).toMatch(/merges by itself once its checks pass/);
    expect(plan.note).toMatch(/DATA_AUTO_MERGE/);
  });
  it("auto: only verification dates moved on tier A series", () => {
    expect(mergePlan([job([result("confirm")])], ON).note).toMatch(/^No value changed; only verification dates moved/);
  });
  it("review: anything in tier B, C or D, even an unchanged value whose dates moved", () => {
    for (const tier of ["B", "C", "D"]) {
      expect(mergePlan([job([result("add", { tier, auto: false })])], ON)).toMatchObject({ mode: "review", label: "data:review" });
      expect(mergePlan([job([result("add"), result("confirm", { tier })])], ON).mode).toBe("review");
    }
  });
  it("review: a revision of a value on file, or a back-filled older date", () => {
    expect(mergePlan([job([result("revise", { auto: false })])], ON).reasons.join()).toMatch(/already on file would be revised/);
    expect(mergePlan([job([result("add", { auto: false })])], ON).reasons.join()).toMatch(/older than the newest on file/);
  });
  it("review: a rejected value (bounds, size of move) or a failed job, even beside good changes", () => {
    expect(mergePlan([job([result("add"), result("reject")])], ON).reasons.join()).toMatch(/failed a check/);
    expect(mergePlan([job([result("add")]), job([], "failed")], ON).reasons.join()).toMatch(/1 fetch job failed/);
  });
  it("review by default: automatic merging is off until the switch says on", () => {
    // Not set, empty, misspelled, or an explicit off: a person reviews. This is the state of a
    // new repository, a fork, and a repository whose variable was deleted.
    for (const v of [undefined, null, "", "  ", "off", "OFF", "false", "0", "no", "maybe", "enabled", "onn"]) {
      const plan = v === undefined ? mergePlan([job([result("add")])]) : mergePlan([job([result("add")])], { switchValue: v });
      expect(plan.mode, String(v)).toBe("review");
      expect(plan.label).toBe("data:review");
      expect(plan.eligible).toBe(true);
      expect(plan.reasons.join()).toMatch(/not switched on/);
      expect(plan.note).toMatch(/set the repository variable DATA_AUTO_MERGE to on/);
    }
  });
  it("auto: only the listed words switch it on, in any letter case", () => {
    for (const v of ["on", "ON", " On ", "true", "1", "yes"]) expect(mergePlan([job([result("add")])], { switchValue: v }).mode, v).toBe("auto");
    expect(mergePlan([job([result("add")])], { switchValue: "go", onWords: ["go"] }).mode).toBe("auto");
    expect(mergePlan([job([result("add")])], { switchValue: "on", onWords: ["go"] }).mode).toBe("review");
  });
  it("the switch never overrides a real reason: a held change is not called eligible", () => {
    const plan = mergePlan([job([result("add"), result("reject")])], ON);
    expect(plan.mode).toBe("review");
    expect(plan.eligible).toBeUndefined();
  });
  it("none: nothing was touched", () => {
    expect(mergePlan([job([]), job([], "skipped")], ON)).toMatchObject({ mode: "none", label: null });
    expect(mergePlan([job([result("reject")])], ON).mode).toBe("none");
  });
});

describe("envFor: a job sees only its own secret", () => {
  const env = { BLS_API_KEY: "made-up-1", BEA_API_KEY: "made-up-2", HOME: "/home/x" };
  it("passes the one name the source record declares and nothing else", () => {
    expect(envFor({ auth: { type: "api-key", env: "BLS_API_KEY" } }, env)).toEqual({ BLS_API_KEY: "made-up-1" });
    expect(envFor({ auth: { type: "none", env: null } }, env)).toEqual({});
    expect(envFor({ auth: { type: "token", env: "HUD_API_TOKEN" } }, env)).toEqual({});
  });
});

describe("probes and redaction", () => {
  it("puts the key where the probe says and takes it out again before saving", () => {
    const filled = fillProbe({ method: "POST", url: "https://example.org/api?key={KEY}", headers: { Authorization: "Bearer {KEY}", Accept: "application/json" }, body: '{"k":"{KEY}"}' }, "made up/key");
    expect(filled).toEqual({ method: "POST", url: "https://example.org/api?key=made up/key", headers: { Authorization: "Bearer made up/key", Accept: "application/json" }, body: '{"k":"made up/key"}' });
    expect(redact(`${filled.url} ${encodeURIComponent("made up/key")}`, "made up/key")).toBe(`https://example.org/api?key=${REDACTED} ${REDACTED}`);
    expect(redact("nothing to hide", "")).toBe("nothing to hide");
    expect(fillProbe({ method: "GET", url: "https://example.org/x", body: null }, "k").body).toBeUndefined();
  });
  it("names a recording by what it holds", () => {
    expect(recordingExt("application/json; charset=utf-8", "")).toBe("json");
    expect(recordingExt("application/xml", "")).toBe("xml");
    expect(recordingExt(null, ' {"a":1}')).toBe("json");
    expect(recordingExt(null, "<feed/>")).toBe("xml");
    expect(recordingExt("text/plain", "hello")).toBe("txt");
  });
});

const SOURCE = `id: synthetic.keyed
publisher: Synthetic Publisher
name: Synthetic keyed API
kind: api
url: https://example.org/synthetic
docs: https://example.org/synthetic/docs
endpoint: https://example.org/synthetic/api
auth:
  type: api-key
  env: SYNTHETIC_KEY
  renewal: null
tier: A
cadence: monthly
job: null
probes:
  - name: list
    method: GET
    url: https://example.org/synthetic/api/list?key={KEY}
    headers:
      Accept: application/json
    body: null
    read_from: Synthetic.
  - name: detail
    method: POST
    url: https://example.org/synthetic/api/detail
    headers: {}
    body: '{"key":"{KEY}"}'
    read_from: Synthetic.
status: documented
`;
const KEY = "made-up-key-9f8e7d";

describe("recordFixtures (synthetic service)", () => {
  let root;
  const setup = () => {
    root = mkdtempSync(join(tmpdir(), "record-test-"));
    mkdirSync(join(root, "data", "sources"), { recursive: true });
    writeFileSync(join(root, "data", "sources", "synthetic.keyed.yaml"), SOURCE);
  };
  afterEach(() => root && rmSync(root, { recursive: true, force: true }));
  const fixtures = () => (existsSync(join(root, "tools", "refresh", "fixtures")) ? readdirSync(join(root, "tools", "refresh", "fixtures")).sort() : []);

  it("sends the documented requests with the key and saves the responses without it", async () => {
    setup();
    const seen = [];
    const fetchImpl = async (url, init) => {
      seen.push({ url, init });
      // The synthetic service echoes the key back, the worst case for a recording.
      return { ok: true, status: 200, headers: { get: () => "application/json" }, text: async () => JSON.stringify({ echo: url.includes(KEY) ? KEY : init.body, rows: [1, 2] }) };
    };
    const out = await recordFixtures({ root, sourceId: "synthetic.keyed", today: "2027-02-01", fetchImpl, env: { SYNTHETIC_KEY: KEY } });
    expect(seen[0].url).toBe(`https://example.org/synthetic/api/list?key=${KEY}`);
    expect(seen[1].init).toMatchObject({ method: "POST", body: `{"key":"${KEY}"}` });
    expect(out.map((o) => o.saved)).toEqual(["tools/refresh/fixtures/synthetic.keyed.list.recorded.json", "tools/refresh/fixtures/synthetic.keyed.detail.recorded.json"]);
    expect(fixtures()).toHaveLength(4);
    for (const f of fixtures()) expect(readFileSync(join(root, "tools", "refresh", "fixtures", f), "utf8"), f).not.toContain(KEY);
    const meta = JSON.parse(readFileSync(join(root, "tools", "refresh", "fixtures", "synthetic.keyed.list.recorded.json.meta.json"), "utf8"));
    expect(meta).toMatchObject({ source: "synthetic.keyed", probe: "list", url: `https://example.org/synthetic/api/list?key=${REDACTED}`, status: 200, retrieved: "2027-02-01" });
    expect(JSON.stringify(out)).not.toContain(KEY);
  });
  it("saves nothing for an error response, and reports it without the key", async () => {
    setup();
    const fetchImpl = async () => ({ ok: false, status: 403, headers: { get: () => "text/plain" }, text: async () => `key ${KEY} is not active` });
    const out = await recordFixtures({ root, sourceId: "synthetic.keyed", today: "2027-02-01", fetchImpl, env: { SYNTHETIC_KEY: KEY } });
    expect(fixtures()).toEqual([]);
    expect(out[0]).toMatchObject({ status: 403, saved: null });
    expect(out[0].message).toContain(`key ${REDACTED} is not active`);
  });
  it("does not call anything without the key, or for a source with no documented request", async () => {
    setup();
    let called = 0;
    const fetchImpl = async () => { called++; };
    await expect(recordFixtures({ root, sourceId: "synthetic.keyed", today: "2027-02-01", fetchImpl, env: {} })).rejects.toThrow(/no SYNTHETIC_KEY found/);
    writeFileSync(join(root, "data", "sources", "synthetic.keyed.yaml"), SOURCE.replace(/probes:[\s\S]*?status:/, "status:"));
    await expect(recordFixtures({ root, sourceId: "synthetic.keyed", today: "2027-02-01", fetchImpl, env: { SYNTHETIC_KEY: KEY } })).rejects.toThrow(/has no probes/);
    await expect(recordFixtures({ root, sourceId: "nope", today: "2027-02-01", fetchImpl, env: {} })).rejects.toThrow(/no source "nope"/);
    expect(called).toBe(0);
  });
});

describe("the runner hands a job only its own secret (synthetic)", () => {
  let root;
  afterEach(() => root && rmSync(root, { recursive: true, force: true }));
  it("other secrets in the environment never reach the job", async () => {
    root = mkdtempSync(join(tmpdir(), "scope-test-"));
    mkdirSync(join(root, "data", "params"), { recursive: true });
    mkdirSync(join(root, "data", "sources"), { recursive: true });
    writeFileSync(join(root, "data", "meta.yaml"), 'data_version: "2026.1"\nbase_year: 2026\nreleased: "2026-12-25"\n');
    writeFileSync(join(root, "data", "sources", "synthetic.keyed.yaml"), SOURCE.replace("job: null", "job: tools/refresh/jobs/synthetic.mjs\njob_status: untested"));
    let got = null;
    const r = await refresh({
      root, today: "2027-02-01", fetchImpl: async () => { throw new Error("not used"); },
      env: { SYNTHETIC_KEY: KEY, OTHER_KEY: "another-made-up", PATH: "/usr/bin" },
      loadJob: async () => ({ source: "synthetic.keyed", fetchLatest: async ({ env }) => { got = env; return []; } }),
    });
    expect(got).toEqual({ SYNTHETIC_KEY: KEY });
    expect(r.plan.mode).toBe("none");
  });
});
