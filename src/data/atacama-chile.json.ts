import { pathToFileURL } from "node:url";
import { fetchLatestWorkbook, parseCoordinadorSolarXlsx } from "./chile-cen-reductions.js";
import { dailyReductionsToHourlyPoints, fetchRecentDailyReductions } from "./chile-daily-summary.js";
import { hourlyAverage } from "../lib/csv.js";
import {
  latestCompleteUtcDayProfileGW, peakGW, thirtyDayWindow, timeOfDayAverageGW, totalTWh30d,
} from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";

function buildRegionData(points: CurtailmentPoint[], sourceNote: string): RegionData {
  return {
    regionId: "atacama",
    profile: timeOfDayAverageGW(points),
    latestProfile: latestCompleteUtcDayProfileGW(points),
    totalTWh: totalTWh30d(points),
    peakGW: peakGW(points),
    lastUpdated: points.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    lastSuccessAt: points.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    sourceNote,
  };
}

async function fetchMonthlyRegion(): Promise<{ data: RegionData; points: CurtailmentPoint[]; url: string }> {
  const { url, bytes } = await fetchLatestWorkbook();
  const points = hourlyAverage(parseCoordinadorSolarXlsx(bytes));
  if (points.length === 0) throw new Error("Chile XLSX contained no parseable solar reduction points");
  return {
    data: buildRegionData(points, `Coordinador Chile direct monthly XLSX solar reductions from ${url}`),
    points,
    url,
  };
}

const run = async (): Promise<RegionData> => {
  const monthly = await fetchMonthlyRegion();
  try {
    const summaries = await fetchRecentDailyReductions("solar");
    const points = thirtyDayWindow(dailyReductionsToHourlyPoints(summaries, monthly.points), "Chile daily summaries");
    return buildRegionData(
      points,
      `Coordinador Chile daily Resumen Ejecutivo solar reductions (${summaries.length} daily PDFs through ${summaries.at(-1)?.date}) apportioned with measured monthly XLSX hourly shape from ${monthly.url}; latest daily PDF ${summaries.at(-1)?.url}`,
    );
  } catch (err) {
    console.warn(`atacama-chile daily summary fetch failed, using monthly XLSX: ${(err as Error).message}`);
    return monthly.data;
  }
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<RegionData>("atacama-chile", run, {
    regionTier: "live" as const,
    tagLive: (result) => ({ ...result, sourceStatus: "live" as const }),
    tagCached: (cached) => ({ ...cached, sourceStatus: "cached" as const }),
  })
    .then((data) => {
      process.stdout.write(JSON.stringify(data));
    })
    .catch((err) => {
      console.error("atacama-chile loader failed", err);
      process.exit(1);
    });
}
