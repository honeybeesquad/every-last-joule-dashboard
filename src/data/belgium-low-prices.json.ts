/**
 * Wind and solar power that Belgium's plants did not make because the price was
 * zero or below: 58 GWh in 2025 and 17 in the first half of 2026, by Montel's count
 * of what was offered at a price below zero and not sold.
 *
 * Montel gives neither the hours nor the plants. So this is an estimate: every hour
 * with a day-ahead price of zero or below loses the amount that gives Montel's
 * volume, and wind and solar share it by their output in that hour.
 * src/lib/negative-prices.ts has the method.
 *
 * Not in it: what the grid operator Elia turns down. ACER, the agency of the EU's
 * regulators, counts 0.02% of the country's renewable output as curtailed in 2024.
 */

import { pathToFileURL } from "node:url";
import { hourlyAverage, parseDelimitedRows } from "../lib/csv.js";
import { fetchText } from "../lib/fetch.js";
import { lowPriceRegion } from "../lib/negative-prices.js";
import { thirtyDayWindow, timeOfDayAverageGW, totalTWh30d } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { fetchSmardHourly, SMARD_PRICES } from "../lib/smard.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";

const DATASETS_URL = "https://opendata.elia.be/api/explore/v2.1/catalog/datasets";
const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];

/**
 * Elia's historical sets, which gain a day's measurements the next day. Their
 * real-time twins (ods086 for wind, ods210 for solar) start today and run on
 * into the forecast.
 */
const FEEDS: Record<Fuel, { dataset: string; measured: string; where: string }> = {
  wind: { dataset: "ods031", measured: "measured", where: "" },
  // From 26 October 2026, in place of ods032 and ods087. Each area has a row for
  // the plants on Elia's grid, one for those on the distribution grids and their total.
  solar: { dataset: "ods209", measured: "measured_upscaled", where: " and gridconnectiontype='Total'" },
};
const DAY_MS = 86_400_000;
const REQUEST_DAYS = 45;
const STALE_AFTER_DAYS = 4;

/**
 * Montel's volume for the first half of 2026, and the hours of it with a price of
 * zero or below (scripts/calibration/low-price-hours.ts). Renew the two together.
 */
const FIRST_HALF_2026 = { lostMWh: 17_000, hours: 228 } as const;

/**
 * TWh in 2025, the latest whole year. Montel's 58 GWh, a quarter of it to wind: that
 * is wind's share of the output in the low-price hours of 2025, worked out from the
 * output of each month and the height of the sun.
 */
const YEAR_2025 = { wind: 0.014, solar: 0.044 } as const;

/**
 * Rows that count each plant once. Wind has a row per region and grid. Solar has
 * one per province, and may have the sums for the country and the regions too.
 */
function withoutOverlap(fuel: Fuel, rows: Array<Record<string, string>>): Array<Record<string, string>> {
  if (fuel === "wind") return rows;
  const country = rows.filter((row) => row.region === "Belgium");
  return country.length > 0 ? country : rows.filter((row) => row.region !== "Flanders" && row.region !== "Wallonia");
}

/** National output for each quarter hour that has a measurement in every row, oldest first. */
export function parseEliaCsv(fuel: Fuel, csv: string): CurtailmentPoint[] {
  const { dataset, measured } = FEEDS[fuel];
  const rows = parseDelimitedRows(csv, ";");
  for (const column of ["datetime", "region", measured]) {
    if (rows.length > 0 && !(column in rows[0])) {
      throw new Error(`Elia ${dataset}: no ${column} column in ${Object.keys(rows[0]).join(";")}`);
    }
  }
  const quarterHours = new Map<string, number>();
  for (const row of withoutOverlap(fuel, rows)) {
    const utcTimestamp = new Date(row.datetime).toISOString();
    const mw = row[measured] === "" ? NaN : Math.max(0, Number(row[measured]));
    quarterHours.set(utcTimestamp, (quarterHours.get(utcTimestamp) ?? 0) + mw);
  }
  return [...quarterHours]
    .filter(([, mw]) => !Number.isNaN(mw))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([utcTimestamp, mw]) => ({ utcTimestamp, mw }));
}

/** Both rows, for the 30 days up to the newest hour that has a price and both outputs. */
export function buildBelgiumRegions(
  quarterHours: Record<Fuel, CurtailmentPoint[]>,
  allPrices: ReadonlyMap<number, number>,
  now: Date,
): Record<string, RegionData> {
  const mwh = (fuel: Fuel) =>
    new Map(hourlyAverage(quarterHours[fuel]).map((point) => [Date.parse(point.utcTimestamp), point.mw]));
  const output: Record<Fuel, Map<number, number>> = { wind: mwh("wind"), solar: mwh("solar") };
  const price = new Map([...allPrices].filter(([ms]) => output.wind.has(ms) && output.solar.has(ms)));
  const perHourMWh = FIRST_HALF_2026.lostMWh / FIRST_HALF_2026.hours;

  return Object.fromEntries(FUELS.map((fuel) => {
    const id = `belgium-${fuel}`;
    const lostMWh = (ms: number) => {
      const both = output.wind.get(ms)! + output.solar.get(ms)!;
      return both > 0 ? (perHourMWh * output[fuel].get(ms)!) / both : 0;
    };
    const note =
      `The two Belgian rows count ${perHourMWh.toFixed(0)} MWh lost in such an hour, shared by their output in it, ` +
      `which gives the ${FIRST_HALF_2026.lostMWh / 1000} GWh that Montel counts for the first half of 2026. ` +
      "Montel does not name the plants. An estimate: no source gives the hours. Prices from SMARD, output from Elia.";
    const freshness = { now, staleAfterDays: STALE_AFTER_DAYS };
    const generation = thirtyDayWindow(
      [...price.keys()].map((ms) => ({ utcTimestamp: new Date(ms).toISOString(), mw: output[fuel].get(ms)! })),
      id,
    );
    return [id, {
      ...lowPriceRegion(id, { price, lostMWh, annualWasteTWh: YEAR_2025[fuel] }, note, freshness),
      generationProfile: timeOfDayAverageGW(generation),
      generationTotalTWh: totalTWh30d(generation),
      generationBasis: "anchor-implied" as const,
    }];
  }));
}

export async function loadBelgiumLowPrices(now = new Date()): Promise<Record<string, RegionData>> {
  const startMs = Math.floor(now.getTime() / DAY_MS - REQUEST_DAYS) * DAY_MS;
  const firstDay = new Date(startMs).toISOString().slice(0, 10);
  const quarterHours = async (fuel: Fuel) => {
    const { dataset, where } = FEEDS[fuel];
    const params = new URLSearchParams({ delimiter: ";", where: `datetime >= date'${firstDay}'${where}` });
    return parseEliaCsv(fuel, await fetchText(`${DATASETS_URL}/${dataset}/exports/csv?${params}`, { timeoutMs: 60_000 }));
  };
  const [wind, solar, price] = await Promise.all([
    quarterHours("wind"),
    quarterHours("solar"),
    fetchSmardHourly(SMARD_PRICES.belgium, "DE", startMs, now.getTime()),
  ]);
  return buildBelgiumRegions({ wind, solar }, price, now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("belgium-low-prices", () => loadBelgiumLowPrices(), { regionTier: "anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("belgium-low-prices loader failed", err);
      process.exit(1);
    });
}
