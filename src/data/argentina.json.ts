/**
 * Argentina: the wind and solar output of the grid operator CAMMESA by 5 minutes,
 * and a yearly figure for what the grid could not take.
 *
 * CAMMESA counts the lost energy in its monthly report on variable renewables,
 * without a feed. The one yearly total that could be read is that of 2023. The
 * monthly counts since then are only known where the press quotes them, and show the
 * same level. docs/data-source-log.md, "Argentina", has the figures and where the
 * reports are.
 */

import { readFileSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import { fetchJSON } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { relayFreshness, RELAY_STALENESS_THRESHOLD_DAYS } from "../lib/freshness.js";
import { timeOfDayAverageGW, totalTWh30d, trailingDays } from "../lib/profile.js";
import { hydroProfile, solarProfile } from "../lib/typical-profiles.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { withEstimatedWaste } from "../lib/waste-status.js";

const REGION_ID = "argentina";
/** Not the region's id: under that name the snapshot had the wind output and no loss. */
const CACHE_NAME = "argentina-wind-and-solar";

/** Wind and solar output that the grid could not take in 2023. */
const LOST_TWH_A_YEAR = 0.403;
/**
 * Cuyo's part of the 244.1 GWh lost in September, November and December 2025 and
 * February and March 2026, the months that the press splits by region. The plants
 * there are solar, so solar has at least this part. In 2023 solar had some 7%, by
 * CNEA's figures. Solar plants have been cut much more since.
 */
const SOLAR_SHARE = 132.4 / 244.1;
/** In San Juan and Mendoza. */
const SOLAR_NOON_UTC = 16.6;
const LOSS_NOTE =
  "Argentina's atomic energy commission (CNEA), from the daily reports of the grid operator CAMMESA: the grid could not take " +
  "403 GWh of wind and solar output in 2023, the one yearly total that could be read. It is spread evenly over the year. " +
  "The monthly counts that the press quotes show no lower level since: 308 GWh in six of the seven months from September 2025 to " +
  "March 2026. The division into wind and solar is an estimate from five of these months, in which Cuyo, where the plants are " +
  "solar, had 54% of the loss. In 2023 nearly all of it was wind.";

/** CAMMESA cdsrenovables rows are 5-minute MW. Omitting this made each row an hour (12×). */
export const CAMMESA_INTERVAL_HOURS = 5 / 60;
/** A shorter file is a shape extended to 30 days, not a 30-day sum. Same cutoff as unpublishedGenerationRegion. */
const SHORT_WINDOW_DAYS = 25;

const CAMMESA_RENEWABLES_URL =
  "https://cdsrenovables.cammesa.com/exhisto/RenovablesService/GetChartTotalTRDataSource/";

interface CammesaRenewablePoint {
  momento: string;
  eolica: number;
  fotovoltaica: number;
  hidraulica: number;
  biocombustible: number;
}

/** Format date as DD-MM-YYYY for CAMMESA API. */
function toCammesaDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

/**
 * Fetch CAMMESA renewables data for a single date.
 */
async function fetchCammesaRenewablesForDate(date: Date): Promise<CammesaRenewablePoint[]> {
  const dateStr = toCammesaDate(date);
  const url = `${CAMMESA_RENEWABLES_URL}?desde=${dateStr}&hasta=${dateStr}`;
  const data = await fetchJSON<CammesaRenewablePoint[]>(url, {
    method: "GET",
    headers: { "Accept": "application/json", "User-Agent": "Mozilla/5.0" },
    timeoutMs: 15000,
    retries: 2,
  });
  return Array.isArray(data) ? data : [];
}

/** CAMMESA's wind and solar output of the last N days from the live API. */
async function fetchCammesaOutput(days: number): Promise<CurtailmentPoint[]> {
  const points: CurtailmentPoint[] = [];
  const now = new Date();

  for (let offset = 0; offset < days; offset++) {
    const d = new Date(now.getTime() - offset * 24 * 3600 * 1000);
    let genPoints: CammesaRenewablePoint[];
    try {
      genPoints = await fetchCammesaRenewablesForDate(d);
    } catch (err) {
      console.warn(`[argentina] CAMMESA fetch failed for ${toCammesaDate(d)}: ${(err as Error).message}`);
      continue;
    }

    for (const pt of genPoints) {
      if (!pt.momento || pt.eolica == null) continue;
      try {
        const utcDate = new Date(pt.momento);
        if (isNaN(utcDate.getTime())) continue;
        const utcTs = utcDate.toISOString();

        const mw = pt.eolica + (pt.fotovoltaica || 0);
        if (mw > 0) points.push({ utcTimestamp: utcTs, mw, intervalHours: CAMMESA_INTERVAL_HOURS });
      } catch {
        // Skip bad timestamps
      }
    }
  }

  return points;
}

/**
 * Read CAMMESA data from the committed relay CSV.
 * Returns CurtailmentPoint[] with time-of-day average profile.
 */
function readCsvData(): CurtailmentPoint[] | null {
  const csvPath = join(process.cwd(), "data", "historical", "argentina-cammesa.csv");
  try {
    const csv = readFileSync(csvPath, "utf-8");
    const lines = csv.trim().split("\n");
    if (lines.length < 2) return null;

    // Skip header
    const points: CurtailmentPoint[] = [];
    for (let i = 1; i < lines.length; i++) {
      const [utcTs, eolicaMw, fotovoltaicaMw] = lines[i].split(",");
      const mw = parseFloat(eolicaMw) + parseFloat(fotovoltaicaMw);
      if (!Number.isFinite(mw) || mw <= 0) continue;

      points.push({ utcTimestamp: utcTs.trim(), mw, intervalHours: CAMMESA_INTERVAL_HOURS });
    }

    if (points.length < 24) return null;
    return points;
  } catch {
    return null;
  }
}

function windowSpanDays(points: CurtailmentPoint[]): number {
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    const t = Date.parse(p.utcTimestamp);
    if (!Number.isFinite(t)) continue;
    if (t < min) min = t;
    if (t > max) max = t;
  }
  if (!Number.isFinite(min) || max < min) return 0;
  return (max - min) / 86_400_000;
}

