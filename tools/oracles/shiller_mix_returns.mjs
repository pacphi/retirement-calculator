#!/usr/bin/env node
// Measure how much a mix of US shares and 10-year Treasury bonds has swung from year to year.
//
// Input : test/oracles/historical-returns/shiller-monthly.csv (see shiller_annual_returns.mjs)
// Output: test/oracles/historical-returns/mix-real-returns.json
//
// The registry's "yearly swing" for each return preset (model.returns.volatility.<preset>) is
// the figure this script prints for that preset's stock share. A test compares the two, so the
// parameter cannot drift from the data. Never edit the output by hand.
//
// Method, for each calendar year Y from 1900 to the last year Shiller has finished:
//   share return = (price in January Y+1 + dividends paid during Y) / price in January Y
//   bond return  = the return on a 10-year Treasury bought at par in January Y and sold in
//                  January Y+1 as a 9-year bond at the new yield:
//                    y0 + (y0 / y1) x (1 - (1 + y1)^-9) + (1 + y1)^-9 - 1
//                  where y0 and y1 are Shiller's "Long Interest Rate" in January Y and Y+1.
//   both are deflated by the change in the Consumer Price Index, January to January.
//   mix return   = stock share x share return + (1 - stock share) x bond return
//                  (the mix is put back to its target once a year).
//   yearly swing = the standard deviation of log(1 + mix return), which is the quantity the
//                  what-if simulation samples with (src/finance/monteCarlo.js).
//
// What to keep in mind:
//   * The bond return is an APPROXIMATION from the yield series; Shiller's file has no bond
//     price index. It ignores coupon reinvestment within the year and the shape of the curve.
//   * Shiller's monthly figures are averages of daily values, which smooths year-to-year swings
//     a little. Read the results as estimates, not measurements to the decimal.
//   * The past need not repeat.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "oracles", "historical-returns");
const csv = readFileSync(join(dir, "shiller-monthly.csv"), "utf8");
const [header, ...lines] = csv.trim().split("\n");
const cols = header.split(",");
const col = (name) => { const i = cols.indexOf(name); if (i < 0) throw new Error(`Missing column ${name}`); return i; };
const iDate = col("Date"), iPrice = col("SP500"), iDiv = col("Dividend"), iCpi = col("Consumer Price Index"), iRate = col("Long Interest Rate");
const byMonth = new Map(lines.map((l) => { const f = l.split(","); return [f[iDate].slice(0, 7), f]; }));
const num = (v) => (v === "" || v == null ? null : Number(v));

const FIRST_YEAR = 1900;
const years = [];
for (let y = FIRST_YEAR; ; y++) {
  const a = byMonth.get(`${y}-01`), b = byMonth.get(`${y + 1}-01`);
  if (!a || !b) break;
  let dividends = 0, complete = true;
  for (let m = 1; m <= 12; m++) {
    const d = num(byMonth.get(`${y}-${String(m).padStart(2, "0")}`)?.[iDiv]);
    if (d == null) { complete = false; break; }
    dividends += d / 12;
  }
  const p0 = num(a[iPrice]), p1 = num(b[iPrice]), c0 = num(a[iCpi]), c1 = num(b[iCpi]), y0 = num(a[iRate]) / 100, y1 = num(b[iRate]) / 100;
  if (!complete || [p0, p1, c0, c1].includes(null) || !(y0 > 0) || !(y1 > 0)) break;
  const deflate = c0 / c1;
  const stock = ((p1 + dividends) / p0) * deflate - 1;
  const bondPrice = (y0 / y1) * (1 - Math.pow(1 + y1, -9)) + Math.pow(1 + y1, -9);
  const bond = (y0 + bondPrice) * deflate - 1;
  years.push({ year: y, stock, bond });
}

export const STOCK_SHARES = [0, 0.4, 0.6, 0.8, 1];
const stats = (xs) => {
  const n = xs.length;
  const logs = xs.map((x) => Math.log(1 + x));
  const mean = logs.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(logs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
  return { yearlyReturn: Number((Math.exp(mean) - 1).toFixed(4)), yearlySwing: Number(sd.toFixed(3)) };
};
const mixes = Object.fromEntries(STOCK_SHARES.map((w) => [String(w), stats(years.map((r) => w * r.stock + (1 - w) * r.bond))]));

const out = {
  kind: "generated",
  generator: "tools/oracles/shiller_mix_returns.mjs",
  source: "Robert Shiller, US stock market data (https://shillerdata.com/), via https://github.com/datasets/s-and-p-500 (data/data.csv), licence ODC-PDDL-1.0",
  inputFile: "test/oracles/historical-returns/shiller-monthly.csv",
  inputSha256: createHash("sha256").update(csv).digest("hex"),
  what: "Real yearly return and its year-to-year swing (standard deviation of log returns) for mixes of US shares and 10-year Treasury bonds, rebalanced each January. Bond returns are approximated from the yield series.",
  firstYear: years[0].year,
  lastYear: years.at(-1).year,
  count: years.length,
  byStockShare: mixes,
};
writeFileSync(join(dir, "mix-real-returns.json"), `${JSON.stringify(out, null, 1)}\n`);
console.log(`Years ${out.firstYear}-${out.lastYear} (${out.count}).`);
for (const [w, s] of Object.entries(mixes)) console.log(`  stock share ${w}: return ${(s.yearlyReturn * 100).toFixed(2)}% a year above inflation, yearly swing ${(s.yearlySwing * 100).toFixed(1)}%`);
