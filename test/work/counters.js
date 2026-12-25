// Counts the engine's work so speed can be checked without a clock.
//
// A test wraps three modules with `countedExports` (through vi.mock) and every call the rest of
// the engine makes into them is counted by name:
//   - src/data/registry.js   value lookups and provenance lookups
//   - src/finance/tax.js     federal tax calculations
//   - src/finance/simulate.js one count per simulate() run, plus the years it produced
// Calls a module makes to itself are not counted (they do not go through the wrapper).
export const work = { calls: {}, simulatedYears: 0 };

export function resetWork() {
  work.calls = {};
  work.simulatedYears = 0;
}

/** Wrap every function a module exports so each call adds one to work.calls["<module>.<name>"]. */
export function countedExports(moduleName, real, { onResult = {} } = {}) {
  const out = { ...real };
  for (const [name, value] of Object.entries(real)) {
    if (typeof value !== "function") continue;
    const key = `${moduleName}.${name}`;
    out[name] = (...args) => {
      work.calls[key] = (work.calls[key] ?? 0) + 1;
      const result = value(...args);
      if (onResult[name]) onResult[name](result);
      return result;
    };
  }
  return out;
}

const sum = (prefix, names) => names.reduce((n, name) => n + (work.calls[`${prefix}.${name}`] ?? 0), 0);

// Reading a value. Cheap by design.
export const VALUE_LOOKUPS = ["param", "paramEntry", "paramIndexation", "hasParam", "realIndexFactor"];
// Reading where a value comes from. Meant for the screen, never for the yearly loop: the slow
// build that reached pull request #74 was one of these inside the tax loop.
export const PROVENANCE_LOOKUPS = ["paramMeta", "provenance", "sourceMeta", "sourcesFor", "assumptionsList", "requiredAttributions", "staleSummary", "staleParamIds", "isStale", "isSoft", "listParamIds"];

/** A summary of the counted work, per simulated year where that makes sense. */
export function workSummary() {
  const years = work.simulatedYears;
  const valueLookups = sum("registry", VALUE_LOOKUPS);
  const provenanceLookups = sum("registry", PROVENANCE_LOOKUPS);
  const taxYears = work.calls["tax.calculateFederalTaxYear"] ?? 0;
  return {
    simulations: work.calls["simulate.simulate"] ?? 0,
    simulatedYears: years,
    valueLookups,
    provenanceLookups,
    federalTaxYears: taxYears,
    valueLookupsPerYear: years ? valueLookups / years : 0,
    federalTaxYearsPerYear: years ? taxYears / years : 0,
  };
}
