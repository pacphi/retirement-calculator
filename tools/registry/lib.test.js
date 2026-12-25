import { describe, expect, it } from "vitest";
import { validateMeta, validateRecord, validateSource, valueFor } from "./lib.mjs";
import { staleness } from "./stale.mjs";

const sources = { "irs.x": { publisher: "IRS", name: "X", url: "https://www.irs.gov/x" } };
const good = () => ({
  label: "Standard deduction", unit: "USD", tier: "B", confidence: "law", indexation: "cpi", cadence: "yearly",
  review_by: "2027-12-31", source: { id: "irs.x" }, values: { "2026-01-01": 16100 },
});

describe("validateRecord", () => {
  it("accepts a complete record", () => {
    expect(validateRecord("us.x", good(), sources)).toEqual([]);
  });
  it("requires a source for anything presented as law", () => {
    const r = good(); delete r.source;
    expect(validateRecord("us.x", r, sources).join()).toMatch(/requires a source/);
  });
  it("rejects a source id with no file", () => {
    const r = good(); r.source = { id: "nope" };
    expect(validateRecord("us.x", r, sources).join()).toMatch(/has no file under data\/sources/);
  });
  it("requires a rationale for an assumption, even when it cites a reference", () => {
    const r = { ...good(), tier: "D", confidence: "assumption" };
    expect(validateRecord("model.x", r, sources).join()).toMatch(/tier D \(assumption\) requires a rationale/);
    r.rationale = "A round figure.";
    expect(validateRecord("model.x", r, sources)).toEqual([]);
  });
  it("requires a rationale for an uncited estimate", () => {
    const r = { ...good(), tier: "C", confidence: "estimate" }; delete r.source;
    expect(validateRecord("place.x", r, sources).join()).toMatch(/requires a rationale/);
  });
  it("checks bounds and date order", () => {
    const r = { ...good(), bounds: { min: 20000 } };
    expect(validateRecord("us.x", r, sources).join()).toMatch(/below bounds\.min/);
    const o = { ...good(), values: { "2027-01-01": 1, "2026-01-01": 2 } };
    expect(validateRecord("us.x", o, sources).join()).toMatch(/oldest first/);
  });
  it("rejects unknown enum values and bad dates", () => {
    const r = { ...good(), tier: "Z", confidence: "vibes", review_by: "soon", values: { "2026-13-01": 1 } };
    const out = validateRecord("us.x", r, sources).join("\n");
    expect(out).toMatch(/tier must be/);
    expect(out).toMatch(/confidence must be/);
    expect(out).toMatch(/review_by must be/);
    expect(out).toMatch(/not a YYYY-MM-DD date/);
  });
});

describe("validateSource", () => {
  const src = () => ({
    publisher: "BLS", name: "CPI", kind: "api", url: "https://www.bls.gov/cpi/", docs: "https://www.bls.gov/developers/",
    endpoint: "https://api.bls.gov/publicAPI/v2/timeseries/data/", auth: { type: "api-key", env: "BLS_API_KEY" },
    terms: "Public domain.", tier: "A", cadence: "monthly", release_timing: "Mid-month", status: "documented",
    checked_how: "Read the FAQ.", prompt: "Check it.", job: "tools/refresh/jobs/bls-cpi.mjs", job_status: "untested",
  });
  it("accepts a complete API record", () => {
    expect(validateSource("bls.cpi", src())).toEqual([]);
  });
  it("requires an endpoint and docs for an API, and a named secret for a key", () => {
    const s = src(); delete s.endpoint; delete s.docs; s.auth = { type: "api-key" };
    const out = validateSource("bls.cpi", s).join("\n");
    expect(out).toMatch(/needs an endpoint/);
    expect(out).toMatch(/needs a docs link/);
    expect(out).toMatch(/auth\.env must name the secret/);
  });
  it("will not call a source verified without a date, or a job proven without saying how", () => {
    const s = { ...src(), status: "verified" }; delete s.job_status;
    const out = validateSource("bls.cpi", s).join("\n");
    expect(out).toMatch(/verified source needs a checked date/);
    expect(out).toMatch(/needs job_status/);
  });
});

describe("validateMeta", () => {
  it("checks version, base year and release date", () => {
    expect(validateMeta({ data_version: "2026.1", base_year: 2026, released: "2026-12-25" })).toEqual([]);
    expect(validateMeta({ data_version: "v1", base_year: "x", released: "today" })).toHaveLength(3);
  });
});

describe("valueFor", () => {
  const rec = { values: [["2025-01-01", 1], ["2026-07-01", 2], ["2028-01-01", 3]] };
  it("picks the last entry on or before the end of the year", () => {
    expect(valueFor(rec, 2025)).toEqual(["2025-01-01", 1]);
    expect(valueFor(rec, 2026)).toEqual(["2026-07-01", 2]);
    expect(valueFor(rec, 2027)).toEqual(["2026-07-01", 2]);
    expect(valueFor(rec, 2030)).toEqual(["2028-01-01", 3]);
    expect(valueFor(rec, 2000)).toEqual(["2025-01-01", 1]);
  });
});

describe("staleness report", () => {
  const registry = { params: {
    a: { label: "A", tier: "B", confidence: "law", reviewBy: "2026-12-31", nextExpected: "2026-11-15", lastVerified: "2026-12-25", file: "x.yaml" },
    b: { label: "B", tier: "C", confidence: "estimate", reviewBy: "2027-06-30", nextExpected: null, lastVerified: null, file: "y.yaml" },
  } };
  it("separates overdue, release-due and never-verified", () => {
    const r = staleness(registry, "2027-01-15");
    expect(r.overdue.map((x) => x.id)).toEqual(["a"]);
    expect(r.releaseDue.map((x) => x.id)).toEqual(["a"]);
    expect(r.neverVerified.map((x) => x.id)).toEqual(["b"]);
    expect(staleness(registry, "2026-01-01").overdue).toEqual([]);
  });
});
