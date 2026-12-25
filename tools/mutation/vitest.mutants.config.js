// Test configuration for the hand-written mutation check (tools/mutation/hand-mutants.mjs).
// It is the normal test configuration plus one small plugin: when the two environment
// variables below are set, the plugin serves a CHANGED copy of one source file to the tests.
// The file on disk is never touched.
import { appendFileSync, readFileSync } from "node:fs";
import { mergeConfig } from "vite";
import base from "../../vite.config.js";

const target = process.env.HAND_MUTANT_TARGET; // absolute path of the real source file
const source = process.env.HAND_MUTANT_SOURCE; // absolute path of the changed copy
const marker = process.env.HAND_MUTANT_MARKER; // a file the plugin writes to when the copy is served

const servesMutant = {
  name: "hand-mutant",
  enforce: "pre",
  load(id) {
    if (!target || !source) return null;
    if (id.split("?")[0] !== target) return null;
    if (marker) appendFileSync(marker, "served\n");
    return readFileSync(source, "utf8");
  },
};

export default mergeConfig(base, { plugins: [servesMutant] });
