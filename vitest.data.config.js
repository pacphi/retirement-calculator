import { defineConfig } from "vitest/config";

// Checks that run against the LIVE parameter registry (no frozen alias): the committed
// build matches its YAML sources, every record is valid, and the engine still behaves
// sensibly on today's data. Run with `pnpm test:data`.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/data/**/*.test.js"],
  },
});
