import { pathToFileURL } from "node:url";
import { parseDelimitedRows } from "../lib/csv.js";
import { fetchText } from "../lib/fetch.js";
import {
  latestCompleteUtcDayProfileGW, peakGW, thirtyDayWindow, timeOfDayAverageGW, totalTWh30d,
} from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";

// EMI retired anonymous FTP/HTTP downloads at emi.ea.govt.nz; bulk CSVs are
// now served from the Azure Blob Storage publicdata container. See:
//   https://forum.emi.ea.govt.nz/thread/new-access-arrangements-to-emi-datasets-retirement-of-anonymous-ftp/
const BASE_URL = "https://emidatasets.blob.core.windows.net/publicdata/Datasets/Wholesale/Generation/Generation_MD";
const CURTAILMENT_RATE = 0.013;
const FUEL_CODES = new Set(["Wind", "Solar", "Geo", "WIND", "SOLAR", "GEO"]);

const nzClockHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Pacific/Auckland",
  hour: "2-digit",
  hourCycle: "h23",
});
const nzMidnights = new Map<number, number>();

/**
 * The UTC instant of midnight in New Zealand on a calendar date. 12:00 UTC the
 * day before is 00:00 on standard time and 01:00 on daylight time, and both
 * clock changes come later in the day (02:00 or 03:00), so the clock hour then
 * is how far midnight lies behind.
 */
function nzMidnightUtcMs(year: number, month: number, day: number): number {
  const standardMidnight = Date.UTC(year, month - 1, day) - 12 * 3_600_000;
  let midnight = nzMidnights.get(standardMidnight);
  if (midnight === undefined) {
    midnight = standardMidnight - Number(nzClockHour.format(standardMidnight)) * 3_600_000;
    nzMidnights.set(standardMidnight, midnight);
  }
  return midnight;
}

/**
 * Start of an EMI trading period, in UTC. Periods are half-hours counted from
 * local midnight, so a day has 46 or 50 of them when the clocks change.
 */
export function nzTradingPeriodUtc(tradingDate: string, tp: number): string | null {
  const match = tradingDate.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? tradingDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const y = match[1].length === 4 ? Number(match[1]) : Number(match[3]);
  const m = match[1].length === 4 ? Number(match[2]) : Number(match[2]);
  const d = match[1].length === 4 ? Number(match[3]) : Number(match[1]);
  return new Date(nzMidnightUtcMs(y, m, d) + (tp - 1) * 30 * 60_000).toISOString();
}

export interface NzParsed {
  points: CurtailmentPoint[];
  /** One point per hour in `points` for each fuel, zero where it did not generate. */
  windPoints: CurtailmentPoint[];
  solarPoints: CurtailmentPoint[];
  geoPoints: CurtailmentPoint[];
  /** Per-fuel sums of the points above. */
  windMwTotal: number;
  solarMwTotal: number;
  geoMwTotal: number;
}

function normaliseFuel(code: string | undefined): "wind" | "solar" | "geo" | null {
  if (!code) return null;
  const c = code.toLowerCase();
  if (c.startsWith("wind")) return "wind";
  if (c.startsWith("solar")) return "solar";
  if (c.startsWith("geo")) return "geo";
  return null;
}

