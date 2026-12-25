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
  it("nothing merges or approves a pull request by itself", () => {
    for (const f of files) {
      expect(text(f), f).not.toMatch(/gh pr merge|--auto\b|gh pr review|automerge/i);
    }
  });
  it("the refresh workflow passes every key a source record names", () => {
    const { sources } = loadSources(join(root, "data"));
    const env = load("data-refresh.yml").jobs.refresh.steps.find((s) => s.id === "run").env;
    for (const s of Object.values(sources)) {
      if (s.auth?.type === "none") continue;
      expect(env[s.auth.env], `${s.id} needs ${s.auth.env} in data-refresh.yml`).toBe(`\${{ secrets.${s.auth.env} }}`);
    }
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
