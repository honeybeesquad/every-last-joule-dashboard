/**
 * Renewable output that Germany turned down for limits in its distribution
 * grids: 3.6 TWh from July 2025 to June 2026. The transmission operators' file,
 * which germany-curtailment.json.ts reads, has none of it.
 *
 * Their energy is published by the quarter only: by the regulator
 * (Bundesnetzagentur), about three months after the quarter ended. So this is an
 * estimate: Germany's output in each hour (SMARD) times what the fuel lost to
 * the distribution grids, per unit of output, in the same quarter of the latest
 * year with figures.
 *
 * It is more likely too low than too high. From July 2025 to March 2026 the
 * volume of each quarter was 46 to 67% above that of the year before. In the
 * second quarter of 2026 it was 3% below.
 */

import { pathToFileURL } from "node:url";
import { thirtyDayWindow, timeOfDayAverageGW, totalTWh30d } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { fetchSmardHourly, SMARD_SERIES } from "../lib/smard.js";
import type { RegionData } from "../lib/types.js";
import { regionFromSeries } from "../lib/waste-status.js";

const DAY_MS = 86_400_000;
/** The newest hour is up to a day old when SMARD is up to date. */
const STALE_AFTER_DAYS = 3;
/** More than 30, because SMARD's solar can be a day behind its wind. Each row then keeps the 30 days up to its newest hour. */
const REQUEST_DAYS = 45;

const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];

interface Quarter {
  year: number;
  /** GWh cut for limits in the distribution grids: all renewable output that was cut, times their share of it. */
  distributionCut: number;
  /** GWh cut for limits in any grid: onshore wind, and solar. */
  cut: Record<Fuel, number>;
  /** TWh generated: onshore wind, and solar. */
  output: Record<Fuel, number>;
}

/**
 * The latest figures for the first to the fourth quarter, from the regulator's
 * articles on SMARD. docs/data-source-log.md has the links. A new quarter takes
 * the place of the same quarter a year older.
 */
export const QUARTERS: readonly Quarter[] = [
  { year: 2026, distributionCut: 0.34 * 2215, cut: { wind: 1054, solar: 288 }, output: { wind: 33.1, solar: 11.5 } },
  { year: 2026, distributionCut: 0.52 * 2102, cut: { wind: 527, solar: 1124 }, output: { wind: 19.7, solar: 31.8 } },
  { year: 2025, distributionCut: 0.41 * 2411, cut: { wind: 747, solar: 1157 }, output: { wind: 21.3, solar: 25.7 } },
  { year: 2025, distributionCut: 0.29 * 2552, cut: { wind: 1194, solar: 145 }, output: { wind: 35.9, solar: 7.6 } },
];

/**
 * The part of each fuel's cuts that was for the distribution grids in the second
 * quarter of 2025: 301 of 526 GWh of onshore wind and 802 of 1,168 GWh of solar.
 * No other quarter has been divided this way. Offshore wind has no part in it,
 * because it feeds into the transmission grid.
 */
const DISTRIBUTION_PART: Record<Fuel, number> = { wind: 301 / 526, solar: 802 / 1168 };

/** The GWh that onshore wind and solar each lost to the distribution grids. Together they make up `distributionCut`. */
export function divideByFuel({ distributionCut, cut }: Pick<Quarter, "distributionCut" | "cut">): Record<Fuel, number> {
  const wind = cut.wind * DISTRIBUTION_PART.wind;
  const solar = cut.solar * DISTRIBUTION_PART.solar;
  return { wind: (distributionCut * wind) / (wind + solar), solar: (distributionCut * solar) / (wind + solar) };
}

/** What each fuel lost to the distribution grids per unit of output. */
export function lossRates(quarter: Quarter): Record<Fuel, number> {
  const lost = divideByFuel(quarter);
  return { wind: lost.wind / (quarter.output.wind * 1000), solar: lost.solar / (quarter.output.solar * 1000) };
}

const quarterOf = (ms: number) => QUARTERS[Math.floor(new Date(ms).getUTCMonth() / 3)];

const percent = (rate: number) => `${(100 * rate).toFixed(1)}%`;

/** Both rows from Germany's hourly output, in MWh by the hour's start. */
export function buildDistributionRegions(
  output: Record<Fuel, ReadonlyMap<number, number>>,
  now: Date,
): Record<string, RegionData> {
  return Object.fromEntries(FUELS.map((fuel) => {
    const id = `germany-distribution-${fuel}`;
    const generation = thirtyDayWindow(
      [...output[fuel]]
        .sort(([a], [b]) => a - b)
        .map(([ms, mwh]) => ({ utcTimestamp: new Date(ms).toISOString(), mw: mwh })),
      `SMARD, ${fuel} in Germany`,
    );
    const quarterAt = (point: { utcTimestamp: string }) => quarterOf(Date.parse(point.utcTimestamp));
    const cuts = generation.map((point) => ({ ...point, mw: point.mw * lossRates(quarterAt(point))[fuel] }));
    const quarters = [...new Set(generation.map(quarterAt))];
    const rates = quarters.map((q) => `${percent(lossRates(q)[fuel])} in quarter ${QUARTERS.indexOf(q) + 1} of ${q.year}`);
    const note =
      `Germany's ${fuel === "wind" ? "onshore wind" : "solar"} output (SMARD) times the share of it that was turned down ` +
      `for limits in the distribution grids in the same quarter of the latest year with figures: ${rates.join(", ")} ` +
      "(Bundesnetzagentur). An estimate: the energy of these cuts is only published by the quarter.";
    return [id, {
      ...regionFromSeries(id, cuts, note, { now, staleAfterDays: STALE_AFTER_DAYS }),
      generationProfile: timeOfDayAverageGW(generation),
      generationTotalTWh: totalTWh30d(generation),
      generationBasis: "derived-from-generation" as const,
    }];
  }));
}

/** The 30 days up to yesterday, or up to the newest hour that SMARD has. */
export async function loadGermanyDistribution(now = new Date()): Promise<Record<string, RegionData>> {
  const endMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const startMs = endMs - REQUEST_DAYS * DAY_MS;
  const [wind, solar] = await Promise.all([
    fetchSmardHourly(SMARD_SERIES.onshoreWind, "DE", startMs, endMs),
    fetchSmardHourly(SMARD_SERIES.solar, "DE", startMs, endMs),
  ]);
  return buildDistributionRegions({ wind, solar }, now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("germany-distribution", () => loadGermanyDistribution(), { regionTier: "live-domestic-anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("germany-distribution loader failed", err);
      process.exit(1);
    });
}
