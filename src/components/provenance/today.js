import { DATA_RELEASED } from "../../data/registry.js";

/**
 * This file is the one place the app reads the clock.
 *
 * "Today" (YYYY-MM-DD) is used only to decide whether data is past its review date. Under
 * test it returns the data release date instead of the clock, so every test run sees the
 * same day.
 */
export function currentDateISO() {
  if (import.meta.env?.MODE === "test") return DATA_RELEASED;
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * "Now" as an ISO date-time, used only to stamp a saved profile. Reads the same clock as
 * currentDateISO(), and like it returns a fixed value under test (midnight UTC on the data
 * release date).
 */
export function currentTimestampISO() {
  if (import.meta.env?.MODE === "test") return `${DATA_RELEASED}T00:00:00.000Z`;
  return new Date().toISOString();
}
