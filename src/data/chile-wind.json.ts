import { pathToFileURL } from "url";
import { fetchLatestWorkbook, parseCoordinadorWindXlsx } from "./chile-cen-reductions.js";
import { dailyReductionsToHourlyPoints, fetchRecentDailyReductions } from "./chile-daily-summary.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";

/**
 * Chile wind curtailment, measured by CEN: the wind reduction in each of the
 * last 30 daily operation summaries, spread over the day in the proportions of
 * the latest monthly workbook, which lists every wind farm (`PE-`) hour by hour.
 * When the summaries cannot be read, the workbook's own hours are served as
 * `degraded`: it comes out after the month closes.
 */

const REGION_ID = "chile-wind";
/** The summaries come out one to four days later. */
const STALE_AFTER_DAYS = 10;

export function buildChileWindRegion(points: CurtailmentPoint[], sourceNote: string, now: Date): RegionData {
  return measuredWasteRegion(REGION_ID, points, sourceNote, { now, staleAfterDays: STALE_AFTER_DAYS });
}

const run = async (): Promise<RegionData> => {
  const now = new Date();
  const { url, bytes } = await fetchLatestWorkbook();
  const workbook = parseCoordinadorWindXlsx(bytes);
  try {
    const days = await fetchRecentDailyReductions("wind", now);
    return buildChileWindRegion(
      dailyReductionsToHourlyPoints(days, workbook),
      `Coordinador Chile daily Resumen Ejecutivo wind reductions (${days.length} daily PDFs through ${days.at(-1)?.date}) apportioned with measured monthly XLSX hourly shape from ${url}`,
      now,
    );
  } catch (err) {
    console.warn(`chile-wind daily summary fetch failed, using monthly XLSX: ${(err as Error).message}`);
    return buildChileWindRegion(
      thirtyDayWindow(workbook, REGION_ID),
      `Coordinador Chile direct monthly XLSX wind reductions from ${url}`,
      now,
    );
  }
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<RegionData>(REGION_ID, run, { regionTier: "live" as const })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("chile-wind loader failed", err);
      process.exit(1);
    });
}
