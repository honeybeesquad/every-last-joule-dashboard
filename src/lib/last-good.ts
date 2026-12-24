import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_STALENESS_THRESHOLD_HOURS } from "./resilient.js";
import type { RegionData } from "./types.js";

/**
 * A loader's last good records, for one that can serve some of its regions from
 * them and the rest fresh. Empty when there is no readable snapshot.
 */
export function readLastGood(cacheName: string): Record<string, RegionData> {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), "data", "snapshots", "last-good", `${cacheName}.json`), "utf-8"));
  } catch {
    return {};
  }
}

/**
 * One region's last good record, to stand in for a fresh one. Its data and
 * times stay as they were. It reads `degraded` once it is a day old, or if it
 * was `degraded` already. `reason` completes "<regionId> …" in the log.
 *
 * Throws when there is no record, so that withFallback serves the whole last
 * good snapshot.
 */
export function keepLastGood(
  cacheName: string,
  regionId: string,
  lastGood: Readonly<Record<string, RegionData>>,
  reason: string,
  now: Date,
): RegionData {
  const record = lastGood[regionId];
  if (!record) throw new Error(`${regionId} ${reason}, and has no last-good record`);
  console.warn(`[${cacheName}] ${regionId} ${reason}; keeping its last-good record`);
  const ageHours = (now.getTime() - Date.parse(record.lastSuccessAt)) / 3_600_000;
  const recent = record.sourceStatus !== "degraded" && ageHours <= DEFAULT_STALENESS_THRESHOLD_HOURS;
  return { ...record, sourceStatus: recent ? "cached" : "degraded" };
}
