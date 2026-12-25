/**
 * Output of Türkiye's wind and solar plants. How much of it the grid operator cuts is
 * not published, so the two rows carry output and no waste.
 *
 * Replaces output × 0.8%, a rate without a source (December 2026).
 *
 * EPIAS's open dashboard has the current day only, from midnight in Istanbul. So the
 * row has the newest reading of each hour of the day: today's, or the one that an
 * earlier build took. The 30-day output is that day times 30.
 *
 * In November 2026 the dashboard had 3.9 of the 4.5 TWh of wind that Ember counts for the
 * country, and 0.46 of the 2.18 TWh of solar.
 */
import { pathToFileURL } from "node:url";
import { fetchJSON } from "../lib/fetch.js";
import { readLastGood } from "../lib/last-good.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";

const CACHE_NAME = "turkey-output";
const API = "https://seffaflik.epias.com.tr/electricity-service/v1/dashboard/realtime-generation";
const HOUR_MS = 3_600_000;
/** 23:00 in Istanbul. No build has found that hour on the dashboard, which starts the next day first. */
const NEVER_SHOWN_UTC = 20;
/**
 * After a longer gap between builds, the hours that today still lacks are not taken from
 * the earlier record. The last good record is then served until a build has seen a whole day.
 */
const KEEP_READINGS_MS = 48 * HOUR_MS;

/** The dashboard's name for each fuel. */
const FIELDS = { wind: "wind", solar: "sun" } as const;
type Fuel = keyof typeof FIELDS;

/** Hours in which the country's output is never zero. For solar, 10:00 to 16:00 in Istanbul. */
const NEVER_ZERO_UTC: Readonly<Record<Fuel, (hour: number) => boolean>> = {
  wind: () => true,
  solar: (hour) => hour >= 7 && hour < 13,
};

/** How much of the fuel's output the dashboard has. */
const COVERS: Readonly<Record<Fuel, string>> = {
  wind: "nine tenths of what Ember counts",
  solar: "a fifth of what Ember counts",
};

interface EpiasDashboardResponse {
  items?: Array<{ date?: string; wind?: number | null; sun?: number | null }>;
}

/** Today's hours of one fuel, oldest first. */
export function parseEpiasDashboard({ items = [] }: EpiasDashboardResponse, fuel: Fuel): CurtailmentPoint[] {
  return items
    .flatMap(({ date, [FIELDS[fuel]]: mw }) => {
      const startMs = Date.parse(date ?? "");
      if (Number.isNaN(startMs) || mw === null) return [];
      // Neither a renamed field nor a dead one may read as a zero.
      if (mw === undefined || (mw <= 0 && NEVER_ZERO_UTC[fuel](new Date(startMs).getUTCHours()))) {
        throw new Error(`EPIAS dashboard: no "${FIELDS[fuel]}" output at ${date}`);
      }
      return [{ utcTimestamp: new Date(startMs).toISOString(), mw: Math.max(0, mw) }];
    })
    .sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
}

/** The 24 hours up to the newest one of `today`. Those that `today` lacks come from the `earlier` record. */
export function newestDay(today: CurtailmentPoint[], earlier: RegionData | undefined): CurtailmentPoint[] {
  const newestMs = Date.parse(today.at(-1)!.utcTimestamp);
  const isRecent = earlier !== undefined && newestMs - Date.parse(earlier.lastUpdated) <= KEEP_READINGS_MS;
  const byHourUtc = ((isRecent && earlier.generationProfile) || []).map((gw) => gw * 1000);
  for (const { utcTimestamp, mw } of today) byHourUtc[new Date(utcTimestamp).getUTCHours()] = mw;
  // Halfway between its neighbours.
  byHourUtc[NEVER_SHOWN_UTC] = (byHourUtc[NEVER_SHOWN_UTC - 1] + byHourUtc[NEVER_SHOWN_UTC + 1]) / 2;

  return Array.from({ length: 24 }, (_, i) => new Date(newestMs - (23 - i) * HOUR_MS))
    .map((start) => ({ utcTimestamp: start.toISOString(), mw: byHourUtc[start.getUTCHours()] }))
    .filter(({ mw }) => Number.isFinite(mw));
}

export function buildTurkeyOutput(
  response: EpiasDashboardResponse,
  earlier: Readonly<Record<string, RegionData>>,
): Record<string, RegionData> {
  return Object.fromEntries((Object.keys(FIELDS) as Fuel[]).map((fuel) => {
    const id = `turkey-${fuel}`;
    const today = parseEpiasDashboard(response, fuel);
    if (today.length === 0) throw new Error("EPIAS dashboard returned no hours");
    return [
      id,
      unpublishedGenerationRegion(
        id,
        fuel,
        newestDay(today, earlier[id]),
        `EPIAS Transparency Platform: ${fuel} output, the newest reading of each hour of the day, times 30 (about ${COVERS[fuel]}). ` +
          "Waste unpublished: no count of cuts was found.",
      ),
    ];
  }));
}

const run = async (): Promise<Record<string, RegionData>> => {
  const response = await fetchJSON<EpiasDashboardResponse>(API, {
    headers: { Accept: "application/json", "User-Agent": "every-last-joule-dashboard/1.0" },
    retries: 2,
    timeoutMs: 30_000,
  });
  return buildTurkeyOutput(response, readLastGood(CACHE_NAME));
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error(`${CACHE_NAME} loader failed`, err);
      process.exit(1);
    });
}
