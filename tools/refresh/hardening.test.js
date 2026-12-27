// @vitest-environment node
// Runner, network and page-watch behaviour added before the first real run (issues 79, 82, 90).
// Everything here is SYNTHETIC: made-up sources, parameters, jobs, pages and keys that exercise
// the rules. None of it is evidence that a real service works.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import YAML from "yaml";
import { validateRecord, validateSource } from "../registry/lib.mjs";
import { conflictingProposals, secondSourceCheck } from "./lib.mjs";
import { politeFetch } from "./net.mjs";
import { refresh } from "./run.mjs";
import { DEFAULT_NETWORK, DEFAULT_WATCH, loadSettings, validateSettings, SETTINGS_FILE } from "./settings.mjs";
import { looksBlocked, movedTo, readPage, watch, watchReport } from "./watch.mjs";

const repo = resolve(import.meta.dirname, "..", "..");
const TODAY = "2027-02-01";
const ev = { url: "https://example.org/synthetic/api", retrieved: TODAY, excerpt: "synthetic" };
const ev2 = { url: "https://example.org/second/api", retrieved: TODAY, excerpt: "synthetic second reading" };

const PARAMS = (extra = "") => `synthetic.rate:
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
${extra}  bounds: {min: 0, max: 10, max_change_pct: 50, basis: judgment, why: "Synthetic bounds, chosen for this test only."}
  values:
    2026-12-01: 2
`;
const SOURCE = ({ id = "synthetic.api", auth = "  type: none\n  env: null", extra = "" } = {}) => `id: ${id}
publisher: Synthetic Publisher
name: Synthetic API
kind: api
url: https://example.org/synthetic
docs: https://example.org/synthetic/docs
endpoint: https://example.org/synthetic/api
auth:
${auth}
  renewal: null
limits: null
terms: Synthetic.
attribution: null
tier: A
cadence: monthly
release_timing: Synthetic.
job: ${id === "synthetic.api" ? "tools/refresh/jobs/synthetic.mjs" : "null"}
${id === "synthetic.api" ? "job_status: untested\n" : ""}status: documented
checked: null
checked_how: Synthetic record for tests.
prompt: Synthetic.
${extra}`;
const SIGNUP = "signup:\n  url: https://example.org/synthetic/signup\n  priority: later\n  steps: null\n  unlocks: Synthetic.\n  read_from: Synthetic.\n";
const CROSS = "cross_check:\n  what: the synthetic second table\n  url: https://example.org/second\n  source: synthetic.second\n";

let root;
const read = (rel) => readFileSync(join(root, rel), "utf8");
const setup = ({ params = PARAMS(), source = SOURCE(), second = false } = {}) => {
  root = mkdtempSync(join(tmpdir(), "refresh-hardening-"));
  mkdirSync(join(root, "data", "params"), { recursive: true });
  mkdirSync(join(root, "data", "sources"), { recursive: true });
  writeFileSync(join(root, "data", "meta.yaml"), '# Data release.\ndata_version: "2026.1"\nbase_year: 2026\nreleased: "2026-12-25"\n');
  writeFileSync(join(root, "data", "params", "synthetic.yaml"), params);
  writeFileSync(join(root, "data", "sources", "synthetic.api.yaml"), source);
  if (second) writeFileSync(join(root, "data", "sources", "synthetic.second.yaml"), SOURCE({ id: "synthetic.second" }).replace("kind: api", "kind: web-page").replace(/^docs:.*\n/m, "").replace(/^endpoint:.*\n/m, ""));
};
const run = (job, extra = {}) => refresh({
  root, today: TODAY, fetchImpl: async () => { throw new Error("the synthetic job does not use the network"); }, env: {},
  loadJob: async () => ({ source: "synthetic.api", ...job }), ...extra,
});
const proposal = (value = 2.5, effective = "2027-01-01") => ({ paramId: "synthetic.rate", effective, value, evidence: ev });
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

