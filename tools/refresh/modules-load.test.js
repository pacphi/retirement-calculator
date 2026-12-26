// @vitest-environment node
// Every tool script must load under plain Node, the way the workflows run it.
//
// The test runner is more forgiving than Node: importing a name that a module does not export
// gives `undefined` here but stops Node before the script starts. A script can therefore pass
// all of its tests and still fail on its first real run (record.mjs did, before this test).
// So each script is imported once in a real Node process. Scripts that act when imported
// (rather than only when run) are listed and skipped.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..", "..");
const ACTS_ON_IMPORT = new Set(["tools/refresh/impact-worker.mjs", "tools/registry/build.mjs", "tools/registry/docs.mjs", "tools/registry/stale.mjs"]);
const scripts = ["tools/refresh", "tools/refresh/jobs", "tools/registry"]
  .flatMap((dir) => readdirSync(join(root, dir)).filter((f) => f.endsWith(".mjs")).map((f) => `${dir}/${f}`))
  .filter((f) => !ACTS_ON_IMPORT.has(f));

describe("tool scripts load under plain Node", () => {
  it("finds the scripts the workflows run", () => {
    for (const f of ["tools/refresh/run.mjs", "tools/refresh/record.mjs", "tools/refresh/watch.mjs", "tools/refresh/delta.mjs", "tools/refresh/links.mjs"]) expect(scripts).toContain(f);
  });
  it("every one imports without error, in one real Node process", () => {
    const urls = scripts.map((f) => pathToFileURL(join(root, f)).href);
    const program = `for (const u of ${JSON.stringify(urls)}) { try { await import(u); } catch (e) { console.error(u + ": " + e.message); process.exitCode = 1; } }`;
    let failure = "";
    try {
      execFileSync(process.execPath, ["--input-type=module", "-e", program], { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GITHUB_OUTPUT: "", GITHUB_STEP_SUMMARY: "" } });
    } catch (e) {
      failure = String(e.stderr ?? e.message);
    }
    expect(failure).toBe("");
  });
});
