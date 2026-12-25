const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-25" -> "Dec 25, 2026". No locale or time zone involved, so it never shifts a day. */
export function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return "";
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

/** A short, honest rendering of a single value. Tables and lists return null (the label says what they are). */
export function fmtValue(value, unit) {
  if (typeof value !== "number") return null;
  if (unit === "USD") return `$${value.toLocaleString("en-US")}`;
  if (unit === "rate" || unit === "share") return `${+(value * 100).toFixed(2)}%`;
  return String(value);
}
