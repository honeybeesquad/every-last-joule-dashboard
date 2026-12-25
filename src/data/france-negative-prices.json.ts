/**
 * Wind and solar power that France's plants gave up because the price was
 * negative: 2.5 TWh in the first half of 2026, by the count of the grid operator
 * (RTE, "Bilan électrique du premier semestre 2026", section 7.2).
 *
 * RTE counts it twice a year and not by the hour. So this is an estimate:
 * France's output in the hours with a negative day-ahead price, times the loss
 * per MWh that gives RTE's volume for that half-year. src/lib/negative-prices.ts
 * has the method.
 *
 * Not in it: the cuts that RTE orders to keep the grid in balance, 0.15 to 0.2
 * TWh in the same half-year, for which it gives no dates.
 */

import { pathToFileURL } from "node:url";
import { parseDelimitedRows } from "../lib/csv.js";
import { fetchText } from "../lib/fetch.js";
import { negativePriceRegion } from "../lib/negative-prices.js";
import { withFallback } from "../lib/resilient.js";
import { fetchSmardHourly, SMARD_PRICES } from "../lib/smard.js";
import type { RegionData } from "../lib/types.js";

const ECO2MIX = "https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets";
/** A month moves from the first set to the second once RTE has checked it, so a window can need both. */
const DATASETS = ["eco2mix-national-tr", "eco2mix-national-cons-def"] as const;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** The newest hour is up to a day old when both feeds are up to date. */
const STALE_AFTER_DAYS = 3;

const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];
type Output = Record<Fuel, Map<number, number>>;

/**
 * TWh in the first half of 2026: what RTE counted as lost, and what France
 * generated in the 364 hours in which SMARD has a negative price
 * (scripts/calibration/negative-price-output.ts). Renew both when RTE publishes a
 * new half-year. docs/data-source-log.md has the check on 2025.
 */
export const FIRST_HALF_2026 = {
  wind: { lost: 1.1, output: 1.374 },
  solar: { lost: 1.4, output: 4.882 },
} as const;

/** TWh that RTE counted in 2025, the latest whole year; wind is on land only. */
const YEAR_2025 = { wind: 1.3, solar: 1.6 } as const;

const COLUMN: Record<Fuel, string> = { wind: "eolien", solar: "solaire" };

/**
 * MWh generated in each hour, by its start, from RTE's rows of average MW. A
 * quarter-hour that is still to come has no values, and neither has every second
 * one in the checked set, which counts by the half-hour.
 */
export function parseEco2mix(csv: string): Output {
  const rows = parseDelimitedRows(csv, ";");
  const hourly = (fuel: Fuel) => {
    const mw = new Map<number, number[]>();
    for (const row of rows) {
      const value = row[COLUMN[fuel]];
      if (!value) continue;
      const hour = Math.floor(Date.parse(row.date_heure) / HOUR_MS) * HOUR_MS;
      mw.set(hour, [...(mw.get(hour) ?? []), Math.max(0, Number(value))]);
    }
    return new Map([...mw].map(([hour, values]) => [hour, values.reduce((a, b) => a + b, 0) / values.length]));
  };
  return { wind: hourly("wind"), solar: hourly("solar") };
}

export function buildFranceRegions(
  output: Output,
  price: ReadonlyMap<number, number>,
  now: Date,
): Record<string, RegionData> {
  return Object.fromEntries(FUELS.map((fuel) => {
    const { lost, output: base } = FIRST_HALF_2026[fuel];
    const note =
      `In such an hour the row counts ${(lost / base).toFixed(2)} MWh lost for every MWh of ${fuel} output (RTE eco2mix), ` +
      `which gives the ${lost} TWh that RTE counted in the first half of 2026. An estimate: RTE gives no hours. Prices from SMARD.`;
    const id = `france-${fuel}`;
    const cuts = { output: output[fuel], price, lossPerMWh: lost / base, annualWasteTWh: YEAR_2025[fuel] };
    return [id, negativePriceRegion(id, cuts, note, {
      now,
      staleAfterDays: STALE_AFTER_DAYS,
    })];
  }));
}

/** France's prices, and its output in at least the same hours: RTE's export goes by the day. */
export async function fetchFrance(startMs: number, endMs: number) {
  const day = (ms: number) => `date'${new Date(ms).toISOString().slice(0, 10)}'`;
  const query = new URLSearchParams({
    select: "date_heure,eolien,solaire",
    where: `date_heure >= ${day(startMs)} and date_heure < ${day(endMs + DAY_MS - 1)}`,
  });
  const [price, ...sets] = await Promise.all([
    fetchSmardHourly(SMARD_PRICES.france, "DE", startMs, endMs),
    ...DATASETS.map(async (set) => parseEco2mix(await fetchText(`${ECO2MIX}/${set}/exports/csv?${query}`))),
  ]);
  const merged = (fuel: Fuel) => new Map(sets.flatMap((output) => [...output[fuel]]));
  return { output: { wind: merged("wind"), solar: merged("solar") }, price };
}

/** The 30 days up to yesterday. */
export async function loadFrance(now = new Date()): Promise<Record<string, RegionData>> {
  const endMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const { output, price } = await fetchFrance(endMs - 30 * DAY_MS, endMs);
  return buildFranceRegions(output, price, now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("france-negative-prices", () => loadFrance(), { regionTier: "live-domestic-anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("france-negative-prices loader failed", err);
      process.exit(1);
    });
}
