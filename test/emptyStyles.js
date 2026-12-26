// jsdom (29.1.1, the version in use) keeps a style sheet in `document.styleSheets` after its
// <style> element leaves the page as part of a larger removed subtree, which is how React
// unmounts. Each rendered app left two sheets (31 rules) behind. Testing Library's role
// queries read computed styles, and jsdom walks every rule of every sheet for each element, so
// finding a button got slower with every test in a file: 15 lookups took about 0.9 s in the
// first test of RetirementCalculator.test.jsx and about 5.8 s after 100 earlier renders.
//
// Emptying each <style> while it is still on the page drops its rules, so whatever jsdom
// keeps is an empty sheet. Call this before unmounting. Nothing is asserted after it runs.
// Tests marked `@vitest-environment node` have no page; there is nothing to do for them.
export function emptyStyleElements(doc = globalThis.document) {
  if (!doc) return;
  for (const el of doc.querySelectorAll("style")) el.textContent = "";
}

/** Rules jsdom would walk for a computed style: the measure the guard test watches. */
export const styleRuleCount = (doc = document) => [...doc.styleSheets].reduce((n, sheet) => n + sheet.cssRules.length, 0);
