// The engine's work budget. These ceilings are OUR CHOICE, not measurements of anything
// outside the project: each is roughly one and a half times the highest count measured on
// the two built-in households on 2026-12-25 (figures in docs/performance.md). They exist to
// catch a change that makes every simulated year do much more work, before a user's phone does.
//
// Raising one on purpose is fine: change the number here and the table in docs/performance.md
// in the same pull request, and say why in the commit.
export const WORK_BUDGET = {
  // Value lookups in the registry per simulated year (highest measured: 162).
  valueLookupsPerYear: 250,
  // Federal tax calculations per simulated year: the withdrawal solver tries several
  // withdrawals for each year (highest measured: 26.2).
  federalTaxYearsPerYear: 40,
  // Provenance lookups (where a number comes from) made by the engine. These are for the
  // screen. One of them inside the yearly tax loop made a 1,000-path simulation 14 times
  // slower in pull request #74, so the engine's allowance is none at all.
  provenanceLookups: 0,
};
