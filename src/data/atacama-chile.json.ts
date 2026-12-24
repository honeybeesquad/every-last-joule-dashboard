import { pathToFileURL } from "node:url";
import { fetchLatestWorkbook, parseCoordinadorSolarXlsx } from "./chile-cen-reductions.js";
import { dailyReductionsToHourlyPoints, fetchRecentDailyReductions, STALE_AFTER_DAYS } from "./chile-daily-summary.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { regionFromSeries } from "../lib/waste-status.js";

/**
 * Chile's solar curtailment, nearly all of it in Atacama, measured by CEN and
 * read as chile-wind's is: the last 30 daily operation summaries, spread over
 * the day in the proportions of the latest monthly workbook, or that workbook's
 * own hours as `degraded` when the summaries cannot be read.
 */

const REGION_ID = "atacama";

export function buildAtacamaRegion(points: CurtailmentPoint[], sourceNote: string, now: Date): RegionData {
  return regionFromSeries(REGION_ID, points, sourceNote, { now, staleAfterDays: STALE_AFTER_DAYS });
}

const run = async (): Promise<RegionData> => {
  const now = new Date();
  const { url, bytes } = await fetchLatestWorkbook();
  const workbook = parseCoordinadorSolarXlsx(bytes);
  try {
    const days = await fetchRecentDailyReductions("solar", now);
    return buildAtacamaRegion(
      dailyReductionsToHourlyPoints(days, workbook),
      `Coordinador Chile daily Resumen Ejecutivo solar reductions (${days.length} daily PDFs through ${days.at(-1)?.date}) apportioned with measured monthly XLSX hourly shape from ${url}; latest daily PDF ${days.at(-1)?.url}`,
      now,
    );
  } catch (err) {
    console.warn(`atacama-chile daily summary fetch failed, using monthly XLSX: ${(err as Error).message}`);
    return buildAtacamaRegion(
      thirtyDayWindow(workbook, REGION_ID),
      `Coordinador Chile direct monthly XLSX solar reductions from ${url}`,
      now,
    );
  }
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<RegionData>("atacama-chile", run, { regionTier: "live" as const })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("atacama-chile loader failed", err);
      process.exit(1);
    });
}
