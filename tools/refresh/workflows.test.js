// @vitest-environment node
// The workflows cannot be run from a test, but these checks catch the mistakes that are
// cheap to catch: invalid YAML, a key named in a source record that the refresh workflow
// does not pass, write permission granted too widely, and anything that merges by itself.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { loadSources } from "../registry/lib.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const dir = join(root, ".github", "workflows");
const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
const load = (f) => YAML.parse(readFileSync(join(dir, f), "utf8"));
const text = (f) => readFileSync(join(dir, f), "utf8");

describe("workflow files", () => {
  it("are valid YAML with a name, triggers and jobs", () => {
    for (const f of files) {
      const w = load(f);
      expect(w.name, f).toBeTruthy();
      expect(w.on, f).toBeTruthy();
      expect(Object.keys(w.jobs ?? {}).length, f).toBeGreaterThan(0);
      for (const job of Object.values(w.jobs)) expect(Array.isArray(job.steps), f).toBe(true);
    }
  });
  it("the data workflows default to read-only and grant write per job", () => {
    for (const f of ["data-refresh.yml", "data-stale.yml", "links-online.yml"]) {
      expect(load(f).permissions, f).toEqual({ contents: "read" });
    }
  });
  it("only the refresh workflow can merge, only in one step, and only when the tested rule says so", () => {
    for (const f of files) {
      if (f === "data-refresh.yml") continue;
      expect(text(f), f).not.toMatch(/gh pr merge|--auto\b|gh pr review|automerge/i);
    }
    const steps = load("data-refresh.yml").jobs.refresh.steps;
    const merging = steps.filter((s) => /gh pr merge/.test(s.run ?? ""));
    expect(merging).toHaveLength(1);
    // The step runs only when mergePlan() (tools/refresh/lib.mjs, tested) answered "auto".
    expect(merging[0].if).toContain("steps.run.outputs.merge == 'auto'");
    expect(merging[0].if).toContain("inputs.dry_run != true");
    // Nothing in any workflow approves a pull request.
    for (const f of files) expect(text(f), f).not.toMatch(/gh pr review|--approve/);
    // The run step receives the kill switch as a repository variable.
    expect(steps.find((s) => s.id === "run").env.DATA_AUTO_MERGE).toBe("${{ vars.DATA_AUTO_MERGE }}");
  });
  it("the pull request body is the run report plus the delta report", () => {
    const steps = load("data-refresh.yml").jobs.refresh.steps;
    expect(steps.some((s) => /tools\/refresh\/delta\.mjs --since HEAD/.test(s.run ?? ""))).toBe(true);
    const pr = steps.find((s) => s.id === "pr").run;
    expect(pr).toContain('cat "$RUNNER_TEMP/delta.md"');
    expect(pr).toContain('"$RUNNER_TEMP/plan.json"');
    expect(text("data-stale.yml")).toMatch(/tools\/refresh\/delta\.mjs --no-impact/);
  });
  it("the refresh workflow passes every key a source record names", () => {
    const { sources } = loadSources(join(root, "data"));
    const env = load("data-refresh.yml").jobs.refresh.steps.find((s) => s.id === "run").env;
    const declared = new Set();
    for (const s of Object.values(sources)) {
      if (s.auth?.type === "none") continue;
      declared.add(s.auth.env);
      expect(env[s.auth.env], `${s.id} needs ${s.auth.env} in data-refresh.yml`).toBe(`\${{ secrets.${s.auth.env} }}`);
    }
    // And nothing more: the fetch step gets no secret that a source record does not name.
    const passed = Object.entries(env).filter(([, v]) => /secrets\./.test(String(v))).map(([k]) => k);
    expect(new Set(passed)).toEqual(declared);
  });
  it("the optional workflow token is used only to open and merge the pull request", () => {
    const steps = load("data-refresh.yml").jobs.refresh.steps;
    const users = steps.filter((s) => /DATA_REFRESH_TOKEN/.test(JSON.stringify(s.env ?? {}))).map((s) => s.name);
    expect(users).toEqual(["Open a pull request", "Merge by itself when the rule allows"]);
    for (const s of steps) expect(s.run ?? "", s.name).not.toMatch(/secrets\./);
  });
  it("schedules are valid five-field cron lines", () => {
    for (const f of ["data-refresh.yml", "data-stale.yml", "links-online.yml"]) {
      for (const s of load(f).on.schedule) expect(s.cron.trim().split(/\s+/), f).toHaveLength(5);
    }
  });
  it("CODEOWNERS covers the data, the tools and the automation", () => {
    const owners = readFileSync(join(root, ".github", "CODEOWNERS"), "utf8");
    for (const path of ["/data/", "/tools/", "/.github/"]) expect(owners).toMatch(new RegExp(`^${path}\\s+@pacphi`, "m"));
  });
});
