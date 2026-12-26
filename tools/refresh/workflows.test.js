// @vitest-environment node
// The workflows cannot be run from a test, but these checks catch the mistakes that are
// cheap to catch: invalid YAML, a key named in a source record that the refresh workflow
// does not pass, write permission granted too widely, and anything that merges by itself.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { loadSources } from "../registry/lib.mjs";
import { linksMap, sourceLinks } from "./links.mjs";
import { loadSettings } from "./settings.mjs";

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
    for (const f of ["data-refresh.yml", "data-stale.yml", "links-online.yml", "data-record.yml"]) {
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

describe("the recording workflow", () => {
  const w = load("data-record.yml");
  it("runs by hand only, never on a schedule or a push", () => {
    expect(Object.keys(w.on)).toEqual(["workflow_dispatch"]);
  });
  it("writes only recordings: it stages nothing outside tools/refresh/fixtures/live and never touches data", () => {
    const runs = w.jobs.record.steps.map((s) => s.run ?? "").join("\n");
    const adds = runs.split("\n").filter((l) => /\bgit add\b/.test(l));
    expect(adds).toHaveLength(1);
    expect(adds[0].trim()).toBe("git add -A tools/refresh/fixtures/live");
    expect(runs).not.toMatch(/data:refresh|refresh\/run\.mjs|data:build|data:freeze/);
  });
  it("passes every key a source record names, and nothing prints a secret", () => {
    const step = w.jobs.record.steps.find((s) => s.name === "Record the replies");
    const { sources } = loadSources(join(root, "data"));
    for (const s of Object.values(sources)) {
      if (s.auth.type !== "none" && s.job) expect(Object.keys(step.env), s.auth.env).toContain(s.auth.env);
    }
    for (const s of w.jobs.record.steps) expect(s.run ?? "", s.name).not.toMatch(/secrets\./);
  });
});

describe("first-run safety of the scheduled workflows", () => {
  it("every data workflow has a time limit, so a site that never answers cannot hold a run open", () => {
    for (const f of ["data-refresh.yml", "data-stale.yml", "links-online.yml", "data-record.yml"]) {
      for (const [name, job] of Object.entries(load(f).jobs)) {
        expect(Number.isInteger(job["timeout-minutes"]), `${f} ${name}`).toBe(true);
        expect(job["timeout-minutes"]).toBeLessThanOrEqual(60);
      }
    }
  });
  it("the link check opens the generated list of pages, not the data files (which also hold API endpoints and key placeholders)", () => {
    const steps = load("links-online.yml").jobs.links.steps;
    const list = steps.findIndex((s) => /tools\/refresh\/links\.mjs --out/.test(s.run ?? ""));
    const check = steps.findIndex((s) => s.id === "lychee");
    const install = steps.findIndex((s) => /pnpm install --frozen-lockfile/.test(s.run ?? ""));
    expect(install).toBeGreaterThan(-1);
    expect(list).toBeGreaterThan(install);
    expect(check).toBeGreaterThan(list);
    expect(steps[check].run).toContain('"$RUNNER_TEMP/links.txt"');
    expect(steps[check].run).not.toMatch(/data\/sources|docs\/data/);
    // Refused is not broken: the same answers the page watch calls "could not be read".
    const { watch } = loadSettings(root);
    for (const code of watch.blockedStatuses) expect(steps[check].run).toContain(String(code));
    expect(steps[check].run).toContain(loadSettings(root).network.userAgent);
  });
  it("the page list holds pages and files only", () => {
    const links = sourceLinks(join(root, "data"));
    const { sources } = loadSources(join(root, "data"));
    expect(links.size).toBeGreaterThan(80);
    for (const url of links.keys()) {
      expect(url, url).toMatch(/^https:\/\//);
      expect(url).not.toMatch(/[{}\s]/);
    }
    for (const [id, s] of Object.entries(sources)) {
      expect(links.has(s.url), `${id} url`).toBe(true);
      // An endpoint is on the list only if it is also somebody's page address.
      if (s.endpoint && links.has(s.endpoint)) expect(links.get(s.endpoint).every((w) => !w.includes("endpoint"))).toBe(true);
      for (const p of s.probes ?? []) expect(links.has(p.url), `${id} probe`).toBe(false);
    }
    expect(linksMap(links)).toContain("| Address | Used by |");
    expect(linksMap(new Map([["https://example.org/a", ["source x (url)", "b", "c", "d", "e", "f"]]]))).toContain("source x (url); b; c; d; and 2 more");
  });
  it("the page watch stores its records on a side branch and the health report is still written when the watch finds problems", () => {
    const steps = load("data-stale.yml").jobs.health.steps;
    const watchStep = steps.find((s) => /tools\/refresh\/watch\.mjs/.test(s.run ?? ""));
    expect(watchStep.run).toContain('--report "$RUNNER_TEMP/watch.md"');
    expect(text("data-stale.yml")).toContain("data-watch-state");
  });
});