export function parseEmiGenerationCsv(csv: string): NzParsed {
  const rows = parseDelimitedRows(csv, ",");
  // Accumulate halfhour-level per (timestamp, fuel).
  const halfHoursWind = new Map<string, number>();
  const halfHoursSolar = new Map<string, number>();
  const halfHoursGeo = new Map<string, number>();
  for (const row of rows) {
    if (!FUEL_CODES.has(row.Fuel_Code)) continue;
    const fuel = normaliseFuel(row.Fuel_Code);
    if (!fuel) continue;
    const tradingDate = row.Trading_Date;
    for (let tp = 1; tp <= 50; tp++) {
      const kwh = Number(row[`TP${tp}`] || 0);
      if (!Number.isFinite(kwh) || kwh <= 0) continue;
      const utcTimestamp = nzTradingPeriodUtc(tradingDate, tp);
      if (!utcTimestamp) continue;
      const map = fuel === "wind" ? halfHoursWind : fuel === "solar" ? halfHoursSolar : halfHoursGeo;
      map.set(utcTimestamp, (map.get(utcTimestamp) ?? 0) + kwh);
    }
  }

  function halfHoursToHours(map: Map<string, number>): Map<string, number> {
    const hours = new Map<string, number>();
    for (const [ts, kwh] of map) {
      const d = new Date(ts);
      d.setUTCMinutes(0, 0, 0);
      const hour = d.toISOString();
      const curtailMw = (kwh / 1000) * CURTAILMENT_RATE;
      hours.set(hour, (hours.get(hour) ?? 0) + curtailMw);
    }
    return hours;
  }

  const wind = halfHoursToHours(halfHoursWind);
  const solar = halfHoursToHours(halfHoursSolar);
  const geo = halfHoursToHours(halfHoursGeo);
  const hours = Array.from(new Set([...wind.keys(), ...solar.keys(), ...geo.keys()])).sort();
  // Every fuel gets a point for every hour, so an hour with no sun counts as
  // zero in the average instead of dropping out of it.
  const toPoints = (...fuels: Map<string, number>[]): CurtailmentPoint[] =>
    hours.map((utcTimestamp) => ({
      utcTimestamp,
      mw: fuels.reduce((sum, fuel) => sum + (fuel.get(utcTimestamp) ?? 0), 0),
    }));

  const windPoints = toPoints(wind);
  const solarPoints = toPoints(solar);
  const geoPoints = toPoints(geo);
  const points = toPoints(wind, solar, geo);

  return {
    points,
    windPoints,
    solarPoints,
    geoPoints,
    windMwTotal: windPoints.reduce((s, p) => s + p.mw, 0),
    solarMwTotal: solarPoints.reduce((s, p) => s + p.mw, 0),
    geoMwTotal: geoPoints.reduce((s, p) => s + p.mw, 0),
  };
}

/** The newest 30 days in the monthly files, which come oldest first. */
export function newestThirtyDays(files: NzParsed[]): NzParsed {
  const window = (series: "points" | "windPoints" | "solarPoints" | "geoPoints") =>
    thirtyDayWindow(files.flatMap((file) => file[series]), "NZ EMI");
  const total = (points: CurtailmentPoint[]) => points.reduce((sum, p) => sum + p.mw, 0);
  const windPoints = window("windPoints");
  const solarPoints = window("solarPoints");
  const geoPoints = window("geoPoints");
  return {
    points: window("points"),
    windPoints,
    solarPoints,
    geoPoints,
    windMwTotal: total(windPoints),
    solarMwTotal: total(solarPoints),
    geoMwTotal: total(geoPoints),
  };
}

export function buildNewZealandPerFuelData(parsed: NzParsed): { wind: RegionData; solar: RegionData; geo: RegionData } {
  const { points, windPoints, solarPoints, geoPoints, windMwTotal, solarMwTotal, geoMwTotal } = parsed;
  const denom = windMwTotal + solarMwTotal + geoMwTotal;
  const fuelShare = denom > 0
    ? { wind: windMwTotal / denom, solar: solarMwTotal / denom, hydro: geoMwTotal / denom }
    : undefined;

  const lastUpdated = points.at(-1)?.utcTimestamp ?? new Date().toISOString();
  const noteBase = fuelShare
    ? `NZ EMI Generation_MD wind+solar+geothermal × 1.3% curtailment proxy (observed 30d split: wind ${(fuelShare.wind * 100).toFixed(0)}% / solar ${(fuelShare.solar * 100).toFixed(0)}% / geothermal ${((fuelShare.hydro ?? 0) * 100).toFixed(0)}%)`
    : "NZ EMI Generation_MD wind+solar+geothermal CSV × 1.3% calibrated curtailment proxy";

  // Per-fuel regions deliberately do NOT carry the country-level fuelShare:
  // each region's totalTWh is already the per-fuel slice, and attaching the
  // shared mix would make dominantFuel(region) collapse all three regions
  // to whichever fuel happens to dominate the country mix (geothermal here)
  // — the Mar 2026 "all three NZ pillars same colour" bug. The mix info
  // remains visible in sourceNote.
  return {
    wind: {
      regionId: "new-zealand-wind",
      profile: timeOfDayAverageGW(windPoints),
      latestProfile: latestCompleteUtcDayProfileGW(windPoints),
      totalTWh: totalTWh30d(windPoints),
      peakGW: peakGW(windPoints),
      lastUpdated,
      lastSuccessAt: lastUpdated,
      sourceNote: noteBase + " — wind share",
    },
    solar: {
      regionId: "new-zealand-solar",
      profile: timeOfDayAverageGW(solarPoints),
      latestProfile: latestCompleteUtcDayProfileGW(solarPoints),
      totalTWh: totalTWh30d(solarPoints),
      peakGW: peakGW(solarPoints),
      lastUpdated,
      lastSuccessAt: lastUpdated,
      sourceNote: noteBase + " — solar share",
    },
    geo: {
      regionId: "new-zealand-geo",
      profile: timeOfDayAverageGW(geoPoints),
      latestProfile: latestCompleteUtcDayProfileGW(geoPoints),
      totalTWh: totalTWh30d(geoPoints),
      peakGW: peakGW(geoPoints),
      lastUpdated,
      lastSuccessAt: lastUpdated,
      sourceNote: noteBase + " — geothermal share",
    },
  };
}

