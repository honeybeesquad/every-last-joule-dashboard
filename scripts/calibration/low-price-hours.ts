#!/usr/bin/env tsx
/**
 * The hours of a period with a day-ahead price of zero or below, for whole days in
 * local time (the last date is not included). A published volume of cuts divided by
 * them is the loss per hour in src/data/europe-low-prices.json.ts and
 * src/data/belgium-low-prices.json.ts. For a country with a solar row there, the
 * hours come weighted by the height of the sun too.
 *
 *   npx tsx scripts/calibration/low-price-hours.ts Spain 2025-01-01 2026-01-01
 *
 * The prices are those that the row's loader reads: SMARD's for Austria, and Ember's
 * for the other countries.
 */

import { ROWS } from "../../src/data/europe-low-prices.json.js";
import { fetchEmberPrices } from "../../src/lib/ember-prices.js";
import { fetchSmardHourly } from "../../src/lib/smard.js";
import { sunShare } from "../../src/lib/typical-profiles.js";
import { zonedDayStartMs } from "../../src/lib/zoned-days.js";

const [country, from, to] = process.argv.slice(2);
if (!country || !from || !to) {
  console.error("usage: low-price-hours.ts <Ember's name of the country> <first day> <day after the last>");
  process.exit(1);
}

// Most of these countries have the clock of Paris.
const TIME_ZONES: Record<string, string> = { Finland: "Europe/Helsinki", "United Kingdom": "Europe/London" };
const timeZone = TIME_ZONES[country] ?? "Europe/Paris";
const [startMs, endMs] = [from, to].map((day) => zonedDayStartMs(day, timeZone));
const smardPrices = ROWS.find((row) => row.country === country)?.smardPrices;
const price = smardPrices === undefined
  ? (await fetchEmberPrices([country], startMs, endMs)).get(country)!
  : await fetchSmardHourly(smardPrices, "DE", startMs, endMs);
const low = [...price.keys()].filter((ms) => price.get(ms)! <= 0);
console.log(`${country}, ${from} to ${to}: ${low.length} of ${price.size} hours had a price of zero or below`);

const noonUtc = ROWS.find((row) => row.country === country && row.noonUtc !== undefined)?.noonUtc;
if (noonUtc !== undefined) {
  const sunHours = low.reduce((sum, ms) => sum + sunShare(new Date(ms).getUTCHours(), noonUtc), 0);
  console.log(`weighted by the height of the sun: ${sunHours.toFixed(1)}`);
}
