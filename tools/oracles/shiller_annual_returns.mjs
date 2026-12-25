#!/usr/bin/env node
// Turn Robert Shiller's monthly US stock market data into yearly real total returns.
//
// Input : test/oracles/historical-returns/shiller-monthly.csv
//         A copy of data/data.csv from https://github.com/datasets/s-and-p-500 (the DataHub
//         "core" dataset, licence ODC-PDDL-1.0), which is a tidied copy of the workbook
//         Shiller publishes at https://shillerdata.com/. To refresh it, download that file
//         again and re-run this script. Never edit either file by hand.
// Output: test/oracles/historical-returns/annual-real-stock-returns.json
//
// Method, for each calendar year Y that has a January price for Y and Y+1 and twelve monthly
// dividend figures:
//   total return = (price in January Y+1 + dividends paid during Y) / price in January Y
//   dividends paid during Y = sum of the twelve monthly "annualised dividend" values / 12
//   real return  = total return x (CPI in January Y / CPI in January Y+1) - 1
// Shiller's monthly prices are averages of daily closes, so these are not exact
// calendar-year returns; they are the standard way this dataset is used for long-run work.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "oracles", "historical-returns");
const csv = readFileSync(join(dir, "shiller-monthly.csv"), "utf8");
const [header, ...lines] = csv.trim().split("\n");
const cols = header.split(",");
const col = (name) => cols.indexOf(name);
const iDate = col("Date"), iPrice = col("SP500"), iDiv = col("Dividend"), iCpi = col("Consumer Price Index");
if ([iDate, iPrice, iDiv, iCpi].includes(-1)) throw new Error("Unexpected columns in shiller-monthly.csv");

const byMonth = new Map();
for (const line of lines) {
  const f = line.split(",");
  byMonth.set(f[iDate].slice(0, 7), { price: f[iPrice], dividend: f[iDiv], cpi: f[iCpi] });
}
const num = (v) => (v === "" || v == null ? null : Number(v));

const years = [];
const firstYear = Number(lines[0].split(",")[iDate].slice(0, 4));
for (let y = firstYear; ; y++) {
  const start = byMonth.get(`${y}-01`);
  const end = byMonth.get(`${y + 1}-01`);
  if (!start || !end) break;
  let dividends = 0;
  let complete = true;
  for (let m = 1; m <= 12; m++) {
    const d = num(byMonth.get(`${y}-${String(m).padStart(2, "0")}`)?.dividend);
    if (d == null) { complete = false; break; }
    dividends += d / 12;
  }
  const p0 = num(start.price), p1 = num(end.price), c0 = num(start.cpi), c1 = num(end.cpi);
  if (!complete || [p0, p1, c0, c1].includes(null)) break; // stop at the first year Shiller has not finished
  const real = ((p1 + dividends) / p0) * (c0 / c1) - 1;
  years.push({ year: y, realTotalReturn: Number(real.toFixed(6)) });
}

const out = {
  kind: "generated",
  generator: "tools/oracles/shiller_annual_returns.mjs",
  source: "Robert Shiller, US stock market data (https://shillerdata.com/), via https://github.com/datasets/s-and-p-500 (data/data.csv), licence ODC-PDDL-1.0",
  inputFile: "test/oracles/historical-returns/shiller-monthly.csv",
  inputSha256: createHash("sha256").update(csv).digest("hex"),
  inputLastMonth: lines.at(-1).split(",")[iDate].slice(0, 7),
  what: "Real (after-inflation) total return of US large-company shares for each calendar year, January to January.",
  firstYear: years[0].year,
  lastYear: years.at(-1).year,
  years,
};
writeFileSync(join(dir, "annual-real-stock-returns.json"), `${JSON.stringify(out, null, 1)}\n`);
const geo = (rows) => Math.pow(rows.reduce((a, r) => a * (1 + r.realTotalReturn), 1), 1 / rows.length) - 1;
console.log(`Wrote ${years.length} years (${out.firstYear}-${out.lastYear}).`);
console.log(`Geometric mean real return, all years: ${(geo(years) * 100).toFixed(2)}%`);
console.log(`Geometric mean real return, 1900 on:  ${(geo(years.filter((r) => r.year >= 1900)) * 100).toFixed(2)}%`);
