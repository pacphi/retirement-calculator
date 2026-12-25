// @vitest-environment node
// Tests for the bulk secret loader. The GitHub CLI is never called: every command goes to a
// fake runner that records what it was given. The "keys" here are made-up strings.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSources } from "../registry/lib.mjs";
import {
  checkSecrets, declaredSecrets, EXAMPLE_FILE, exampleFile, fileProblems, loadSecrets, parseEnvFile, parseSecretList, planSecrets, repoFromRemote,
} from "./secrets.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const { sources } = loadSources(join(root, "data"));
const declared = declaredSecrets(sources);
const FAKE = "made-up-value-0123456789";

const fakeRunner = (answers = {}) => {
  const calls = [];
  const run = (cmd, args, opts = {}) => {
    calls.push({ cmd, args, input: opts.input });
    const key = args.slice(0, 2).join(" ");
    return answers[key]?.(args) ?? { status: 0, stdout: "", stderr: "" };
  };
  return { run, calls };
};
const base = (over = {}) => ({
  declared, fileText: `BLS_API_KEY=${FAKE}\nBEA_API_KEY=\n`, filePath: "/home/me/.env.data-keys", tracked: false, mode: 0o100600,
  platform: "linux", repo: "pacphi/retirement-calculator", ...over,
});

describe("declaredSecrets: the allowed names come from data/sources", () => {
  it("lists every key a source names, with the ones to register first on top", () => {
    const names = declared.map((d) => d.name);
    for (const s of Object.values(sources)) if (s.auth?.type !== "none") expect(names, s.id).toContain(s.auth.env);
    expect(declared.filter((d) => d.priority === "first").map((d) => d.name)).toEqual(["BEA_API_KEY", "BLS_API_KEY", "HUD_API_TOKEN"]);
    expect(declared.find((d) => d.name === "BLS_API_KEY").sources).toEqual(["bls.public-data-api"]);
  });
  it("includes the optional workflow token, marked as not a data source", () => {
    expect(declared.find((d) => d.name === "DATA_REFRESH_TOKEN")).toMatchObject({ workflow: true, optional: true, sources: [] });
  });
});

describe("parseEnvFile", () => {
  it("reads NAME=value lines, export, quotes, comments and blanks", () => {
    const { entries, errors } = parseEnvFile(`# keys\n\nA_KEY=abc\nexport B_KEY="d e f"\nC_KEY='x#y'\nD_KEY=\nE_KEY=val # note\n`);
    expect(errors).toEqual([]);
    expect(entries.map((e) => [e.name, e.value])).toEqual([["A_KEY", "abc"], ["B_KEY", "d e f"], ["C_KEY", "x#y"], ["D_KEY", ""], ["E_KEY", "val"]]);
  });
  it("reports a line it cannot read and a name given twice, without echoing the line", () => {
    const { errors } = parseEnvFile(`A_KEY=1\nthis is ${FAKE}\nA_KEY=2\n`);
    expect(errors).toEqual(["line 2: not NAME=value", "line 3: A_KEY appears twice"]);
    expect(errors.join()).not.toContain(FAKE);
  });
});

describe("planSecrets", () => {
  it("refuses a name no source declares", () => {
    const plan = planSecrets({ entries: [{ name: "BLS_API_KEY", value: "x" }, { name: "BLS_APIKEY", value: "y" }], declared });
    expect(plan.errors.join()).toMatch(/not declared by any source under data\/sources: BLS_APIKEY/);
  });
  it("lists what will be set and what is still missing", () => {
    const plan = planSecrets({ entries: [{ name: "BLS_API_KEY", value: "x" }, { name: "BEA_API_KEY", value: "" }], declared });
    expect(plan.errors).toEqual([]);
    expect(plan.toSet).toEqual(["BLS_API_KEY"]);
    expect(plan.empty).toEqual(["BEA_API_KEY"]);
    expect(plan.notInFile).toEqual(expect.arrayContaining(["BEA_API_KEY", "HUD_API_TOKEN", "FRED_API_KEY"]));
  });
  it("--only narrows the list and rejects a name with no value or an unknown name", () => {
    const entries = [{ name: "BLS_API_KEY", value: "x" }, { name: "BEA_API_KEY", value: "y" }];
    expect(planSecrets({ entries, declared, only: ["BEA_API_KEY"] }).toSet).toEqual(["BEA_API_KEY"]);
    expect(planSecrets({ entries, declared, only: ["HUD_API_TOKEN"] }).errors.join()).toMatch(/HUD_API_TOKEN has no value/);
    expect(planSecrets({ entries, declared, only: ["NOPE"] }).errors.join()).toMatch(/does not declare: NOPE/);
  });
});

