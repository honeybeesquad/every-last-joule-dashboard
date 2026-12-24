import type { CurtailmentPoint } from "./types";

/**
 * Bucket points by their UTC hour-of-day and return the average MW per hour,
 * converted to GW. Output length is always 24.
 * Intended to smooth noise in sub-hourly data across a 30-day window.
 */
export function timeOfDayAverageGW(points: CurtailmentPoint[]): number[] {
  const sums = new Array(24).fill(0);
  const counts = new Array(24).fill(0);
  for (const p of points) {
    const hour = new Date(p.utcTimestamp).getUTCHours();
    sums[hour] += p.mw;
    counts[hour] += 1;
  }
  return sums.map((sum, i) => (counts[i] > 0 ? sum / counts[i] / 1000 : 0));
}

/**
 * Return the most recent complete UTC-day profile as 24 GW values.
 * Points are bucketed to UTC hours first, so sub-hourly source cadence becomes
 * an hourly average. Missing any hour for a day makes that day ineligible.
 */
export function latestCompleteUtcDayProfileGW(points: CurtailmentPoint[]): number[] | null {
  const hourly = new Map<string, { sum: number; count: number }>();
  for (const p of points) {
    const d = new Date(p.utcTimestamp);
    if (Number.isNaN(d.getTime())) continue;
    d.setUTCMinutes(0, 0, 0);
    const key = d.toISOString();
    const bucket = hourly.get(key) ?? { sum: 0, count: 0 };
    bucket.sum += Math.max(0, p.mw);
    bucket.count += 1;
    hourly.set(key, bucket);
  }

  const dayKeys = Array.from(new Set(Array.from(hourly.keys()).map((key) => key.slice(0, 10))))
    .sort()
    .reverse();

  for (const day of dayKeys) {
    const profile: number[] = [];
    let complete = true;
    for (let hour = 0; hour < 24; hour++) {
      const key = `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`;
      const bucket = hourly.get(key);
      if (!bucket || bucket.count === 0) {
        complete = false;
        break;
      }
      profile.push(bucket.sum / bucket.count / 1000);
    }
    if (complete) return profile;
  }

  return null;
}

/**
 * The points within `days` of the latest timestamp (exclusive start, inclusive
 * end). totalTWh30d sums whatever it is given, so a loader that reads an
 * append-only relay file must window it first, or the "30-day" total grows with
 * the file. Points with unparseable timestamps are dropped.
 */
export function trailingDays<T extends { utcTimestamp: string }>(points: T[], days = 30): T[] {
  let latestMs = -Infinity;
  for (const p of points) {
    const t = Date.parse(p.utcTimestamp);
    if (t > latestMs) latestMs = t;
  }
  if (!Number.isFinite(latestMs)) return [];
  const startMs = latestMs - days * 86_400_000;
  return points.filter((p) => Date.parse(p.utcTimestamp) > startMs);
}

/** 27.5 of 30 days. Below it scripts/lib/window-ratio.ts calls a 30-day total short. */
export const MIN_WINDOW_HOURS = 660;

/**
 * The 30 days up to the newest point, for a series with one point per interval.
 * Throws when they hold fewer than MIN_WINDOW_HOURS hours of data: their sum is
 * published as a 30-day total, so a feed that starts late or has long gaps must
 * not pass for a quiet month.
 */
export function thirtyDayWindow<T extends { utcTimestamp: string; intervalHours?: number }>(
  points: T[],
  name: string,
): T[] {
  const window = trailingDays(points, 30);
  const hours = window.reduce((sum, p) => sum + (p.intervalHours ?? 1), 0);
  if (hours < MIN_WINDOW_HOURS) {
    throw new Error(`${name}: ${hours} hours of data in 30 days, and a 30-day total needs ${MIN_WINDOW_HOURS}`);
  }
  return window;
}

/**
 * Total TWh observed across the supplied points. Each point contributes MW
 * times its represented duration in hours; hourly loaders can omit the
 * interval and retain the historical 1h default.
 */
export function totalTWh30d(points: CurtailmentPoint[], defaultIntervalHours = 1): number {
  const mwh = points.reduce((sum, p) => sum + p.mw * (p.intervalHours ?? defaultIntervalHours), 0);
  return mwh / 1_000_000; // MWh -> TWh
}

/**
 * One point for every interval that starts in [startMs, endMs), at zero where
 * `mwByStartMs` has none. An operator that logs its interventions lists only the
 * intervals with a cut, and `timeOfDayAverageGW` divides by the points it is
 * given, so without the zeros a profile averages the bad days alone. Use it only
 * where a missing interval means no cut, not a gap in the data.
 */
export function zeroFilledPoints(
  mwByStartMs: ReadonlyMap<number, number>,
  startMs: number,
  endMs: number,
  intervalHours: number,
): CurtailmentPoint[] {
  const points: CurtailmentPoint[] = [];
  for (let t = startMs; t < endMs; t += intervalHours * 3_600_000) {
    points.push({ utcTimestamp: new Date(t).toISOString(), mw: mwByStartMs.get(t) ?? 0, intervalHours });
  }
  return points;
}

/** Peak GW observed across any hour bucket in the averaged profile. */
export function peakGW(points: CurtailmentPoint[]): number {
  const profile = timeOfDayAverageGW(points);
  return Math.max(0, ...profile);
}
