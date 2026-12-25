/**
 * Output of New Zealand's wind, solar and geothermal plants. How much of it they
 * are told to turn down is not published, so the three rows carry output and no
 * waste.
 *
 * Replaces output × 1.3%, a rate without a source (December 2026).
 *
 * Source: the Electricity Authority's Generation_MD files, one a month, with the
 * output of every plant in every half hour. They moved from emi.ea.govt.nz to
 * Azure storage when anonymous FTP was retired:
 *   https://forum.emi.ea.govt.nz/thread/new-access-arrangements-to-emi-datasets-retirement-of-anonymous-ftp/
 */
import { pathToFileURL } from "node:url";
import { parseDelimitedRows } from "../lib/csv.js";
import { fetchText } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion, type UnpublishedProfileKind } from "../lib/waste-status.js";

const BASE_URL = "https://emidatasets.blob.core.windows.net/publicdata/Datasets/Wholesale/Generation/Generation_MD";
/** The files for March to November 2026 came out 24 to 50 days after the month, so the newest hour can be 81 days old. */
const STALE_AFTER_DAYS = 85;

const FUELS = ["wind", "solar", "geo"] as const;
type Fuel = (typeof FUELS)[number];
/** MW by hour. Each fuel has a point for every hour in the file, zero where it did not run. */
export type NzOutput = Record<Fuel, CurtailmentPoint[]>;

const PLANTS: Record<Fuel, { plants: string; kind: UnpublishedProfileKind }> = {
  wind: { plants: "wind farms", kind: "wind" },
  solar: { plants: "solar farms", kind: "solar" },
  geo: { plants: "geothermal plants", kind: "flat" },
};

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

export function parseEmiGenerationCsv(csv: string): NzOutput {
  const mwByHour: Record<Fuel, Map<string, number>> = { wind: new Map(), solar: new Map(), geo: new Map() };
  for (const row of parseDelimitedRows(csv, ",")) {
    const fuel = FUELS.find((name) => name === row.Fuel_Code?.toLowerCase());
    if (!fuel) continue;
    for (let tp = 1; tp <= 50; tp++) {
      const kwh = Number(row[`TP${tp}`] || 0);
      if (!Number.isFinite(kwh) || kwh <= 0) continue;
      const start = nzTradingPeriodUtc(row.Trading_Date, tp);
      if (!start) continue;
      const hour = `${start.slice(0, 13)}:00:00.000Z`;
      mwByHour[fuel].set(hour, (mwByHour[fuel].get(hour) ?? 0) + kwh / 1000);
    }
  }

  // An hour without sun is a zero in the solar average, not a gap.
  const hours = Array.from(new Set(FUELS.flatMap((fuel) => [...mwByHour[fuel].keys()]))).sort();
  const points = (fuel: Fuel): CurtailmentPoint[] =>
    hours.map((utcTimestamp) => ({ utcTimestamp, mw: mwByHour[fuel].get(utcTimestamp) ?? 0 }));
  return { wind: points("wind"), solar: points("solar"), geo: points("geo") };
}

/** The newest 30 days in the monthly files, which come oldest first. */
export function newestThirtyDays(files: NzOutput[]): NzOutput {
  const window = (fuel: Fuel): CurtailmentPoint[] => {
    const points = thirtyDayWindow(files.flatMap((file) => file[fuel]), "NZ EMI");
    if (!points.some((point) => point.mw > 0)) throw new Error(`NZ EMI: no ${fuel} output in 30 days`);
    return points;
  };
  return { wind: window("wind"), solar: window("solar"), geo: window("geo") };
}

export function buildNewZealandOutput(output: NzOutput, now: Date): Record<Fuel, RegionData> {
  const region = (fuel: Fuel): RegionData => {
    const { plants, kind } = PLANTS[fuel];
    const points = output[fuel];
    const stopped = relayFreshness(points.at(-1)?.utcTimestamp, now, STALE_AFTER_DAYS) === "degraded";
    return {
      ...unpublishedGenerationRegion(
        `new-zealand-${fuel}`,
        kind,
        points,
        `Electricity Authority (EMI) Generation_MD: half-hourly output of New Zealand's ${plants}. ` +
          `Waste unpublished: no count of what they are told to turn down was found.`,
      ),
      // The newest hour is weeks old even when the fetch worked, so it does not say how old the record is.
      ...(stopped ? { sourceStatus: "degraded" as const } : { lastSuccessAt: now.toISOString() }),
    };
  };
  return { wind: region("wind"), solar: region("solar"), geo: region("geo") };
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const run = async (): Promise<Record<Fuel, RegionData>> => {
  const now = new Date();
  // EMI Generation_MD CSVs are published with a ~1–1.5 month lag, so the
  // current and previous calendar months are usually 404. Look back five
  // months so we reliably catch the two most-recent published files.
  const LOOKBACK = 5;
  const months = Array.from({ length: LOOKBACK }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)),
  );
  const fetched: NzOutput[] = [];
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
  return buildNewZealandOutput(newestThirtyDays(fetched.reverse()), now);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<Fuel, RegionData>>("new-zealand-output", run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("new-zealand-output loader failed", err);
      process.exit(1);
    });
}
