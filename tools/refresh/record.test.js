// @vitest-environment node
// Recording raw replies (tools/refresh/record.mjs). No test here calls a live service: the
// recorder is run against a copy of the data folder with a recorded reply standing in.
// The last block checks whatever real recordings are on file under fixtures/live/.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { loadSources } from "../registry/lib.mjs";
import { redact, stillHoldsKey, tableCell } from "./lib.mjs";
import { compareWithFile, LIVE_DIR, recordJob, recordProbes, recordReport } from "./record.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const fixture = (name) => readFileSync(join(root, "tools", "refresh", "fixtures", name), "utf8");
const loadJob = (path) => import(pathToFileURL(join(root, path)).href);
const made = [];
const copyOfDataWithJobs = () => {
  const dir = mkdtempSync(join(tmpdir(), "record-"));
  made.push(dir);
  cpSync(join(root, "data"), join(dir, "data"), { recursive: true });
  return dir;
};
const copyOfData = copyOfDataWithJobs;
afterAll(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });
const reply = (text, { status = 200, type = "application/json" } = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (h) => (h.toLowerCase() === "content-type" ? type : null) }, text: async () => text });
const FX = "treasury.fiscal-data-fx";

describe("compareWithFile: recorded figures against the values on file", () => {
  const params = { "a.rate": { values: [["2026-01-01", 1.5], ["2026-07-01", 2]] }, "a.pair": { values: [["2026-01-01", [1, 2]]] } };
  it("sorts every figure into equal, different, not on file, or unknown parameter", () => {
    const out = compareWithFile([
      { paramId: "a.rate", effective: "2026-01-01", value: 1.5 },
      { paramId: "a.rate", effective: "2026-07-01", value: 2.1 },
      { paramId: "a.rate", effective: "2027-01-01", value: 3 },
      { paramId: "a.pair", effective: "2026-01-01", value: [1, 2] },
      { paramId: "a.gone", effective: "2026-01-01", value: 9 },
    ], params);
    expect(out.equal).toBe(2);
    expect(out.different).toEqual([{ paramId: "a.rate", effective: "2026-07-01", recorded: 2.1, on_file: 2 }]);
    expect(out.not_on_file).toEqual([{ paramId: "a.rate", effective: "2027-01-01", recorded: 3 }]);
    expect(out.unknown_parameter).toEqual(["a.gone"]);
  });
});

describe("the report's table survives whatever a service says", () => {
  it("escapes a backslash before a pipe, so neither can break out of its cell", () => {
    expect(tableCell("a|b")).toBe("a\\|b");
    expect(tableCell("path C:\\dir")).toBe("path C:\\\\dir");
    // An input that ends in a backslash must not un-escape the pipe that follows it.
    expect(tableCell("x\\|y")).toBe("x\\\\\\|y");
    expect(tableCell("two\nlines")).toBe("two lines");
    const row = recordReport([{ sourceId: "s.one", status: "failed", message: "bad \\| reply | here", meta: null }], "2026-12-26").split("\n").find((l) => l.includes("s.one"));
    // Seven cells: every unescaped pipe is a real column border.
    expect(row.split(/(?<!\\)\|/).length - 2).toBe(7);
  });
});