describe("runner: a job that contradicts itself or leaks a key", () => {
  beforeEach(() => setup());

  it("two different values for one figure stop the job; nothing is written", async () => {
    const before = read("data/params/synthetic.yaml");
    const r = await run({ fetchLatest: async () => [proposal(2.5), proposal(2.6)] });
    expect(r.jobs[0].status).toBe("failed");
    expect(r.jobs[0].message).toBe("the job read two different values for the same figure (synthetic.rate on 2027-01-01: 2.5 and 2.6)");
    expect(r.changed).toBe(false);
    expect(read("data/params/synthetic.yaml")).toBe(before);
  });
  it("the same value twice is not a contradiction", async () => {
    expect(conflictingProposals([proposal(2.5), proposal(2.5), proposal(3, "2027-02-01")])).toEqual([]);
    expect((await run({ fetchLatest: async () => [proposal(2.5), proposal(2.5)] })).jobs[0].status).toBe("ok");
  });
  it("a failure message never carries the key, even when the service repeats it", async () => {
    rmSync(root, { recursive: true, force: true });
    setup({ source: SOURCE({ auth: "  type: api-key\n  env: SYNTHETIC_API_KEY", extra: SIGNUP }) });
    const KEY = "synthetic-key-0001 with space";
    const r = await run({ fetchLatest: async ({ env }) => { throw new Error(`HTTP 403: key ${env.SYNTHETIC_API_KEY} is not active (${encodeURIComponent(env.SYNTHETIC_API_KEY)})`); } }, { env: { SYNTHETIC_API_KEY: KEY } });
    expect(r.jobs[0].status).toBe("failed");
    expect(r.jobs[0].message).toBe("HTTP 403: key REDACTED is not active (REDACTED)");
    expect(r.report).not.toContain("synthetic-key-0001");
  });
});

