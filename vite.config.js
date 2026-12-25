import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import pkg from "./package.json";

// Logic tests read a FROZEN copy of the parameter registry, so a data refresh can never
// break a formula test. `pnpm test:data` (vitest.data.config.js) checks the live file.
const frozenParams = fileURLToPath(new URL("./test/fixtures/params.frozen.json", import.meta.url));

export default defineConfig({
  // Project Pages serve from https://pacphi.github.io/retirement-calculator/,
  // so built asset URLs must be prefixed with that sub-path.
  base: "/retirement-calculator/",
  plugins: [react()],
  // Surface the package.json version to the app at build time. Substituted as a
  // string literal in both `vite build` and `vitest`, so the UI and tests agree.
  define: {
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(pkg.version),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.js"],
    exclude: ["**/node_modules/**", "**/dist/**", "test/data/**"],
    alias: [{ find: /^.*\/params\.generated\.json$/, replacement: frozenParams }],
  },
});
