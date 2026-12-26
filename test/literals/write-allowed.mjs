// Rewrites test/literals/allowed.json from the code as it is now. Run it only after deciding
// that each new number really belongs in code (see docs/constants-in-code.md):
//   node test/literals/write-allowed.mjs
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { literalCounts } from "./scan.js";

const here = dirname(fileURLToPath(import.meta.url));
const counts = literalCounts(resolve(here, "..", "..", "src", "finance"));
writeFileSync(join(here, "allowed.json"), `${JSON.stringify(counts, null, 2)}\n`);
console.log(`Wrote the allow-list for ${Object.keys(counts).length} files.`);
