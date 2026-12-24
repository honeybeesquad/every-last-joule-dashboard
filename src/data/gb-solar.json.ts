/**
 * Solar generation in Great Britain. How much solar is cut is not published:
 * NESO's Wind BOA Volumes (gb-wind.json.ts) covers wind farms only, and most
 * solar is on local networks, outside the balancing mechanism. So both rows
 * carry generation and no waste.
 *
 * Replaces Elexon solar generation × 6.9%, a rate measured on wind (6.6 TWh of
 * 95 TWh in 2024), with 70% of it placed in Scotland.
 *
 * Source: NESO "Demand Data Update", EMBEDDED_SOLAR_GENERATION, average MW per
 * half hour for all of Great Britain, from the first of last month to now, open:
 *   https://www.neso.energy/data-portal/daily-demand-update
 */
import { pathToFileURL } from "node:url";
import { parseDelimitedRows } from "../lib/csv.js";
import { fetchText } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { trailingDays } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";
import { zonedDayStartMs } from "../lib/zoned-days.js";

const CSV_URL =
  "https://api.neso.energy/dataset/7a12172a-939c-404c-b581-a6128b74f588/resource/177f6fa4-ae49-4182-81ea-0c6b35f26ca6/download/demanddataupdate.csv";
const UK = "Europe/London";

/**
 * NESO gives one figure for Great Britain. Scotland had 0.9 GW of solar at the
 * end of March 2026 (Scottish Government, Energy Statistics for Scotland Q1
 * 2026) of about 22 GW in the UK (DESNZ): 4%.
 */
export const SCOTLAND_SOLAR_SHARE = 0.04;

/** 27 of 30 days. On 1 March the file starts on 1 February, so it holds 28. */
const MIN_HALF_HOURS = 27 * 48;
/** NESO rewrites the file every morning. */
const STALE_AFTER_DAYS = 3;

/** Measured half hours ("A"). The file also holds a week of forecasts ("F"). */
export function parseSolarGeneration(csv: string): CurtailmentPoint[] {
  const dayStart = new Map<string, number>();
  return parseDelimitedRows(csv).flatMap((row) => {
    const day = row.SETTLEMENT_DATE ?? "";
    const period = Number(row.SETTLEMENT_PERIOD);
    const mw = Number(row.EMBEDDED_SOLAR_GENERATION);
    if (row.FORECAST_ACTUAL_INDICATOR !== "A" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
    if (!(period >= 1 && period <= 50) || !row.EMBEDDED_SOLAR_GENERATION || !(mw >= 0)) return [];
    const start = dayStart.get(day) ?? zonedDayStartMs(day, UK);
    dayStart.set(day, start);
    return [{ utcTimestamp: new Date(start + (period - 1) * 30 * 60_000).toISOString(), mw, intervalHours: 0.5 }];
  });
}

export function buildGbSolar(allPoints: CurtailmentPoint[], now: Date): Record<string, RegionData> {
  const points = trailingDays(allPoints, 30);
  if (points.length < MIN_HALF_HOURS) {
    throw new Error(`NESO demand data update: ${points.length} half hours of solar output in 30 days, need ${MIN_HALF_HOURS}`);
  }
  const stopped = relayFreshness(points.at(-1)!.utcTimestamp, now, STALE_AFTER_DAYS) === "degraded";
  const region = (id: string, where: string, share: number): RegionData => ({
    ...unpublishedGenerationRegion(
      id,
      "solar",
      points.map((point) => ({ ...point, mw: point.mw * share })),
      `NESO Demand Data Update: solar generation in Great Britain, ${Math.round(share * 100)}% of it placed in ${where} ` +
        `by installed capacity. Waste unpublished: NESO's curtailment file covers wind only.`,
    ),
    ...(stopped && { sourceStatus: "degraded" as const }),
  });
  return {
    "gb-scotland-solar": region("gb-scotland-solar", "Scotland", SCOTLAND_SOLAR_SHARE),
    "gb-england-wales-solar": region("gb-england-wales-solar", "England and Wales", 1 - SCOTLAND_SOLAR_SHARE),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("gb-solar", async () => buildGbSolar(parseSolarGeneration(await fetchText(CSV_URL)), new Date()), {
    regionTier: "estimated",
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("gb-solar loader failed", err);
      process.exit(1);
    });
}