describe("second source: a value two sources do not agree on is not written", () => {
  const second = (value, effective = "2027-01-01") => ({ paramId: "synthetic.rate", effective, value, evidence: ev2 });

  it("the pure rule: agree, disagree, within a tolerance, required but missing", () => {
    const rec = { second_source: "synthetic.second" };
    const check = secondSourceCheck([second(2.5)], { what: "the synthetic second table", sourceId: "synthetic.second" });
    expect(check(proposal(2.5), rec)).toEqual({ agrees: true });
    expect(check(proposal(2.6), rec)).toEqual({ agrees: false, detail: "the synthetic second table gives 2.5, the first source gives 2.6 (https://example.org/second/api)" });
    expect(check(proposal(2.5, "2027-02-01"), rec)).toEqual({ agrees: false, detail: 'the synthetic second table has no value for 2027-02-01; this number must be confirmed by "synthetic.second"' });
    expect(check(proposal(2.5, "2027-02-01"), {})).toBeNull(); // not required, no reading: no opinion
    expect(secondSourceCheck(null)(proposal(2.5), {})).toBeNull();
    expect(secondSourceCheck(null)(proposal(2.5), rec)).toEqual({ agrees: false, detail: 'this number must be confirmed by a second source ("synthetic.second") and the job read none' });
    expect(secondSourceCheck([second(2.52)], { tolerancePct: 1 })(proposal(2.5), {})).toEqual({ agrees: true });
    expect(secondSourceCheck([second(2.53)], { tolerancePct: 1 })(proposal(2.5), {}).agrees).toBe(false);
    expect(secondSourceCheck([second(2.5)], { sourceId: "other.source" })(proposal(2.5), rec).detail).toMatch(/must be confirmed by "synthetic.second", but the job cross-checks against "other.source"/);
    expect(secondSourceCheck([{ ...second([1, 2]) }])({ ...proposal([1, 2]) }, {})).toEqual({ agrees: true });
  });

  it("agreeing sources: the value is written", async () => {
    setup({ params: PARAMS("  second_source: synthetic.second\n"), source: SOURCE({ extra: CROSS }), second: true });
    const r = await run({ fetchLatest: async () => [proposal(2.5)], crossCheck: async () => [second(2.5)] });
    expect(r.jobs[0]).toMatchObject({ status: "ok" });
    expect(r.jobs[0].results[0].decision.action).toBe("add");
    expect(read("data/params/synthetic.yaml")).toContain("    2027-01-01: 2.5\n");
  });
  it("disagreeing sources: rejected with both figures, nothing written, and the pull request would wait for a person", async () => {
    setup({ params: PARAMS("  second_source: synthetic.second\n"), source: SOURCE({ extra: CROSS }), second: true });
    const before = read("data/params/synthetic.yaml");
    const r = await run({ fetchLatest: async () => [proposal(2.5)], crossCheck: async () => [second(2.4)] }, { autoMergeSwitch: "on" });
    expect(r.jobs[0].results[0].decision).toMatchObject({ action: "reject", reasons: ["second source disagrees: the synthetic second table gives 2.4, the first source gives 2.5 (https://example.org/second/api)"] });
    expect(read("data/params/synthetic.yaml")).toBe(before);
    expect(r.changed).toBe(false);
    expect(r.plan.mode).not.toBe("auto");
    expect(r.report).toContain("second source disagrees");
  });
  it("a parameter that names a second source is blocked when the job reads none", async () => {
    setup({ params: PARAMS("  second_source: synthetic.second\n"), second: true });
    const r = await run({ fetchLatest: async () => [proposal(2.5)] });
    expect(r.jobs[0].results[0].decision.reasons[0]).toBe('second source disagrees: this number must be confirmed by a second source ("synthetic.second") and the job read none');
    expect(r.changed).toBe(false);
  });
  it("the declaration and the code must come together, and a broken second reading stops the job", async () => {
    setup({ source: SOURCE({ extra: CROSS }), second: true });
    expect((await run({ fetchLatest: async () => [proposal(2.5)] })).jobs[0]).toMatchObject({ status: "failed", message: "the source record declares a cross_check but the job file has no crossCheck()" });
    rmSync(root, { recursive: true, force: true });
    setup();
    expect((await run({ fetchLatest: async () => [proposal(2.5)], crossCheck: async () => [] })).jobs[0].message).toMatch(/has a crossCheck\(\) but the source record does not declare cross_check/);
    rmSync(root, { recursive: true, force: true });
    setup({ source: SOURCE({ extra: CROSS }), second: true });
    const before = read("data/params/synthetic.yaml");
    const broken = await run({ fetchLatest: async () => [proposal(2.5)], crossCheck: async () => { throw new Error("HTTP 500 from the synthetic second table"); } });
    expect(broken.jobs[0]).toMatchObject({ status: "failed", message: "HTTP 500 from the synthetic second table" });
    const shapeless = await run({ fetchLatest: async () => [proposal(2.5)], crossCheck: async () => [{ paramId: "synthetic.rate", effective: "2027-01-01", value: 2.5 }] });
    expect(shapeless.jobs[0].message).toMatch(/second reading for synthetic.rate: evidence is required/);
    expect(read("data/params/synthetic.yaml")).toBe(before);
  });
  it("the registry checks the two new fields", () => {
    const rec = YAML.parse(PARAMS("  second_source: synthetic.second\n"))["synthetic.rate"];
    const sources = { "synthetic.api": {}, "synthetic.second": {} };
    expect(validateRecord("synthetic.rate", rec, sources)).toEqual([]);
    expect(validateRecord("synthetic.rate", rec, { "synthetic.api": {} })).toEqual(['synthetic.rate: second_source "synthetic.second" has no file under data/sources']);
    expect(validateRecord("synthetic.rate", { ...rec, second_source: "synthetic.api" }, sources)).toEqual(["synthetic.rate: second_source must be a different source from source.id"]);
    const src = YAML.parse(SOURCE({ extra: CROSS }));
    expect(validateSource("synthetic.api", src)).toEqual([]);
    expect(validateSource("synthetic.api", { ...src, cross_check: { what: "x", url: "http://example.org", tolerance_pct: 2 } })).toEqual([
      "source synthetic.api: cross_check.url must be an https URL",
      "source synthetic.api: cross_check with a tolerance above 0 needs a rationale (why the two sources may differ)",
    ]);
    expect(validateSource("synthetic.api", { ...src, job: null, job_status: undefined })).toEqual(["source synthetic.api: cross_check is only for a source with a job"]);
  });
  it("no real source uses a cross-check yet; when one does, its job file must read it", async () => {
    // A statement of where things stand, so the first real use is a deliberate change here.
    const dir = join(repo, "data", "sources");
    const { readdirSync } = await import("node:fs");
    const using = readdirSync(dir).filter((f) => YAML.parse(readFileSync(join(dir, f), "utf8")).cross_check != null);
    expect(using).toEqual([]);
  });
});

