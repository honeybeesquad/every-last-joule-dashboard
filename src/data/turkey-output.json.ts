/**
 * Output of Türkiye's wind and solar plants. How much of it the grid operator cuts is
 * not published, so the two rows carry output and no waste.
 *
 * Replaces output × 0.8%, a rate without a source (December 2026).
 *
 * EPIAS's open dashboard has the current day only, from midnight in Istanbul. So a row
 * has the output of the newest day that a build has seen to 8 p.m. at least, times 30.
 * Builds earlier in the day keep the record of the day before.
 *
 * In November 2026 the dashboard had 4.1 of the 4.5 TWh of wind that Ember counts for the
 * country, and 0.46 of the 2.18 TWh of solar.
 */
import { pathToFileURL } from "node:url";
import { fetchJSON } from "../lib/fetch.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";

const CACHE_NAME = "turkey-output";
const API = "https://seffaflik.epias.com.tr/electricity-service/v1/dashboard/realtime-generation";
const HOUR_MS = 3_600_000;
const ISTANBUL_MS = 3 * HOUR_MS;
const HOURS_NEEDED = 20;

/** The dashboard's name for each fuel, and how much of the fuel's output it has. */
const FUELS = {
  wind: { field: "wind", covers: "nine tenths of what Ember counts" },
  solar: { field: "sun", covers: "a fifth of what Ember counts" },
} as const;
type Fuel = keyof typeof FUELS;

interface Hour {
  date: string;
  wind?: number | null;
  sun?: number | null;
}

/**
 * The hours of today that all plants have reported, from midnight in Istanbul. The
 * country always has wind, so an hour without any is still to come, and the newest one
 * with some is still filling up.
 */
export function completeHours(items: readonly Hour[] = []): Hour[] {
  const hours = [...items].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const midnight = Date.parse(hours[0]?.date);
  if ((midnight + ISTANBUL_MS) % (24 * HOUR_MS) !== 0) return [];
  const end = hours.findIndex(({ date, wind }, i) => !(Number(wind) > 0) || Date.parse(date) !== midnight + i * HOUR_MS);
  return hours.slice(0, end < 0 ? undefined : end).slice(0, -1);
}

/** 24 hours in MW. The rest of the evening has no sun, and wind on its way back to the level at midnight. */
export function wholeDay(mw: readonly number[], fuel: Fuel): number[] {
  const missing = 24 - mw.length;
  const [first, last] = [mw[0], mw.at(-1)!];
  const evening = Array.from({ length: missing }, (_, i) => fuel === "solar" ? 0 : last + ((first - last) * (i + 1)) / (missing + 1));
  return [...mw, ...evening];
}

export function buildTurkeyOutput(
  items: readonly Hour[] | undefined,
  lastGood: Readonly<Record<string, RegionData>>,
  now: Date,
): Record<string, RegionData> {
  const hours = completeHours(items);
  return Object.fromEntries((Object.keys(FUELS) as Fuel[]).map((fuel) => {
    const id = `turkey-${fuel}`;
    const { field, covers } = FUELS[fuel];
    if (hours.length < HOURS_NEEDED) {
      return [id, keepLastGood(CACHE_NAME, id, lastGood, `has ${hours.length} complete hours of today`, now)];
    }
    const mw = hours.map((hour) => Number(hour[field] ?? 0));
    if (!mw.slice(10, 16).every((atMidday) => atMidday > 0)) {
      return [id, keepLastGood(CACHE_NAME, id, lastGood, "reads no output at midday", now)];
    }
    const midnight = Date.parse(hours[0].date);
    const points = wholeDay(mw, fuel).map((value, i) => ({ utcTimestamp: new Date(midnight + i * HOUR_MS).toISOString(), mw: value }));
    const day = new Date(midnight + ISTANBUL_MS).toISOString().slice(0, 10);
    return [
      id,
      {
        ...unpublishedGenerationRegion(
          id,
          fuel,
          points,
          `EPIAS Transparency Platform: ${fuel} output of ${day}, times 30 (about ${covers}). Waste unpublished: no count of cuts was found.`,
        ),
        // The last hours of the points are still to come.
        lastUpdated: points[hours.length - 1].utcTimestamp,
        lastSuccessAt: now.toISOString(),
      },
    ];
  }));
}

const run = async (): Promise<Record<string, RegionData>> => {
  const { items } = await fetchJSON<{ items?: Hour[] }>(API, {
    headers: { Accept: "application/json", "User-Agent": "every-last-joule-dashboard/1.0" },
    retries: 2,
    timeoutMs: 30_000,
  });
  return buildTurkeyOutput(items, readLastGood(CACHE_NAME), new Date());
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error(`${CACHE_NAME} loader failed`, err);
      process.exit(1);
    });
}
