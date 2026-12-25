import { describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { emptyStyleElements, styleRuleCount } from "./emptyStyles.js";

// A guard on test speed that counts work instead of timing it. Role queries cost time in
// proportion to the style rules jsdom holds, so the count must not grow from test to test.
const Page = () => (
  <div>
    <style>{".a{color:red} .b{color:blue} .c{display:none}"}</style>
    <button className="a">Go</button>
  </div>
);

describe("style rules left behind between tests", () => {
  it("jsdom keeps the rules of an unmounted page (the reason the teardown step exists)", () => {
    const before = styleRuleCount();
    render(<Page />);
    cleanup();
    // If this ever becomes `before`, jsdom has fixed the leak and emptyStyles.js can go.
    expect(styleRuleCount()).toBe(before + 3);
  });

  it("emptying the styles before unmounting leaves no rules behind, however many pages were rendered", () => {
    const before = styleRuleCount();
    for (let i = 0; i < 20; i += 1) {
      render(<Page />);
      expect(styleRuleCount()).toBe(before + 3);
      emptyStyleElements();
      cleanup();
    }
    expect(styleRuleCount()).toBe(before);
  });

  it("does nothing, and does not throw, where there is no page (tests that run in plain Node)", () => {
    expect(() => emptyStyleElements(undefined)).not.toThrow();
  });
});
