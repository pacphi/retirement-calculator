import { DATA_RELEASED } from "../../data/registry.js";

/**
 * The one place the app reads "today" (YYYY-MM-DD). It is used only to decide whether
 * data is past its review date. Under test it returns the data release date instead of
 * the clock, so every test run sees the same day.
 */
export function currentDateISO() {
  if (import.meta.env?.MODE === "test") return DATA_RELEASED;
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