/** @deprecated Use buildNewZealandPerFuelData */
export function buildNewZealandData(parsed: NzParsed): RegionData {
  const { points, windMwTotal, solarMwTotal, geoMwTotal } = parsed;
  const hydroBucketMw = geoMwTotal;
  const denom = windMwTotal + solarMwTotal + hydroBucketMw;
  const fuelShare = denom > 0
    ? { wind: windMwTotal / denom, solar: solarMwTotal / denom, hydro: hydroBucketMw / denom }
    : undefined;
  return {
    regionId: "new-zealand",
    profile: timeOfDayAverageGW(points),
    latestProfile: latestCompleteUtcDayProfileGW(points),
    totalTWh: totalTWh30d(points),
    peakGW: peakGW(points),
    lastUpdated: points.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    lastSuccessAt: points.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    sourceNote: fuelShare
      ? `NZ EMI Generation_MD wind+solar+geothermal × 1.3% curtailment proxy (observed 30d split: wind ${(fuelShare.wind * 100).toFixed(0)}% / solar ${(fuelShare.solar * 100).toFixed(0)}% / geothermal-as-hydro ${(fuelShare.hydro * 100).toFixed(0)}%)`
      : "NZ EMI Generation_MD wind+solar+geothermal CSV × 1.3% calibrated curtailment proxy",
    ...(fuelShare ? { fuelShare } : {}),
  };
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const run = async (): Promise<{ wind: RegionData; solar: RegionData; geo: RegionData }> => {
  const now = new Date();
  // EMI Generation_MD CSVs are published with a ~1–1.5 month lag, so the
  // current and previous calendar months are usually 404. Look back five
  // months so we reliably catch the two most-recent published files.
  const LOOKBACK = 5;
  const months = Array.from({ length: LOOKBACK }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)),
  );
  const fetched: NzParsed[] = [];
  for (const date of months) {
    if (fetched.length >= 2) break;  // two months of data is enough for 30d window
    const key = monthKey(date);
    try {
      fetched.push(parseEmiGenerationCsv(await fetchText(`${BASE_URL}/${key}_Generation_MD.csv`, { timeoutMs: 60000, retries: 1 })));
    } catch (err) {
      console.warn(`nz emi month skipped ${key}: ${(err as Error).message}`);
    }
  }
  // Oldest month first, so the last point is the newest hour.
  const parsed = newestThirtyDays(fetched.reverse());
  if (parsed.solarMwTotal === 0) throw new Error("NZ EMI returned no solar generation points");
  if (parsed.windMwTotal === 0) throw new Error("NZ EMI returned no wind generation points");
  if (parsed.geoMwTotal === 0) throw new Error("NZ EMI returned no geothermal generation points");
  return buildNewZealandPerFuelData(parsed);
};

function adaptCachedNzToPerFuel(
  cached: { wind: RegionData; solar: RegionData; geo: RegionData } | RegionData,
): { wind: RegionData; solar: RegionData; geo: RegionData } {
  if (cached && "wind" in cached && "solar" in cached && "geo" in cached) {
    return cached as { wind: RegionData; solar: RegionData; geo: RegionData };
  }
  const old = cached as RegionData;
  const windShare = old.fuelShare?.wind ?? 0.6;
  const solarShare = old.fuelShare?.solar ?? 0.1;
  const geoShare = old.fuelShare?.hydro ?? 0.3;
  return {
    wind: { ...old, regionId: "new-zealand-wind", totalTWh: old.totalTWh * windShare, peakGW: old.peakGW * windShare },
    solar: { ...old, regionId: "new-zealand-solar", totalTWh: old.totalTWh * solarShare, peakGW: old.peakGW * solarShare },
    geo: { ...old, regionId: "new-zealand-geo", totalTWh: old.totalTWh * geoShare, peakGW: old.peakGW * geoShare },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<{ wind: RegionData; solar: RegionData; geo: RegionData }>("new-zealand", run, {
    regionTier: "live" as const,
    tagLive: (r) => r,
    tagCached: (c) => adaptCachedNzToPerFuel(c as { wind: RegionData; solar: RegionData; geo: RegionData } | RegionData),
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("new-zealand loader failed", err);
      process.exit(1);
    });
}
