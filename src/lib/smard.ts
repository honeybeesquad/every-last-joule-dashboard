import { mapWithConcurrency } from "./concurrency.js";
import { fetchJSON } from "./fetch.js";

/**
 * Hourly output and day-ahead prices from SMARD, the German regulator's site for
 * electricity market data. It takes the figures from ENTSO-E, output an hour or
 * two after the fact, and serves them as plain files that need no key: for each
 * series an index of week starts, and one file of hourly values per week.
 * ENTSO-E's own API has the same figures but can be out of reach: in 32 of our 49
 * builds from 20 to 24 December 2026 it answered for none of its zones.
 *
 * Licence: CC BY 4.0, "Bundesnetzagentur | SMARD.de".
 */
const BASE = "https://www.smard.de/app/chart_data";

/** SMARD's numbers for the series used here: realised generation, in MWh. */
export const SMARD_SERIES = { offshoreWind: 1225, onshoreWind: 4067, solar: 4068 } as const;

/**
 * The same for day-ahead prices, in EUR/MWh. SMARD files the neighbours' prices
 * under "DE" too. It has not settled the licence for prices yet, so they only
 * tell us in which hours plants stopped, and no page shows them.
 */
export const SMARD_PRICES = { germany: 4169, france: 254, belgium: 4996, austria: 4170 } as const;

/** Germany, and its four control areas. SMARD has no offshore series for Amprion and TransnetBW. */
export type SmardArea = "DE" | "50Hertz" | "Amprion" | "TenneT" | "TransnetBW";

const WEEK_MS = 7 * 86_400_000;
const HOUR_MS = 3_600_000;

/**
 * The value of each hour that starts in [startMs, endMs), by the hour's start.
 * Hours SMARD has no value for are left out.
 */
export async function fetchSmardHourly(
  series: number,
  area: SmardArea,
  startMs: number,
  endMs: number,
): Promise<Map<number, number>> {
  const folder = `${BASE}/${series}/${area}`;
  const { timestamps } = await fetchJSON<{ timestamps: number[] }>(`${folder}/index_hour.json`);
  // Weeks start at midnight in Germany, so one in March is an hour short and one in October an hour long.
  const weeks = timestamps.filter((t) => t < endMs && t + WEEK_MS + HOUR_MS > startMs);
  const files = await mapWithConcurrency(weeks, 3, (t) =>
    fetchJSON<{ series: [number, number | null][] }>(`${folder}/${series}_${area}_hour_${t}.json`));
  const hourly = new Map<number, number>();
  for (const [t, value] of files.flatMap((f) => f.series)) {
    if (value !== null && t >= startMs && t < endMs) hourly.set(t, value);
  }
  return hourly;
}