describe("network: a time limit and an honest name on every request", () => {
  it("adds the name unless the caller set one, and passes everything else through", async () => {
    const calls = [];
    const f = politeFetch(async (url, init) => { calls.push({ url, init }); return { ok: true }; }, { timeoutSeconds: 5, userAgent: "synthetic-agent" });
    await f("https://example.org/a", { headers: { accept: "application/json" }, method: "GET" });
    await f("https://example.org/b", { headers: { "User-Agent": "mine" } });
    await f("https://example.org/c");
    expect(calls[0].init.headers).toEqual({ accept: "application/json", "user-agent": "synthetic-agent" });
    expect(calls[0].init.method).toBe("GET");
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
    expect(calls[1].init.headers).toEqual({ "User-Agent": "mine" });
    expect(calls[2].init.headers).toEqual({ "user-agent": "synthetic-agent" });
  });
  it("says in plain words when a site does not answer in time, and keeps the reason of a network failure", async () => {
    const slow = politeFetch(async () => { throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }); }, { timeoutSeconds: 30, userAgent: "x" });
    await expect(slow("https://example.org")).rejects.toThrow("no answer within 30 seconds");
    const down = politeFetch(async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }); }, { timeoutSeconds: 30, userAgent: "x" });
    await expect(down("https://example.org")).rejects.toThrow("fetch failed (ENOTFOUND)");
  });
  it("asks once more when a service says it is busy (502, 503, 504), and never for a refusal, a missing page or a timeout", async () => {
    const waits = [];
    const sleep = async (seconds) => { waits.push(seconds); };
    const answers = (...codes) => { let i = 0; const calls = []; const f = politeFetch(async (url) => { calls.push(url); const status = codes[Math.min(i++, codes.length - 1)]; return { ok: status < 400, status }; }, { timeoutSeconds: 5, userAgent: "synthetic-agent", retries: 1, retryWaitSeconds: 5, sleep }); return { f, calls }; };
    // What BEA did on 27 December 2026: busy once, then fine.
    const busyOnce = answers(503, 200);
    expect((await busyOnce.f("https://example.org/a")).status).toBe(200);
    expect(busyOnce.calls).toHaveLength(2);
    expect(waits).toEqual([5]);
    // Still busy: one more try, then the busy answer is handed back and the job fails as before.
    const stillBusy = answers(503, 503, 200);
    expect((await stillBusy.f("https://example.org/a")).status).toBe(503);
    expect(stillBusy.calls).toHaveLength(2);
    for (const code of [401, 403, 404, 429, 500]) {
      const once = answers(code, 200);
      expect((await once.f("https://example.org/a")).status, String(code)).toBe(code);
      expect(once.calls, String(code)).toHaveLength(1);
    }
    let tries = 0;
    const slow = politeFetch(async () => { tries += 1; throw Object.assign(new Error("timeout"), { name: "TimeoutError" }); }, { timeoutSeconds: 30, userAgent: "x", retries: 1, retryWaitSeconds: 5, sleep });
    await expect(slow("https://example.org/a")).rejects.toThrow(/no answer within 30 seconds/);
    expect(tries).toBe(1);
    // Left out of the options: no retry at all.
    let n = 0;
    const plain = politeFetch(async () => { n += 1; return { ok: false, status: 503 }; }, { timeoutSeconds: 5, userAgent: "x" });
    expect((await plain("https://example.org/a")).status).toBe(503);
    expect(n).toBe(1);
  });
  it("really stops a request that never answers", async () => {
    const never = (_url, init) => new Promise((_resolve, reject) => { init.signal.addEventListener("abort", () => reject(init.signal.reason)); });
    await expect(politeFetch(never, { timeoutSeconds: 0.05, userAgent: "x" })("https://example.org")).rejects.toThrow("no answer within 0.05 seconds");
  });
  it("the settings file holds these choices with a reason, and matches the built-in values", () => {
    const raw = YAML.parse(readFileSync(join(repo, SETTINGS_FILE), "utf8"));
    expect(validateSettings(raw)).toEqual([]);
    const s = loadSettings(repo);
    expect(s.network).toEqual(DEFAULT_NETWORK);
    expect(s.watch).toEqual(DEFAULT_WATCH);
    expect(raw.network.rationale.length).toBeGreaterThan(40);
    expect(raw.watch.rationale).toMatch(/NOT observed/);
    expect(validateSettings({ ...raw, network: { timeout_seconds: 0, user_agent: " " }, watch: { ...raw.watch, blocked_markers: ["no"], noisy_after_changes: 1 } })).toEqual([
      "network.timeout_seconds: must be a whole number from 1 to 300",
      "network.user_agent: say who is calling",
      "network.rationale: say why (this is a choice)",
      "watch.blocked_markers: must be a list of phrases of six characters or more",
      "watch.noisy_after_changes: must be a whole number, 2 or more",
    ]);
  });
});

