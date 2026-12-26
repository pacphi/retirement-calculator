import { describe, expect, it } from "vitest";
import { BASE_YEAR, param, paramEntry, paramMeta } from "../../data/registry.js";

// The note under the place list quotes Medicare's Part B premium. It must come from the
// registry for the data's base year, never from text typed into the component.
describe("Medicare Part B premium in the registry", () => {
  const ID = "us.health.medicare.part_b_premium";

  it("is an official figure with a CMS source", () => {
    const meta = paramMeta(ID);
    expect(meta.confidence).toBe("official");
    expect(meta.source.id).toBe("cms.part-b-premium");
  });

  it("gives the base year's premium by default and the next year's when asked", () => {
    expect(param(ID)).toBe(param(ID, BASE_YEAR));
    expect(param(ID, 2026)).toBe(202.9);
    expect(param(ID, 2027)).toBe(209.4);
    expect(paramEntry(ID, 2027).effective).toBe("2027-01-01");
  });
});