function latestTimestamp(points: CurtailmentPoint[]): string {
  let max = -Infinity;
  let iso = points[0]?.utcTimestamp ?? new Date().toISOString();
  for (const p of points) {
    const t = Date.parse(p.utcTimestamp);
    if (t > max) {
      max = t;
      iso = p.utcTimestamp;
    }
  }
  return iso;
}

/**
 * 30-day generation TWh. A window of at least 25 days sums MW × 5 minutes.
 * A shorter file (the committed June relay is about six days) uses the
 * diurnal mean extended across 30 days, so the short file is not filed as
 * the whole month and is not counted as if each 5-minute row were an hour.
 */
export function argentinaGenerationTWh(points: CurtailmentPoint[]): number {
  const stamped = points.map((p) => ({
    ...p,
    intervalHours: p.intervalHours ?? CAMMESA_INTERVAL_HOURS,
  }));
  if (windowSpanDays(stamped) >= SHORT_WINDOW_DAYS) return totalTWh30d(stamped);
  const profile = timeOfDayAverageGW(stamped);
  return (profile.reduce((sum, gw) => sum + gw, 0) * 30) / 1000;
}

/** Adds the yearly figure to a row that has the output. Its hours are unknown: solar follows a typical solar day, and wind is even. */
function withLoss(region: RegionData): RegionData {
  const solar = solarProfile(SOLAR_NOON_UTC, LOST_TWH_A_YEAR * SOLAR_SHARE);
  const wind = hydroProfile(LOST_TWH_A_YEAR * (1 - SOLAR_SHARE));
  return {
    ...withEstimatedWaste(region, solar.map((gw, hour) => gw + wind[hour]), "anchor-implied"),
    fuelShare: { solar: SOLAR_SHARE, wind: 1 - SOLAR_SHARE },
    fuelProfiles: { solar, wind },
    sourceNote: `${LOSS_NOTE} ${region.sourceNote}`,
  };
}

function regionFromGeneration(allPoints: CurtailmentPoint[], sourceNote: string): RegionData {
  // The abed relay appends to argentina-cammesa.csv daily; window to the trailing
  // 30 days so the span check and generationTotalTWh describe 30 days, not the file.
  const points = trailingDays(allPoints, 30);
  const lastTs = latestTimestamp(points);
  const spanDays = windowSpanDays(points);
  const short = spanDays < SHORT_WINDOW_DAYS;
  const note = short
    ? `${sourceNote} Window is ${spanDays.toFixed(1)} days, so generationTotalTWh is the observed diurnal mean extended across 30 days, not a sum of the short file.`
    : sourceNote;
  return withLoss({
    regionId: REGION_ID,
    profile: Array(24).fill(0),
    latestProfile: null,
    totalTWh: 0,
    peakGW: 0,
    lastUpdated: lastTs,
    lastSuccessAt: lastTs,
    sourceNote: note,
    sourceStatus: relayFreshness(lastTs, new Date(), RELAY_STALENESS_THRESHOLD_DAYS),
    generationProfile: timeOfDayAverageGW(points),
    generationTotalTWh: argentinaGenerationTWh(points),
  });
}

async function run({ probe = true } = {}): Promise<RegionData> {
  // 1. Try live CAMMESA API (only works from Argentine IPs)
  if (probe) {
    try {
      const points = await fetchCammesaOutput(30);
      if (points.length > 0) {
        return regionFromGeneration(
          points,
          `Output: CAMMESA's wind and solar by 5 minutes (cdsrenovables.cammesa.com), ${points.length} points to ${latestTimestamp(points)}.`,
        );
      }
    } catch (err) {
      console.error(`[argentina] CAMMESA live fetch failed: ${(err as Error).message}`);
      // Fall through to CSV fallback
    }
  }

  // 2. Try committed CSV (relay data from Abed, available at Vercel build time)
  const csvPoints = readCsvData();
  if (csvPoints && csvPoints.length > 0) {
    const windowCount = trailingDays(csvPoints, 30).length;
    return regionFromGeneration(
      csvPoints,
      `Output: CAMMESA's wind and solar by 5 minutes, from a daily copy (argentina-cammesa.csv), because the feed answers only ` +
        `in Argentina: ${windowCount} points in the last 30 days, to ${latestTimestamp(csvPoints)}.`,
    );
  }

  throw new Error("argentina: neither CAMMESA's feed nor the daily copy of it could be read");
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback(CACHE_NAME, () => run(), { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("argentina loader failed", err);
      process.exit(1);
    });
}

export const buildArgentinaData = () => run({ probe: false });