describe("recordJob: the job's own requests, replies saved as received", () => {
  it("saves each reply unedited with its address, status and checksum, and changes no data", async () => {
    const at = copyOfData();
    const before = readFileSync(join(at, "data", "params", "econ", "reference-series.yaml"), "utf8");
    const body = fixture("treasury-fx.response.json");
    const asked = [];
    const r = await recordJob({ root: at, sourceId: FX, today: "2026-12-26", loadJob, runUrl: "https://example.org/run/1", fetchImpl: async (url) => { asked.push(url); return reply(body); } });
    expect(r.status).toBe("ok");
    expect(asked).toHaveLength(1);
    const saved = readFileSync(join(at, LIVE_DIR, `${FX}.1.json`), "utf8");
    expect(saved).toBe(body); // byte for byte
    const meta = JSON.parse(readFileSync(join(at, LIVE_DIR, `${FX}.meta.json`), "utf8"));
    expect(meta).toMatchObject({ source: FX, retrieved: "2026-12-26", run: "https://example.org/run/1", job_result: "ok", figures_read: 6 });
    expect(meta.requests).toEqual([{ file: `${FX}.1.json`, method: "GET", url: asked[0], status: 200, content_type: "application/json", characters: body.length, sha256: createHash("sha256").update(body).digest("hex") }]);
    const c = meta.compared_with_values_on_file;
    expect(c.equal + c.different.length + c.not_on_file.length).toBe(6);
    expect(c.unknown_parameter).toEqual([]);
    expect(readFileSync(join(at, "data", "params", "econ", "reference-series.yaml"), "utf8")).toBe(before);
    expect(recordReport([r], "2026-12-26")).toContain(`| \`${FX}\` | ok | 1 | 6 |`);
  });

  it("a reply the job refuses is still saved, and the result says why", async () => {
    const at = copyOfData();
    const r = await recordJob({ root: at, sourceId: FX, today: "2026-12-26", loadJob, fetchImpl: async () => reply("<html>Service unavailable</html>", { status: 503, type: "text/html" }) });
    expect(r.status).toBe("failed");
    expect(r.message).toMatch(/HTTP 503/);
    const meta = JSON.parse(readFileSync(join(at, LIVE_DIR, `${FX}.meta.json`), "utf8"));
    expect(meta).toMatchObject({ job_result: "failed", figures_read: null, compared_with_values_on_file: null });
    expect(meta.requests[0]).toMatchObject({ status: 503, content_type: "text/html" });
    expect(readFileSync(join(at, LIVE_DIR, meta.requests[0].file), "utf8")).toBe("<html>Service unavailable</html>");
    expect(recordReport([r], "2026-12-26")).toMatch(/failed: HTTP 503/);
  });

  it("when the service cannot be reached nothing is saved, and an earlier recording stays", async () => {
    const at = copyOfData();
    const body = fixture("treasury-fx.response.json");
    await recordJob({ root: at, sourceId: FX, today: "2026-12-26", loadJob, fetchImpl: async () => reply(body) });
    const before = readdirSync(join(at, LIVE_DIR)).sort();
    const r = await recordJob({ root: at, sourceId: FX, today: "2026-12-27", loadJob, fetchImpl: async () => { throw new Error("fetch failed (ENOTFOUND)"); } });
    expect(r).toMatchObject({ status: "failed", files: [], meta: null });
    expect(r.message).toMatch(/ENOTFOUND/);
    expect(readdirSync(join(at, LIVE_DIR)).sort()).toEqual(before);
    expect(JSON.parse(readFileSync(join(at, LIVE_DIR, `${FX}.meta.json`), "utf8")).retrieved).toBe("2026-12-26");
    expect(recordReport([r], "2026-12-27")).toContain(`| \`${FX}\` | failed: fetch failed (ENOTFOUND) | 0 |`);
  });

  it("a newer recording replaces the older one as a whole", async () => {
    const at = copyOfData();
    const body = fixture("treasury-fx.response.json");
    await recordJob({ root: at, sourceId: FX, today: "2026-12-26", loadJob, fetchImpl: async () => reply("not json", { type: "text/plain" }) });
    expect(readdirSync(join(at, LIVE_DIR)).sort()).toEqual([`${FX}.1.txt`, `${FX}.meta.json`]);
    await recordJob({ root: at, sourceId: FX, today: "2026-12-27", loadJob, fetchImpl: async () => reply(body) });
    expect(readdirSync(join(at, LIVE_DIR)).sort()).toEqual([`${FX}.1.json`, `${FX}.meta.json`]);
  });

  it("a key is used for the call and never saved: not in an address, a body or the message", async () => {
    const at = copyOfData();
    const KEY = "sk-not-a-real-key-123";
    // No source that needs a key has a job yet, so give one a job in the copy only.
    const id = Object.entries(loadSources(join(at, "data")).sources).find(([, s]) => s.auth.type !== "none" && !s.job)[0];
    const file = join(at, "data", "sources", `${id}.yaml`);
    const text = readFileSync(file, "utf8");
    expect(text).toMatch(/^job: null$/m);
    writeFileSync(file, text.replace(/^job: null$/m, "job: tools/refresh/jobs/made-up-for-this-test.mjs").replace(/^job_status: .*$/m, "job_status: untested"));
    const env = { [loadSources(join(at, "data")).sources[id].auth.env]: KEY, OTHER_SECRET: "must-not-be-seen" };
    let seenEnv = null;
    const fakeJob = {
      source: id,
      fetchLatest: async ({ fetch, env: jobEnv }) => {
        seenEnv = jobEnv;
        const res = await fetch(`https://example.org/data?api_key=${Object.values(jobEnv)[0]}`);
        await res.text();
        throw new Error(`the service echoed ${KEY}`);
      },
    };
    const r = await recordJob({ root: at, sourceId: id, today: "2026-12-26", env, loadJob: async () => fakeJob, fetchImpl: async () => reply(`{"you_sent":"${KEY}"}`) });
    expect(Object.keys(seenEnv)).toHaveLength(1); // the job saw only its own secret
    expect(r.message).not.toContain(KEY);
    for (const f of readdirSync(join(at, LIVE_DIR))) expect(readFileSync(join(at, LIVE_DIR, f), "utf8"), f).not.toContain(KEY);
    expect(readFileSync(join(at, LIVE_DIR, `${id}.meta.json`), "utf8")).toContain("REDACTED");
    const skipped = await recordJob({ root: at, sourceId: id, today: "2026-12-26", env: {}, loadJob: async () => fakeJob, fetchImpl: async () => reply("{}") });
    expect(skipped).toMatchObject({ status: "skipped", files: [] });
  });

  it("a request the job does not make yet (pending) is sent as well, and its reply saved beside the job's", async () => {
    const at = copyOfData();
    const id = "bea.regional-price-parities";
    // No source has a pending request today (BEA's rents line was the first, and the job reads it
    // now), so mark one in the copy: the request for BEA's list of years.
    const file = join(at, "data", "sources", `${id}.yaml`);
    writeFileSync(file, readFileSync(file, "utf8").replace("  - name: sarpp-years\n", "  - name: sarpp-years\n    pending: true\n"));
    const src = loadSources(join(at, "data")).sources[id];
    const pending = src.probes.filter((p) => p.pending === true);
    expect(src.job).toBeTruthy();
    expect(pending.map((p) => p.name)).toEqual(["sarpp-years"]);
    const KEY = "BEA0MADE-UP00-0000-0000-000000000000";
    const asked = [];
    const fetchImpl = async (url) => {
      asked.push(String(url));
      if (String(url).includes("method=GetData")) return reply(fixture(`bea-rpp.response.${String(url).includes("TableName=SARPP") ? "states" : "metros"}${String(url).includes("LineCode=3") ? "-rents" : ""}.json`));
      return reply(`{"BEAAPI":{"Results":{"Statistic":"made up for this test","echo":"${KEY}"}}}`);
    };
    const r = await recordJob({ root: at, sourceId: id, today: "2026-12-27", env: { BEA_API_KEY: KEY }, loadJob, fetchImpl });
    expect(r.status).toBe("ok");
    expect(asked).toHaveLength(src.job_config.tables.length + pending.length);
    const meta = JSON.parse(readFileSync(join(at, LIVE_DIR, `${id}.meta.json`), "utf8"));
    expect(meta.pending_probes).toEqual(pending.map((p) => p.name));
    expect(meta.requests.filter((q) => q.probe).map((q) => q.probe)).toEqual(pending.map((p) => p.name));
    expect(meta.job_result).toBe("ok"); // the job's own result is not touched by the extra requests
    for (const f of readdirSync(join(at, LIVE_DIR))) expect(readFileSync(join(at, LIVE_DIR, f), "utf8"), f).not.toContain(KEY);
    // A pending request that is refused is said out loud; the job's result still stands in the record.
    const refused = async (url) => (String(url).includes("method=GetData") ? fetchImpl(url) : reply('{"BEAAPI":{"Results":{"Error":{"APIErrorCode":"40","APIErrorDescription":"made up"}}}}'));
    const bad = await recordJob({ root: at, sourceId: id, today: "2026-12-27", env: { BEA_API_KEY: KEY }, loadJob, fetchImpl: refused });
    expect(bad.status).toBe("failed");
    expect(bad.message).toMatch(/^pending request: .*the service answered with an error message/);
    expect(JSON.parse(readFileSync(join(at, LIVE_DIR, `${id}.meta.json`), "utf8")).job_result).toBe("ok");
  });

  it("refuses a source with no fetch job", async () => {
    const at = copyOfData();
    const id = Object.entries(loadSources(join(at, "data")).sources).find(([, s]) => !s.job)[0];
    await expect(recordJob({ root: at, sourceId: id, today: "2026-12-26", loadJob, fetchImpl: async () => reply("{}") })).rejects.toThrow(/no fetch job/);
  });
});