describe("page watch: first run, refused pages, pages that are gone", () => {
  const html = (text) => `<html><head><title>Synthetic</title></head><body><p>${text}</p></body></html>`;
  const page = (text, headers = {}) => async () => ({ ok: true, status: 200, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, text: async () => html(text) });
  const status = (code) => async () => ({ ok: false, status: code });
  const file = (id) => join(root, "data", ".watch", `${id}.json`);
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "watch-hardening-"));
    cpSync(join(repo, "data", "sources"), join(root, "data", "sources"), { recursive: true });
  });
  const one = (fetchImpl, today = "2027-01-04", only = "irs.rmd") => watch({ root, today, only, fetchImpl });

  it("a first run reports nothing as changed and says it is a first run", async () => {
    const r = await watch({ root, today: "2027-01-04", fetchImpl: page("Synthetic page") });
    expect(r.rows.filter((x) => x.state === "changed")).toEqual([]);
    expect(r.rows.filter((x) => x.state === "first-seen").length).toBeGreaterThan(50);
    expect(r.report).toContain("This is a first run for every page that could be read");
    expect(r.report).not.toContain("## Changed");
    const again = await watch({ root, today: "2027-01-11", fetchImpl: page("Synthetic page") });
    expect(again.rows.every((x) => ["unchanged", "manual"].includes(x.state))).toBe(true);
    expect(again.report).not.toContain("This is a first run");
  });

  it("a refused page (401, 403, 429) is \"could not be read\", never changed or broken, and nothing is stored", async () => {
    for (const code of [401, 403, 429]) {
      const r = await one(status(code));
      expect(r.rows[0], String(code)).toMatchObject({ state: "could-not-read", detail: `the site refused a program (HTTP ${code})` });
    }
    expect(existsSync(file("irs.rmd"))).toBe(false);
    const r = await one(status(403));
    expect(r.report).toContain("## Could not be read by a program");
    expect(r.report).toContain("Do not try to get around it");
    expect(r.report).not.toMatch(/## Changed|## Not found/);
  });

  it("a page answered from another address is still read, and the report asks for the address on file to be updated", async () => {
    const forwarded = async () => ({ ...(await page("Synthetic page")()), url: "https://example.org/new-home/rmd" });
    const r = await one(forwarded);
    expect(r.rows[0]).toMatchObject({ state: "first-seen", movedTo: "https://example.org/new-home/rmd" });
    expect(existsSync(file("irs.rmd"))).toBe(true);
    expect(r.report).toContain("## Answered from another address: update the address on file");
    expect(r.report).toContain("now answers from <https://example.org/new-home/rmd>. Update `data/sources/irs.rmd.yaml`.");
    // The same page a week later, still forwarding: unchanged, and still listed until the record is updated.
    const again = await one(forwarded, "2027-01-11");
    expect(again.rows[0]).toMatchObject({ state: "unchanged", movedTo: "https://example.org/new-home/rmd" });
    // Answered where it was asked: nothing to say.
    const plain = await one(page("Synthetic page"), "2027-01-18");
    expect(plain.rows[0].movedTo).toBeNull();
    expect(plain.report).not.toContain("## Answered from another address");
  });

  it("a forward that only changes http to https, www, a trailing slash or the host's letter case is not a move", () => {
    const asked = "https://www.example.org/a/page/";
    for (const same of [asked, "http://www.example.org/a/page/", "https://example.org/a/page", "https://WWW.Example.org/a/page/", "", null, undefined]) {
      expect(movedTo(asked, same), String(same)).toBeNull();
    }
    expect(movedTo(asked, "https://www.example.org/b/page/")).toBe("https://www.example.org/b/page/");
    expect(movedTo(asked, "https://other.example.org/a/page/")).toBe("https://other.example.org/a/page/");
    expect(movedTo("https://example.org/a?x=1", "https://example.org/a?x=2")).toBe("https://example.org/a?x=2");
  });

  it("a \"prove you are human\" page that arrives with HTTP 200 is not stored and not compared", async () => {
    await one(page("The real synthetic source text, version one"));
    const before = readFileSync(file("irs.rmd"), "utf8");
    const check = async () => ({ ok: true, status: 200, text: async () => "<html><head><title>Just a moment...</title></head><body><h1>Verify you are human</h1><p>ray id 123</p></body></html>" });
    const r = await one(check, "2027-01-11");
    expect(r.rows[0]).toMatchObject({ state: "could-not-read" });
    expect(r.rows[0].detail).toMatch(/showed a check page \("(Verify you are human|Just a moment\.\.\.)"\) instead of the source/);
    expect(readFileSync(file("irs.rmd"), "utf8")).toBe(before);
    // The real page comes back unchanged the week after: still unchanged, no false alarm.
    expect((await one(page("The real synthetic source text, version one"), "2027-01-18")).rows[0].state).toBe("unchanged");
  });

  it("a long real page that merely mentions one of the phrases is still read", () => {
    const long = `${"Synthetic rule text. ".repeat(60)} If access denied appears, call the plan.`;
    expect(looksBlocked(html(long), DEFAULT_WATCH)).toBeNull();
    expect(looksBlocked("<title>Access Denied</title><p>You don't have permission</p>", DEFAULT_WATCH)).toBe("Access Denied");
  });

  it("an empty page is \"could not be read\"; 404 and 410 are \"not found\"; 5xx, a timeout and a network failure are \"unreachable\"", async () => {
    expect((await one(async () => ({ ok: true, status: 200, text: async () => "<html><body><script>render()</script></body></html>" }))).rows[0]).toMatchObject({ state: "could-not-read", detail: expect.stringMatching(/no text/) });
    for (const code of [404, 410]) expect((await one(status(code))).rows[0]).toMatchObject({ state: "not-found", detail: `HTTP ${code}` });
    expect((await one(status(500))).rows[0]).toMatchObject({ state: "unreachable", detail: "HTTP 500" });
    const timeout = await one(politeFetch(async () => { throw Object.assign(new Error("aborted"), { name: "TimeoutError" }); }, { timeoutSeconds: 30, userAgent: "x" }));
    expect(timeout.rows[0]).toMatchObject({ state: "unreachable", detail: "no answer within 30 seconds" });
    const gone = await one(status(404));
    expect(gone.report).toContain("## Not found: the page moved or was removed");
    expect(existsSync(file("irs.rmd"))).toBe(false);
  });

  it("a PDF or spreadsheet is compared byte for byte", async () => {
    const pdf = (bytes) => async () => ({ ok: true, status: 200, headers: { get: () => "application/pdf" }, arrayBuffer: async () => Uint8Array.from(bytes).buffer, text: async () => { throw new Error("a file is not read as text"); } });
    expect((await one(pdf([1, 2, 3]))).rows[0].state).toBe("first-seen");
    expect((await one(pdf([1, 2, 3]), "2027-01-11")).rows[0].state).toBe("unchanged");
    expect((await one(pdf([1, 2, 4]), "2027-01-18")).rows[0].state).toBe("changed");
  });

  it("a page that changes at every check is called out as probably noise after three changes in a row", async () => {
    await one(page("version 0"));
    let r;
    for (let i = 1; i <= 3; i += 1) r = await one(page(`version ${i}`), `2027-01-${String(4 + 7 * i).padStart(2, "0")}`);
    expect(r.rows[0]).toMatchObject({ state: "changed", noisy: true });
    expect(r.rows[0].detail).toContain("changed at each of the last 3 checks");
    expect(r.report).toContain("set `watch: manual` with a `watch_reason`");
    const calm = await one(page("version 3"), "2027-02-01");
    expect(calm.rows[0].state).toBe("unchanged");
    expect(JSON.parse(readFileSync(file("irs.rmd"), "utf8")).streak).toBe(0);
  });

  it("a source marked `watch: manual` is not called at all and is listed with its reason", async () => {
    let called = 0;
    const r = await watch({ root, today: "2027-01-04", only: "strs-ohio.eligibility", fetchImpl: async () => { called += 1; return { ok: true, text: async () => "x" }; } });
    expect(called).toBe(0);
    expect(r.rows[0].state).toBe("manual");
    expect(r.rows[0].detail).toMatch(/verify you are human.*Last read by a person: never, on a recorded date\./);
    expect(r.report).toContain("## Read by a person only (not called by the watch)");
  });

  it("`watch_url` is the address watched, and editing it starts that page over instead of calling it changed", async () => {
    const path = join(root, "data", "sources", "irs.rmd.yaml");
    const original = readFileSync(path, "utf8");
    const asked = [];
    const f = async (url) => { asked.push(url); return { ok: true, status: 200, text: async () => html(`Synthetic text for ${url}`) }; };
    await one(f);
    writeFileSync(path, original.replace(/^kind: /m, "watch_url: https://example.org/synthetic/list-of-releases\nkind: "));
    const r = await one(f, "2027-01-11");
    expect(asked[1]).toBe("https://example.org/synthetic/list-of-releases");
    expect(r.rows[0]).toMatchObject({ state: "first-seen", url: "https://example.org/synthetic/list-of-releases" });
  });

  it("the registry checks the watch fields on a source record", () => {
    const src = YAML.parse(readFileSync(join(repo, "data", "sources", "irs.rmd.yaml"), "utf8"));
    expect(validateSource("irs.rmd", src)).toEqual([]);
    expect(validateSource("irs.rmd", { ...src, watch: "sometimes" })).toEqual(["source irs.rmd: watch must be one of content, manual (or left out, which means content)"]);
    expect(validateSource("irs.rmd", { ...src, watch: "manual" })).toEqual(["source irs.rmd: watch: manual needs a watch_reason: what happened when a program tried to read the page, and on which date"]);
    expect(validateSource("irs.rmd", { ...src, watch_reason: "A reason with no manual setting beside it." })).toEqual(["source irs.rmd: watch_reason is only for a source with watch: manual"]);
    expect(validateSource("irs.rmd", { ...src, watch_url: "http://example.org" })).toEqual(["source irs.rmd: watch_url must be an https URL or left out"]);
  });

  it("the report counts every answer and is the same text for the same rows", () => {
    const rows = [
      { id: "a", url: "https://example.org/a", state: "changed", detail: "last seen unchanged on 2027-01-04" },
      { id: "b", url: "https://example.org/b", state: "unreachable", detail: "no answer within 30 seconds" },
      { id: "c", url: "https://example.org/c", state: "unchanged" },
    ];
    const text = watchReport(rows, "2027-01-11");
    expect(text).toContain("3 sources: 1 changed, 1 unchanged, 0 stored for the first time, 0 could not be read by a program, 0 not found, 1 unreachable, 0 read by a person only.");
    expect(text).toContain("## Unreachable this time");
    expect(text).not.toMatch(/\n\n\n/);
    expect(watchReport(rows, "2027-01-11")).toBe(text);
    expect((async () => (await readPage("https://example.org", async () => ({ ok: false, status: 418 }), DEFAULT_WATCH)).outcome)()).resolves.toBe("unreachable");
  });
});