describe("fileProblems: when the keys file must not be read", () => {
  it("refuses a file git tracks, and says how to untrack it", () => {
    expect(fileProblems({ path: ".env.data-keys", tracked: true, mode: 0o100600, platform: "linux" }).join()).toMatch(/tracked by git.*git rm --cached \.env\.data-keys/);
  });
  it("refuses a file other users can read, and gives the chmod command", () => {
    expect(fileProblems({ path: "k", tracked: false, mode: 0o100644, platform: "linux" }).join()).toMatch(/chmod 600 k/);
    expect(fileProblems({ path: "k", tracked: false, mode: 0o100640, platform: "linux" }).join()).toMatch(/chmod 600 k/);
    expect(fileProblems({ path: "k", tracked: false, mode: 0o100600, platform: "linux" })).toEqual([]);
  });
  it("does not judge file modes on Windows", () => {
    expect(fileProblems({ path: "k", tracked: false, mode: 0o100666, platform: "win32" })).toEqual([]);
  });
});

describe("loadSecrets", () => {
  it("hands each value to gh on standard input, never on the command line, and prints no value", () => {
    const { run, calls } = fakeRunner();
    const { ok, lines } = loadSecrets(base({ run }));
    expect(ok).toBe(true);
    expect(calls).toEqual([{ cmd: "gh", args: ["secret", "set", "BLS_API_KEY", "--repo", "pacphi/retirement-calculator"], input: FAKE }]);
    expect(JSON.stringify(calls.map((c) => c.args))).not.toContain(FAKE);
    expect(lines.join("\n")).not.toContain(FAKE);
    expect(lines.join("\n")).toContain("BLS_API_KEY  set  (unlocks bls.public-data-api)");
    expect(lines.join("\n")).toMatch(/BEA_API_KEY\s+REGISTER FIRST\s+https:\/\/apps\.bea\.gov\/api\/signup\//);
  });
  it("a dry run calls nothing and shows names and what they unlock, never values", () => {
    const { run, calls } = fakeRunner();
    const { ok, lines } = loadSecrets(base({ run, dryRun: true }));
    expect(ok).toBe(true);
    expect(calls).toEqual([]);
    expect(lines[0]).toBe("Would load 1 secret into pacphi/retirement-calculator:");
    expect(lines.join("\n")).toContain("BLS_API_KEY  (unlocks bls.public-data-api)");
    expect(lines.join("\n")).not.toContain(FAKE);
  });
  it("refuses a tracked or readable file before reading a single key", () => {
    const { run, calls } = fakeRunner();
    for (const over of [{ tracked: true }, { mode: 0o100644 }]) {
      const { ok, lines } = loadSecrets(base({ run, ...over }));
      expect(ok).toBe(false);
      expect(lines[0]).toBe("Refusing to read the keys file:");
      expect(lines.join("\n")).not.toContain(FAKE);
    }
    expect(calls).toEqual([]);
  });
  it("loads nothing at all when one name is unknown", () => {
    const { run, calls } = fakeRunner();
    const { ok, lines } = loadSecrets(base({ run, fileText: `BLS_API_KEY=${FAKE}\nTYPO_KEY=${FAKE}\n` }));
    expect(ok).toBe(false);
    expect(calls).toEqual([]);
    expect(lines.join("\n")).toMatch(/TYPO_KEY/);
    expect(lines.join("\n")).not.toContain(FAKE);
  });
  it("reports a failure from gh without the value, and keeps going", () => {
    const { run, calls } = fakeRunner({ "secret set": (args) => (args[2] === "BLS_API_KEY" ? { status: 1, stdout: "", stderr: `HTTP 403: cannot set (${FAKE})` } : null) });
    const { ok, lines } = loadSecrets(base({ run, fileText: `BLS_API_KEY=${FAKE}\nBEA_API_KEY=other-made-up\n` }));
    expect(ok).toBe(false);
    expect(calls).toHaveLength(2);
    expect(lines.join("\n")).toContain("BLS_API_KEY  FAILED: HTTP 403: cannot set (***)");
    expect(lines.join("\n")).toContain("BEA_API_KEY  set");
    expect(lines.join("\n")).not.toContain(FAKE);
  });
  it("needs to know the repository", () => {
    expect(loadSecrets(base({ run: fakeRunner().run, repo: null })).lines.join()).toMatch(/--repo owner\/name/);
  });
});

describe("checkSecrets", () => {
  it("compares declared names with what GitHub lists, and fails while a first-priority key is missing", () => {
    const { run } = fakeRunner({ "secret list": () => ({ status: 0, stdout: JSON.stringify([{ name: "BLS_API_KEY" }, { name: "SOMETHING_ELSE" }]), stderr: "" }) });
    const { ok, lines } = checkSecrets({ declared, repo: "o/r", run });
    expect(ok).toBe(false);
    expect(lines.join("\n")).toMatch(/set\s+BLS_API_KEY/);
    expect(lines.join("\n")).toMatch(/MISSING\s+BEA_API_KEY\s+\(register first\)/);
    expect(lines.join("\n")).toContain("On GitHub but not named by any source (not touched): SOMETHING_ELSE");
    expect(lines.at(-1)).toMatch(/^2 keys to register first are missing/);
  });
  it("passes once every first-priority key is set, and reads the plain listing too", () => {
    const { run } = fakeRunner({ "secret list": (args) => (args.includes("--json") ? { status: 1, stdout: "", stderr: "unknown flag" } : { status: 0, stdout: "BLS_API_KEY\tUpdated 2026-12-25\nBEA_API_KEY\tUpdated 2026-12-25\nHUD_API_TOKEN\tUpdated 2026-12-25\n", stderr: "" }) });
    expect(checkSecrets({ declared, repo: "o/r", run }).ok).toBe(true);
    expect(parseSecretList("A_KEY  Updated\nB_KEY  Updated\n")).toEqual(["A_KEY", "B_KEY"]);
  });
});

describe("repoFromRemote", () => {
  it("reads owner/name from the usual address forms", () => {
    expect(repoFromRemote("https://github.com/pacphi/retirement-calculator\n")).toBe("pacphi/retirement-calculator");
    expect(repoFromRemote("git@github.com:pacphi/retirement-calculator.git")).toBe("pacphi/retirement-calculator");
    expect(repoFromRemote("")).toBeNull();
  });
});

describe("the example keys file", () => {
  it("is generated from the source records, holds every declared name and no value", () => {
    const text = exampleFile(declared);
    expect(readFileSync(join(root, EXAMPLE_FILE), "utf8"), "run: pnpm data:secrets -- --write-example").toBe(text);
    const { entries, errors } = parseEnvFile(text);
    expect(errors).toEqual([]);
    expect(entries.map((e) => e.name).sort()).toEqual(declared.map((d) => d.name).sort());
    for (const e of entries) expect(e.value, e.name).toBe("");
  });
  it("the real keys file is ignored by git and the example is not", () => {
    const ignore = readFileSync(join(root, ".gitignore"), "utf8");
    expect(ignore).toMatch(/^\.env\.data-keys$/m);
    expect(ignore).toMatch(/^\*\.data-keys$/m);
    expect(ignore).toMatch(/^!\.env\.data-keys\.example$/m);
  });
});
