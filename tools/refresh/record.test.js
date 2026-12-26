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
import { tableCell } from "./lib.mjs";
import { compareWithFile, LIVE_DIR, recordJob, recordReport } from "./record.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const fixture = (name) => readFileSync(join(root, "tools", "refresh", "fixtures", name), "utf8");
const loadJob = (path) => import(pathToFileURL(join(root, path)).href);
const made = [];
const copyOfData = () => {
  const dir = mkdtempSync(join(tmpdir(), "record-"));
  made.push(dir);
  cpSync(join(root, "data"), join(dir, "data"), { recursive: true });
  return dir;
};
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

  it("refuses a source with no fetch job", async () => {
    const at = copyOfData();
    const id = Object.entries(loadSources(join(at, "data")).sources).find(([, s]) => !s.job)[0];
    await expect(recordJob({ root: at, sourceId: id, today: "2026-12-26", loadJob, fetchImpl: async () => reply("{}") })).rejects.toThrow(/no fetch job/);
  });
});

// Whatever real recordings are on file. True for zero files too: until the Data recordings
// workflow has run, the folder does not exist.
describe("raw recordings on file (tools/refresh/fixtures/live)", () => {
  const dir = join(root, LIVE_DIR);
  const metas = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".meta.json")) : [];
  const { sources } = loadSources(join(root, "data"));

  it("every recording names a source that has a job, a date and the run it came from", () => {
    for (const f of metas) {
      const m = JSON.parse(readFileSync(join(dir, f), "utf8"));
      expect(sources[m.source]?.job, f).toBeTruthy();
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
