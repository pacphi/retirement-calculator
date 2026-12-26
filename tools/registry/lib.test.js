import { describe, expect, it } from "vitest";
import { EVIDENCE_METHODS, validateMeta, validateRecord, validateSource, valueFor, verifiedCell } from "./lib.mjs";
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
  it("an official series' bounds must say where they come from", () => {
    const a = (bounds) => ({ ...good(), tier: "A", confidence: "official", values: { "2026-01-01": 100 }, bounds });
    const why = "Worked out by the rule in the settings file.";
    expect(validateRecord("econ.x", a({ min: 20, max: 250, max_change_pct: 10, basis: "derived", why }), sources)).toEqual([]);
    expect(validateRecord("econ.x", a({ min: 20, max: 250 }), sources).join()).toMatch(/tier A parameter's bounds need basis \(derived \| judgment\) and why/);
    expect(validateRecord("econ.x", a({ min: 20, max: 250, basis: "guess", why }), sources).join()).toMatch(/bounds\.basis must be one of derived, judgment/);
    expect(validateRecord("econ.x", a({ min: 20, max: 250, basis: "judgment", why: "because" }), sources).join()).toMatch(/bounds\.why must be a sentence/);
    expect(validateRecord("econ.x", a({ min: 20, max: 250, basis: "derived", why, wiggle: 3 }), sources).join()).toMatch(/bounds\.wiggle is not a known bound/);
    // Other tiers may leave the basis out.
    expect(validateRecord("us.x", { ...good(), bounds: { min: 1000 } }, sources)).toEqual([]);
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

describe("evidence: what was looked at when a value was verified (optional)", () => {
  const withEvidence = (ev, lastVerified = "2026-12-25") => ({ ...good(), last_verified: lastVerified, evidence: ev });
  const complete = { url: "https://www.irs.gov/x", captured: "2026-12-25", method: "raw-page", quote: "the standard deduction rises to $16,100" };

  it("is not required: a record without it is valid", () => {
    expect(validateRecord("us.x", good(), sources)).toEqual([]);
  });
  it("accepts a complete block, with or without a quote, for each way of reading", () => {
    expect(validateRecord("us.x", withEvidence(complete), sources)).toEqual([]);
    for (const method of EVIDENCE_METHODS) {
      expect(validateRecord("us.x", withEvidence({ url: complete.url, captured: complete.captured, method }), sources), method).toEqual([]);
    }
  });
  it("needs an https address, a capture date and a known way of reading", () => {
    const errs = validateRecord("us.x", withEvidence({ url: "irs.gov/x", captured: "last week", method: "memory" }), sources).join("\n");
    expect(errs).toMatch(/evidence\.url must be an https URL/);
    expect(errs).toMatch(/evidence\.captured must be a YYYY-MM-DD date/);
    expect(errs).toMatch(/evidence\.method must be one of raw-page, api-response, screenshot, summary-tool/);
  });
  it("rejects unknown fields, an empty quote and a quote long enough to be a copy of the page", () => {
    expect(validateRecord("us.x", withEvidence({ ...complete, screenshot_path: "x.png" }), sources).join()).toMatch(/evidence\.screenshot_path is not a known field/);
    expect(validateRecord("us.x", withEvidence({ ...complete, quote: "  " }), sources).join()).toMatch(/evidence\.quote must be text, or left out/);
    expect(validateRecord("us.x", withEvidence({ ...complete, quote: "x".repeat(301) }), sources).join()).toMatch(/at most 300 characters/);
  });
  it("cannot stand in for a verification date, or be newer than it", () => {
    expect(validateRecord("us.x", withEvidence(complete, null), sources).join()).toMatch(/evidence without last_verified/);
    expect(validateRecord("us.x", withEvidence({ ...complete, captured: "2026-12-26" }), sources).join()).toMatch(/evidence\.captured is later than last_verified/);
  });
  it("the parameters page says how a value was read only when the record says so", () => {
    expect(verifiedCell({ lastVerified: null })).toBe("not verified");
    expect(verifiedCell({ lastVerified: "2026-12-25" })).toBe("2026-12-25");
    expect(verifiedCell({ lastVerified: "2026-12-25", evidence: { method: "summary-tool" } })).toBe("2026-12-25<br>read through a summary tool");
    expect(verifiedCell({ lastVerified: "2026-12-25", evidence: { method: "raw-page" } })).toBe("2026-12-25<br>read at the page");
  });
});

describe("validateSource", () => {
  const src = () => ({
    publisher: "BLS", name: "CPI", kind: "api", url: "https://www.bls.gov/cpi/", docs: "https://www.bls.gov/developers/",
    endpoint: "https://api.bls.gov/publicAPI/v2/timeseries/data/", auth: { type: "api-key", env: "BLS_API_KEY" },
    terms: "Public domain.", tier: "A", cadence: "monthly", release_timing: "Mid-month", status: "documented",
    checked_how: "Read the FAQ.", prompt: "Check it.", job: "tools/refresh/jobs/bls-cpi.mjs", job_status: "untested",
    signup: { url: "https://data.bls.gov/registrationEngine/", priority: "first", steps: null, unlocks: "Consumer prices.", read_from: "The FAQ." },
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
  it("will not call a job live-tested without the run that proved it", () => {
    const run = { date: "2026-12-26", run: "https://github.com/o/r/actions/runs/1", result: "Answered; 6 figures read, all equal to the values on file." };
    expect(validateSource("bls.cpi", { ...src(), job_status: "live-tested", job_live_run: run })).toEqual([]);
    expect(validateSource("bls.cpi", { ...src(), job_status: "live-tested" }).join("\n")).toMatch(/live-tested needs job_live_run/);
    const bad = validateSource("bls.cpi", { ...src(), job_status: "live-tested", job_live_run: { date: "yesterday", run: "run 1", result: "ok", by: "me" } }).join("\n");
    expect(bad).toMatch(/job_live_run\.date must be a date/);
    expect(bad).toMatch(/job_live_run\.run must be the https address/);
    expect(bad).toMatch(/job_live_run\.result must say what the job did/);
    expect(bad).toMatch(/job_live_run\.by is not a known field/);
    // The evidence cannot be attached to a job that does not claim it, or to a source with no job.
    expect(validateSource("bls.cpi", { ...src(), job_live_run: run }).join("\n")).toMatch(/only for a source whose job_status is live-tested/);
    expect(validateSource("bls.cpi", { ...src(), job: null, job_live_run: run }).join("\n")).toMatch(/only for a source with a job/);
  });
});

describe("validateSource: a keyed source must say how to get the key", () => {
  const keyed = () => ({
    publisher: "BLS", name: "CPI", kind: "api", url: "https://www.bls.gov/cpi/", docs: "https://www.bls.gov/developers/",
    endpoint: "https://api.bls.gov/publicAPI/v2/timeseries/data/", auth: { type: "api-key", env: "BLS_API_KEY" },
    terms: "Public domain.", tier: "A", cadence: "monthly", release_timing: "Mid-month", status: "documented",
    checked_how: "Read the FAQ.", prompt: "Check it.", job: null,
    signup: { url: "https://data.bls.gov/registrationEngine/", priority: "first", steps: ["Open the page.", "Enter your email."], what_you_get: "A key by email.", cost: null, renewal: "Yearly.", where_used: "registrationkey", unlocks: "Consumer prices.", read_from: "The FAQ, read 2026-12-25." },
  });
  it("accepts a complete sign-up block, with null where the publisher's page was silent", () => {
    expect(validateSource("bls.cpi", keyed())).toEqual([]);
  });
  it("requires the block, its priority, what it unlocks and where the steps were read", () => {
    const none = keyed(); delete none.signup;
    expect(validateSource("bls.cpi", none).join()).toMatch(/needs a signup block/);
    const thin = keyed(); thin.signup = { url: "ftp://x", priority: "soon", steps: [] };
    const out = validateSource("bls.cpi", thin).join("\n");
    expect(out).toMatch(/signup\.url must be an https URL or null/);
    expect(out).toMatch(/signup\.priority must be one of first, later/);
    expect(out).toMatch(/signup\.steps must be a list of sentences or null/);
    expect(out).toMatch(/signup\.unlocks is required/);
    expect(out).toMatch(/signup\.read_from is required/);
  });
  it("refuses a sign-up block on a source that needs no key", () => {
    const s = keyed(); s.auth = { type: "none", env: null };
    expect(validateSource("bls.cpi", s).join()).toMatch(/signup is only for a source that needs a key/);
  });
  it("checks each documented probe request", () => {
    const s = keyed();
    s.probes = [{ name: "one-series", method: "POST", url: "https://api.bls.gov/publicAPI/v2/timeseries/data/", read_from: "Signature page." }];
    expect(validateSource("bls.cpi", s)).toEqual([]);
    s.probes = [{ name: "Bad Name", method: "DELETE", url: "http://x" }];
    const out = validateSource("bls.cpi", s).join("\n");
    expect(out).toMatch(/probes\[0\]\.name/);
    expect(out).toMatch(/probes\[0\]\.method must be GET or POST/);
    expect(out).toMatch(/probes\[0\]\.url must be an https URL/);
    expect(out).toMatch(/probes\[0\]\.read_from/);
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
