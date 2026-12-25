import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReportDocument } from "./ReportDocument.jsx";
import { DATA_VERSION } from "../data/registry.js";

describe("ReportDocument (the printed or saved report)", () => {
  it("is stamped with the data version it was made from", () => {
    render(<ReportDocument verdict={<div>verdict</div>} sections={[{ id: "a", num: 1, title: "One", render: () => <div>body</div> }]} />);
    expect(screen.getByTestId("data-as-of")).toHaveTextContent(`Data version ${DATA_VERSION}`);
    expect(screen.getByText("body")).toBeInTheDocument();
  });
});