describe("taking a key out of text, and checking that it is gone", () => {
  const KEY = "Ab12-Cd34+ef/56==";
  it("removes the key as sent, URL-encoded, and in any letter case; a regular-expression character in the key is plain text", () => {
    expect(redact(`a ${KEY} b`, KEY)).toBe("a REDACTED b");
    expect(redact(`a ${KEY.toUpperCase()} b ${KEY.toLowerCase()}`, KEY)).toBe("a REDACTED b REDACTED");
    expect(redact(`?k=${encodeURIComponent(KEY)}&x=1`, KEY)).toBe("?k=REDACTED&x=1");
    expect(redact("nothing here", KEY)).toBe("nothing here");
    expect(redact("left alone", "")).toBe("left alone");
  });
  it("the last check finds a copy that redaction would miss, and is quiet when there is none", () => {
    expect(stillHoldsKey(redact(`x ${KEY} y`, KEY), KEY)).toBe(false);
    expect(stillHoldsKey("x AB12CD34EF56 y", KEY)).toBe(true); // separators dropped, capitals
    expect(stillHoldsKey("x nothing y", KEY)).toBe(false);
    expect(stillHoldsKey("anything", "")).toBe(false);
  });
});

describe("recordProbes: a source with no job yet has its documented requests recorded", () => {
  const KEYED = "bea.regional-price-parities";
  // BEA, BLS and HUD have jobs now. These tests are about a keyed source that does not, so the
  // copy of the data folder they run in has the jobs taken off those three again.
  const copyOfData = () => {
    const at = copyOfDataWithJobs();
    for (const id of [KEYED, "hud.fair-market-rents", "bls.public-data-api"]) {
      const file = join(at, "data", "sources", `${id}.yaml`);
      writeFileSync(file, readFileSync(file, "utf8").replace(/^job: .*$/m, "job: null").replace(/^job_status: .*\n/m, ""));
    }
    return at;
  };
  const KEY = "ABCDEF12-3456-7890-ABCD-EF1234567890"; // made up, in the shape of a 36-character id
  const env = { BEA_API_KEY: KEY, OTHER_SECRET: "must-not-be-seen" };

  it("sends each documented request with the key, saves every reply with the key taken out, and reads no figure", async () => {
    const at = copyOfData();
    const probes = loadSources(join(at, "data")).sources[KEYED].probes;
    const asked = [];
    // The service echoes the request back, as BEA does, and in capitals.
    const fetchImpl = async (url, init) => { asked.push({ url, init }); return reply(JSON.stringify({ BEAAPI: { Request: { RequestParam: [{ ParameterName: "USERID", ParameterValue: KEY.toUpperCase() }] }, Results: { asked: asked.length } } })); };
    const r = await recordProbes({ root: at, sourceId: KEYED, today: "2026-12-26", env, fetchImpl, runUrl: "https://example.org/run/2" });
    expect(r.status).toBe("ok");
    expect(asked).toHaveLength(probes.length);
    for (const a of asked) expect(a.url).toContain(`UserID=${KEY}`); // the call itself carries the key
    const meta = JSON.parse(readFileSync(join(at, LIVE_DIR, `${KEYED}.meta.json`), "utf8"));
    expect(meta).toMatchObject({ source: KEYED, job: null, retrieved: "2026-12-26", run: "https://example.org/run/2", job_result: null, figures_read: null, compared_with_values_on_file: null });
    expect(meta.probes).toEqual(probes.map((p) => p.name));
    expect(meta.requests.map((q) => q.probe)).toEqual(probes.map((p) => p.name));
    for (const f of readdirSync(join(at, LIVE_DIR))) {
      const text = readFileSync(join(at, LIVE_DIR, f), "utf8");
      expect(text.toLowerCase(), f).not.toContain(KEY.toLowerCase());
      expect(text, f).not.toContain("must-not-be-seen");
    }
    expect(meta.requests[0].url).toContain("UserID=REDACTED");
    expect(readFileSync(join(at, LIVE_DIR, meta.requests[0].file), "utf8")).toContain('"ParameterValue":"REDACTED"');
    expect(recordReport([r], "2026-12-26")).toContain(`| \`${KEYED}\` | ok (documented requests only; no job yet) | ${probes.length} |`);
  });

  it("a key sent in a header or a request body is never written anywhere", async () => {
    for (const [id, name] of [["hud.fair-market-rents", "HUD_API_TOKEN"], ["bls.public-data-api", "BLS_API_KEY"]]) {
      const at = copyOfData();
      const secret = "0123456789abcdef0123456789abcdef";
      const sent = [];
      const r = await recordProbes({ root: at, sourceId: id, today: "2026-12-26", env: { [name]: secret }, fetchImpl: async (url, init) => { sent.push(JSON.stringify(init)); return reply('{"ok":true}'); } });
      expect(r.status, id).toBe("ok");
      expect(sent.every((x) => x.includes(secret)), id).toBe(true); // it was really used
      for (const f of readdirSync(join(at, LIVE_DIR))) expect(readFileSync(join(at, LIVE_DIR, f), "utf8"), `${id} ${f}`).not.toContain(secret);
    }
  });

  it("a refusal or an error page is saved too, and the result says which request it was", async () => {
    const at = copyOfData();
    let n = 0;
    const fetchImpl = async () => { n += 1; return n === 2 ? reply('{"error":"no such table"}', { status: 400 }) : reply("{}"); };
    const r = await recordProbes({ root: at, sourceId: KEYED, today: "2026-12-26", env, fetchImpl });
    const second = loadSources(join(at, "data")).sources[KEYED].probes[1].name;
    expect(r.status).toBe("failed");
    expect(r.message).toBe(`${second}: HTTP 400`);
    const meta = JSON.parse(readFileSync(join(at, LIVE_DIR, `${KEYED}.meta.json`), "utf8"));
    expect(meta.requests[1]).toMatchObject({ probe: second, status: 400 });
    expect(readFileSync(join(at, LIVE_DIR, meta.requests[1].file), "utf8")).toBe('{"error":"no such table"}');
  });

  it("an error message inside an HTTP 200 reply is reported as a failure, and still saved (BEA, 26 December 2026)", async () => {
    const at = copyOfData();
    // What BEA really sent for a key that had not been activated, HTTP 200 (run 51983948101).
    const notActive = '{"BEAAPI":{"Request":{"RequestParam":[{"ParameterName":"USERID","ParameterValue":"' + KEY + '"}]},"Results":{"Error":{"APIErrorCode":"4","APIErrorDescription":"This UserId is not active. Please activate it and try again."}}}}';
    const r = await recordProbes({ root: at, sourceId: KEYED, today: "2026-12-26", env, fetchImpl: async () => reply(notActive) });
    expect(r.status).toBe("failed");
    expect(r.message).toContain("sarpp-line-codes: the service answered with an error message");
    expect(r.message).toContain("This UserId is not active");
    expect(r.message).not.toContain(KEY);
    const meta = JSON.parse(readFileSync(join(at, LIVE_DIR, `${KEYED}.meta.json`), "utf8"));
    expect(meta.requests).toHaveLength(loadSources(join(at, "data")).sources[KEYED].probes.length); // every reply is still on file
    expect(recordReport([r], "2026-12-26")).toMatch(/failed: sarpp-line-codes: the service answered with an error message/);
    // A good reply that does not carry the marker is not a failure.
    const good = await recordProbes({ root: at, sourceId: KEYED, today: "2026-12-26", env, fetchImpl: async () => reply('{"BEAAPI":{"Results":{"ParamValue":[]}}}') });
    expect(good.status).toBe("ok");
  });

  it("if a copy of the key survives in a reply, nothing at all is saved for that source", async () => {
    const at = copyOfData();
    // The service echoes the key with its dashes dropped: a form redact() does not know.
    const fetchImpl = async () => reply(`{"you_are":"${KEY.replace(/-/g, "").toLowerCase()}"}`);
    const r = await recordProbes({ root: at, sourceId: KEYED, today: "2026-12-26", env, fetchImpl });
    expect(r).toMatchObject({ status: "failed", files: [], meta: null });
    expect(r.message).toMatch(/still held the key/);
    expect(existsSync(join(at, LIVE_DIR)) ? readdirSync(join(at, LIVE_DIR)).filter((f) => f.startsWith(KEYED)) : []).toEqual([]);
  });

  it("without the key the source is skipped; a source with a job is refused; nothing under data/ changes", async () => {
    const at = copyOfData();
    const before = readFileSync(join(at, "data", "sources", `${KEYED}.yaml`), "utf8");
    let called = 0;
    const fetchImpl = async () => { called += 1; return reply("{}"); };
    expect(await recordProbes({ root: at, sourceId: KEYED, today: "2026-12-26", env: {}, fetchImpl })).toMatchObject({ status: "skipped", message: "no key configured (BEA_API_KEY)", files: [] });
    expect(called).toBe(0);
    await expect(recordProbes({ root: at, sourceId: FX, today: "2026-12-26", env, fetchImpl })).rejects.toThrow(/has a fetch job/);
    await recordProbes({ root: at, sourceId: KEYED, today: "2026-12-26", env, fetchImpl });
    expect(readFileSync(join(at, "data", "sources", `${KEYED}.yaml`), "utf8")).toBe(before);
  });

  it("a request marked as a trial says so in plain words, so a guess is never mistaken for a documented value", () => {
    const { sources: all } = loadSources(join(root, "data"));
    for (const [id, s] of Object.entries(all)) {
      for (const p of s.probes ?? []) {
        if (p.name.endsWith("-trial")) expect(p.read_from, `${id} ${p.name}`).toMatch(/A TRIAL.*guess.*thrown away|A TRIAL.*guess/s);
        else expect(p.read_from, `${id} ${p.name}`).not.toMatch(/\bguess\b/i);
      }
    }
  });
});

