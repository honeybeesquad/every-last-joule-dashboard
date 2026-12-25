#!/usr/bin/env tsx
/**
 * Wind and solar output in the hours with a negative day-ahead price, for whole
 * days in local time (the last date is not included). A published volume of cuts
 * at negative prices divided by this output is the loss per MWh in
 * src/data/france-negative-prices.json.ts and src/data/germany-negative-prices.json.ts.
 *
 *   npx tsx scripts/calibration/negative-price-output.ts france 2026-01-01 2026-07-01
 */

import { fetchFrance } from "../../src/data/france-negative-prices.json.js";
import { fetchGermany } from "../../src/data/germany-negative-prices.json.js";
import { zonedDayStartMs } from "../../src/lib/zoned-days.js";

const FEEDS = { france: fetchFrance, germany: fetchGermany };

const [country, from, to] = process.argv.slice(2);
if (!(country in FEEDS) || !from || !to) {
  console.error("usage: negative-price-output.ts france|germany <first day> <day after the last>");
  process.exit(1);
}

// France and Germany keep the same clock.
const [startMs, endMs] = [from, to].map((day) => zonedDayStartMs(day, "Europe/Paris"));
const { output, price } = await FEEDS[country as keyof typeof FEEDS](startMs, endMs);
const twh = (hours: number[], fuel: Map<number, number>) =>
  (hours.reduce((sum, ms) => sum + (fuel.get(ms) ?? 0), 0) / 1e6).toFixed(3);

const hours = [...price.keys()];
const negative = hours.filter((ms) => price.get(ms)! < 0);
console.log(`${country}, ${from} to ${to}: ${negative.length} of ${hours.length} hours had a negative price`);
for (const [fuel, series] of Object.entries(output)) {
  console.log(`${fuel}: ${twh(hours, series)} TWh in all, ${twh(negative, series)} in those hours`);
}