// Issue 90. The yearly federal figures (tax brackets, plan limits, Social Security bend points
// and wage base, the Medicare premium) are published as web pages and are read by a person.
// No job scrapes them. What the tooling does is make sure the release is NOTICED, two ways.
describe("yearly federal releases are noticed, and read by a person", () => {
  const YEARLY = ["irs.inflation-adjustments", "irs.retirement-plan-limits", "ssa.bend-points", "ssa.wage-base", "cms.part-b-premium"];
  const dataDir = join(repo, "data");
  const sources = Object.fromEntries(YEARLY.map((id) => [id, YAML.parse(readFileSync(join(dataDir, "sources", `${id}.yaml`), "utf8"))]));

  it("none of them has a fetch job: the reading is manual and the source record says so", () => {
    for (const [id, s] of Object.entries(sources)) {
      expect(s.job ?? null, id).toBeNull();
      expect(s.kind, id).toBe("web-page");
      expect(s.cross_check ?? null, id).toBeNull();
    }
  });
  it("way 1, the calendar: every yearly number they feed has the date its next release is expected, so the weekly health report lists it once that date has passed", async () => {
    const { loadParams } = await import("../registry/lib.mjs");
    const { params } = loadParams(dataDir);
    const fed = Object.entries(params).filter(([, p]) => YEARLY.includes(p.source?.id) && p.cadence === "yearly");
    expect(fed.length).toBeGreaterThanOrEqual(16);
    for (const [id, p] of fed) expect(String(p.next_expected), id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("way 2, the page watch: a source whose address is one year's release names a page that changes when the next one is out", () => {
    for (const [id, s] of Object.entries(sources)) {
      const dated = /20\d\d/.test(s.url);
      if (dated) expect(s.watch_url, `${id} needs a watch_url: its url is a dated page`).toMatch(/^https:\/\//);
      if (s.watch_url) expect(/20\d\d/.test(s.watch_url), `${id} watch_url must not be a dated page`).toBe(false);
      // Off the watch only with a recorded reason: what the site answered, and on which date.
      if (s.watch === "manual") expect(s.watch_reason, id).toMatch(/20\d\d-\d\d-\d\d.*HTTP 403/);
      else expect(s.watch ?? "content", id).toBe("content");
    }
    expect(sources["ssa.bend-points"].watch_url ?? null).toBeNull(); // SSA edits these pages in place
  });
  it("Social Security pages refuse GitHub's runners, so for them the calendar is the only reminder, and the record says so", async () => {
    // First Data health run, 26 December 2026: HTTP 403 from every SSA page. The IRS and CMS pages were read.
    for (const id of ["ssa.bend-points", "ssa.wage-base"]) expect(sources[id].watch, id).toBe("manual");
    for (const id of ["irs.inflation-adjustments", "irs.retirement-plan-limits", "cms.part-b-premium"]) expect(sources[id].watch ?? "content", id).toBe("content");
    const { loadParams } = await import("../registry/lib.mjs");
    const { params } = loadParams(dataDir);
    const ssaYearly = Object.entries(params).filter(([, p]) => ["ssa.bend-points", "ssa.wage-base"].includes(p.source?.id) && p.cadence === "yearly");
    expect(ssaYearly.length).toBeGreaterThanOrEqual(2);
    for (const [id, p] of ssaYearly) expect(String(p.next_expected), `${id}: with no page watch, the date is the only reminder`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // The runbook section the reasons point to exists.
    const runbook = readFileSync(join(repo, "docs", "data-operations.md"), "utf8");
    expect(runbook).toContain("## Sources a program cannot read");
    expect(sources["ssa.bend-points"].watch_reason).toContain("Sources a program cannot read");
  });
});