// Whatever real recordings are on file. True for zero files too: until the Data recordings
// workflow has run, the folder does not exist.
describe("raw recordings on file (tools/refresh/fixtures/live)", () => {
  const dir = join(root, LIVE_DIR);
  const metas = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".meta.json")) : [];
  const { sources } = loadSources(join(root, "data"));

  it("every recording names a source that has a job or documented requests, a date and the run it came from", () => {
    for (const f of metas) {
      const m = JSON.parse(readFileSync(join(dir, f), "utf8"));
      expect(sources[m.source]?.job || sources[m.source]?.probes?.length, f).toBeTruthy();
      expect(m.retrieved, f).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(m.requests.length, f).toBeGreaterThan(0);
    }
  });
  it("every saved reply is the one its checksum describes, and no file is left without a record", () => {
    const listed = new Set(metas);
    for (const f of metas) {
      const m = JSON.parse(readFileSync(join(dir, f), "utf8"));
      for (const q of m.requests) {
        listed.add(q.file);
        const body = readFileSync(join(dir, q.file), "utf8");
        expect(createHash("sha256").update(body).digest("hex"), q.file).toBe(q.sha256);
        expect(q.url, q.file).not.toMatch(/\{KEY\}/);
      }
    }
    if (existsSync(dir)) for (const f of readdirSync(dir)) expect(listed.has(f) || f === "README.md", `${f} has no .meta.json entry`).toBe(true);
  });
});
