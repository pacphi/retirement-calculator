// Keeps the README's factual claims in step with the registry (December 2026 audit, claims 1 and 17).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { listParamIds, param } from "./registry.js";

// Vitest runs from the repository root.
const readme = readFileSync(resolve(process.cwd(), "README.md"), "utf8");

describe("README claims", () => {
  it("states the number of places the registry really has", () => {
    const places = param("places.index").length;
    expect(readme).toContain(`across ${places} places`);
    expect(readme).not.toMatch(/\b14 locations\b/);
  });

  it("names every pension system in the registry", () => {
    // "generic" holds the settings for a pension the user types in by hand; it is not a named system.
    const systems = new Set(listParamIds().filter((id) => id.startsWith("pension.")).map((id) => id.split(".")[1]));
    systems.delete("generic");
    expect(systems.size).toBe(8);
    for (const name of ["Washington DRS", "FERS", "CalSTRS", "CalPERS", "Texas TRS", "NYSTRS", "Ohio STRS", "military"]) {
      expect(readme, name).toContain(name);
    }
    expect(readme).toContain("one of eight public systems");
  });

  it("does not claim every formula is sourced, and points to the lists of numbers and assumptions", () => {
    expect(readme).not.toMatch(/Every formula traces back to a public source/);
    expect(readme).not.toMatch(/behind every assumption/);
    for (const link of ["docs/data/parameters.md", "docs/data/assumptions.md", "docs/data/sources.md", "data/README.md"]) {
      expect(readme, link).toContain(link);
    }
  });

  it("does not oversell the tax, guardrail and spending-shape features", () => {
    expect(readme).not.toMatch(/taxed right/);
    // The README and the in-app note must describe the taxable account the same way.
    expect(readme).toMatch(/taxed as a long-term capital gain at the federal 0%, 15% and 20% rates/);
    expect(readme).toMatch(/Not counted: yearly tax on its dividends and interest, the 3\.8% investment-income surtax/);
    expect(readme).not.toMatch(/Not counted yet: tax on money taken from the taxable account/);
    expect(readme).toMatch(/simple spending guardrails/);
    expect(readme).toMatch(/spending that eases with age/);
  });
});
