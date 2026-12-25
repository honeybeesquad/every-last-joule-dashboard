/**
 * Solar output in Peninsular Malaysia, every ten minutes. How much is turned
 * down is not published, so the row carries output and no waste.
 *
 * Replaces output × 1%, or a typical day scaled to 0.15 TWh a year whenever the
 * feed was down. Both rested on a volume credited to the energy commission and
 * IRENA without a document, and on 15 TWh a year of output where the feed shows
 * less than 4 (December 2026).
 *
 * Source: the Grid System Operator's page of generation by fuel, no key:
 *   https://www.gso.org.my/SystemData/CurrentGen.aspx
 */
import { pathToFileURL } from "node:url";
import { fetchJSON } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";
import { addDays, zonedDay } from "../lib/zoned-days.js";

const GSO_GEN_URL = "https://www.gso.org.my/SystemData/CurrentGen.aspx/GetChartDataSource";
const KUALA_LUMPUR = "Asia/Kuala_Lumpur";
/** Six readings an hour. `totalTWh30d` takes a point for a full hour unless it is told otherwise. */
const GSO_INTERVAL_HOURS = 1 / 6;
/** The page shows the current day as it goes. */
const STALE_AFTER_DAYS = 3;

export interface GsoReading {
  /** Local time without a zone: "2026-06-18T00:10:00". */
  DT: string;
  /** MW */
  Solar: number | null;
}

/** A reading below zero is a time without output, not a gap in the feed. */
export function gsoSolarPoints(readings: GsoReading[]): CurtailmentPoint[] {
  return readings.flatMap(({ DT, Solar }) => {
    const start = Date.parse(`${DT}+08:00`);
    if (!Number.isFinite(start) || typeof Solar !== "number" || !Number.isFinite(Solar)) return [];
    return [{ utcTimestamp: new Date(start).toISOString(), mw: Math.max(0, Solar), intervalHours: GSO_INTERVAL_HOURS }];
  });
}

export function buildMalaysiaOutput(points: CurtailmentPoint[], now: Date): RegionData {
  const window = thirtyDayWindow(points, "GSO Malaysia");
  const stopped = relayFreshness(window.at(-1)?.utcTimestamp, now, STALE_AFTER_DAYS) === "degraded";
  return {
    ...unpublishedGenerationRegion(
      "malaysia",
      "solar",
      window,
      "Grid System Operator (GSO): solar output in Peninsular Malaysia, every ten minutes. " +
        "Waste unpublished: no count of what solar plants are told to turn down was found.",
    ),
    ...(stopped ? { sourceStatus: "degraded" as const } : { lastSuccessAt: now.toISOString() }),
  };
}

async function fetchDay(day: string): Promise<CurtailmentPoint[]> {
  const date = day.split("-").reverse().join("/");
  const response = await fetchJSON<{ d: string }>(GSO_GEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ Fromdate: date, Todate: date }),
    timeoutMs: 15000,
    retries: 1,
  });
  // JSON inside JSON: {"d": "[{…}, …]"}
  return gsoSolarPoints(JSON.parse(response.d) as GsoReading[]);
}

/**
 * Today and the 30 days before it, without the days that fail. If the two latest
 * both fail, the feed is down, and 29 more requests would only hold up the build.
 */
export async function collectDays(
  now: Date,
  fetchOne: (day: string) => Promise<CurtailmentPoint[]> = fetchDay,
): Promise<CurtailmentPoint[]> {
  const today = zonedDay(now.getTime(), KUALA_LUMPUR);
  const days: CurtailmentPoint[][] = [];
  for (let back = 0; back <= 30; back++) {
    const day = addDays(today, -back);
    try {
      days.unshift(await fetchOne(day));
    } catch (err) {
      console.warn(`[malaysia-output] ${day}: ${(err as Error).message}`);
      if (back === 1 && days.length === 0) throw err;
    }
  }
  return days.flat();
}

const run = async (): Promise<RegionData> => {
  const now = new Date();
  return buildMalaysiaOutput(await collectDays(now), now);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("malaysia-output", run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("malaysia-output loader failed", err);
      process.exit(1);
    });
}
