/**
 * AEMO per-DUID plant split loader.
 *
 * Reads the same daily reports as aemo.json.ts (src/lib/aemo-reports.ts) but
 * retains DUID-level granularity instead of collapsing to state-level
 * buckets. Each qualifying DUID becomes its own RegionData entry keyed by
 * `aemo-<duid>-<fueltech>`.
 *
 * Emission is gated to `PER_PLANT_DUIDS` and to nothing else. That set is the
 * same one aemo.json.ts excludes from its state aggregates, so the
 * aggregate-minus-named contract (#298) — total = rest-of-state + named =
 * full state, counted once — holds only while every registry DUID is emitted
 * here. A registry plant that recorded no curtailment in the window is
 * therefore emitted as a measured zero rather than dropped.
 *
 * Coordinates sourced from OpenNEM GitHub (opennem/opennem — CC BY 4.0):
 * 215 wind+solar DUIDs with verified lat/lon. 49 unit-map DUIDs without
 * OpenNEM coords fall back to state centroids.
 */

import { pathToFileURL } from "node:url";
import { DISPATCH_INTERVAL_HOURS, farmIntervals, measuredOutput, readNewestReports, STALE_AFTER_DAYS } from "../lib/aemo-reports.js";
import { hourlyAverage } from "../lib/csv.js";
import { relayFreshness } from "../lib/freshness.js";
import { latestCompleteUtcDayProfileGW, peakGW, timeOfDayAverageGW, totalTWh30d } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { AEMO_UNIT_MAP, PER_PLANT_DUIDS } from "./aemo-unit-map.js";
import { AEMO_DUID_COORDS } from "./aemo-duid-coords.js";

// ─── Region code → state ID mapping (shared with aemo.json.ts) ───────────────

type AemoFuel = "wind" | "solar";

const REGION_CODE_TO_ID: Record<string, string> = {
  NSW1: "nsw",
  VIC1: "vic",
  QLD1: "qld",
  SA1:  "sa",
  TAS1: "tas",
};

// ─── State centroids for lat/lon fallback (OpenNEM doesn't cover all DUIDs) ──

const STATE_CENTROIDS: Record<string, { lat: number; lon: number }> = {
  nsw: { lat: -32.0, lon: 147.0 },
  vic: { lat: -37.8, lon: 145.0 },
  qld: { lat: -23.0, lon: 149.0 },
  sa:  { lat: -30.0, lon: 139.0 },
  tas: { lat: -42.0, lon: 146.5 },
};

// ─── Per-DUID parsed output ─────────────────────────────────────────────────

interface PerDuidEntry {
  /** One point per dispatch interval in the file, zero where the plant was not cut. */
  points: CurtailmentPoint[];
  /**
   * Dispatched output (TOTALCLEARED) for this DUID across EVERY dispatch
   * interval in the file, not just the SEMIDISPATCHCAP ones that `points`
   * covers. That distinction is the whole point: a denominator summed only over
   * constrained intervals would inflate the share enormously.
   *
   * NEMWEB publishes TOTALCLEARED as its own measured field, so it is not the
   * multiplicand of the curtailment number the way a calibration-rate loader's
   * generation is — hence `generationBasis: "measured-independent"` downstream.
   */
  genPoints: CurtailmentPoint[];
  fueltech: AemoFuel;
  duid: string;
  regionCode: string;
}

// ─── CSV parser — bucketed by DUID instead of state ─────────────────────────

/**
 * The loss and the output of each per-plant DUID in one daily report. Both
 * series keep their zeros. The profiles average over the points they are given,
 * so without them an interval of output at dawn, or one cut interval in twelve,
 * counted as a full hour.
 */
export function parseAemoDispatchCsvPerDuid(csv: string): Map<string, PerDuidEntry> {
  const plants = new Map<string, PerDuidEntry>();
  const isPlant = (duid: string) => PER_PLANT_DUIDS.has(duid) && Object.hasOwn(AEMO_UNIT_MAP, duid);
  for (const { duid, utcTimestamp, cutMw, outputMw } of farmIntervals(csv, isPlant)) {
    let plant = plants.get(duid);
    if (!plant) {
      const { region, fueltech } = AEMO_UNIT_MAP[duid as keyof typeof AEMO_UNIT_MAP];
      plants.set(duid, (plant = { points: [], genPoints: [], fueltech, duid, regionCode: region }));
    }
    plant.points.push({ utcTimestamp, mw: cutMw, intervalHours: DISPATCH_INTERVAL_HOURS });
    plant.genPoints.push({ utcTimestamp, mw: outputMw, intervalHours: DISPATCH_INTERVAL_HOURS });
  }
  const byTime = (a: CurtailmentPoint, b: CurtailmentPoint) => a.utcTimestamp.localeCompare(b.utcTimestamp);
  for (const { points, genPoints } of plants.values()) {
    points.sort(byTime);
    genPoints.sort(byTime);
  }
  return plants;
}

// ─── Main loader ─────────────────────────────────────────────────────────────

export interface PerPlantRegionData extends RegionData {
  lat: number;
  lon: number;
  duid: string;
  fueltech: AemoFuel;
}

const run = async (): Promise<Record<string, PerPlantRegionData>> => {
  // Accumulate per-DUID points across all 30 days of CSVs
  const duidAccumulator = new Map<string, {
    allPoints: CurtailmentPoint[];
    allGenPoints: CurtailmentPoint[];
    fueltech: AemoFuel;
    duid: string;
    regionCode: string;
  }>();

  for (const parsed of await readNewestReports(parseAemoDispatchCsvPerDuid)) {
    for (const [duid, entry] of parsed) {
      let acc = duidAccumulator.get(duid);
      if (!acc) {
        acc = {
          allPoints: [],
          allGenPoints: [],
          fueltech: entry.fueltech,
          duid: entry.duid,
          regionCode: entry.regionCode,
        };
        duidAccumulator.set(duid, acc);
      }
      acc.allPoints.push(...entry.points);
      acc.allGenPoints.push(...entry.genPoints);
    }
  }

  // Silent-zero guard: if no DUID was cut in 30 days, something is wrong.
  if (![...duidAccumulator.values()].some((a) => a.allPoints.some((p) => p.mw > 0))) {
    throw new Error(
      "AEMO per-plant: 30 days of NEMWEB dispatch CSVs produced zero curtailment — upstream outage or format change. Falling back to last-good snapshot.",
    );
  }

  // `lastUpdated` on a plant without rows comes from the feed's most recent
  // interval rather than wall-clock now, so the region never claims more source
  // freshness than the feed actually has. (`lastSuccessAt` is a
  // different question — "when did this snapshot last refresh successfully" —
  // and withFallback's stampLive correctly restamps it to build time.)
  const feedLatestUtc = [...duidAccumulator.values()].reduce(
    (latest, a) => a.allPoints.reduce((l, p) => (p.utcTimestamp > l ? p.utcTimestamp : l), latest),
    "",
  );

  return buildPerPlantRegions(duidAccumulator, { feedLatestUtc });
};

// ─── Region assembly ─────────────────────────────────────────────────────────

export interface PerDuidAccumulatorEntry {
  allPoints: CurtailmentPoint[];
  /** Dispatched output across every interval; see `PerDuidEntry.genPoints`. */
  allGenPoints?: CurtailmentPoint[];
  fueltech: AemoFuel;
  duid: string;
  regionCode: string;
}

/**
 * Build one RegionData per registry DUID.
 *
 * Registry membership (`PER_PLANT_DUIDS`) is the ONLY gate. aemo.json.ts
 * excludes every registry DUID from its state aggregates unconditionally, so
 * a magnitude filter here would not merely hide a plant — it would delete that
 * plant's curtailment from the dataset, because nothing else counts it. The
 * 0.01 TWh/30d floor this replaced did exactly that to 7 of the 10 plants
 * (verified against a live NEMWEB build, 2026-09-06).
 *
 * A registry DUID with no point above zero curtailed nothing in the window.
 * SEMIDISPATCHCAP may still have fired on it — being capped is not the same as
 * being constrained below what was available — so this is a measured zero from
 * a demonstrably live feed, and it is emitted as an all-zero region whose
 * `lastUpdated` is the feed's latest interval. `scripts/lib/zero-allowlist.ts`
 * carries the matching exemption for the all-zero snapshot check.
 */
export function buildPerPlantRegions(
  accumulator: ReadonlyMap<string, PerDuidAccumulatorEntry>,
  opts: { feedLatestUtc: string; now?: Date },
): Record<string, PerPlantRegionData> {
  const out: Record<string, PerPlantRegionData> = {};

  for (const duid of PER_PLANT_DUIDS) {
    const acc = accumulator.get(duid);
    const unit: { region: string; fueltech: AemoFuel } | undefined =
      AEMO_UNIT_MAP[duid as keyof typeof AEMO_UNIT_MAP];
    const fueltech: AemoFuel | undefined = acc?.fueltech ?? unit?.fueltech;
    const regionCode = acc?.regionCode ?? unit?.region;
    if (!fueltech || !regionCode) {
      // Throw rather than skip: aemo.json.ts has already excluded this DUID
      // from its state aggregate, so skipping would silently drop the plant.
      // Throwing degrades the loader to its last-good snapshot instead.
      throw new Error(
        `AEMO per-plant: registry DUID ${duid} has no usable AEMO_UNIT_MAP entry, ` +
          `so its region id cannot be derived — and aemo.json.ts has already ` +
          `excluded it from the state aggregate.`,
      );
    }

    const points = acc?.allPoints ?? [];
    const hourlyPoints = hourlyAverage(points);
    const stateCode = REGION_CODE_TO_ID[regionCode] ?? "nsw";
    const opennemCoords = AEMO_DUID_COORDS[duid];
    const coords = opennemCoords
      ?? (STATE_CENTROIDS[stateCode] ?? { lat: -33.0, lon: 145.0 });
    const regionId = `aemo-${duid.toLowerCase()}-${fueltech}`;
    const coordSource = opennemCoords ? "OpenNEM GIS" : `state-centroid fallback (${stateCode})`;
    const observedAt = points.at(-1)?.utcTimestamp ?? opts.feedLatestUtc;

    out[regionId] = {
      regionId,
      profile: timeOfDayAverageGW(hourlyPoints),
      latestProfile: latestCompleteUtcDayProfileGW(points),
      totalTWh: totalTWh30d(points),
      peakGW: peakGW(hourlyPoints),
      lat: coords.lat,
      lon: coords.lon,
      duid,
      fueltech,
      lastUpdated: observedAt,
      lastSuccessAt: observedAt,
      sourceStatus: relayFreshness(opts.feedLatestUtc, opts.now ?? new Date(), STALE_AFTER_DAYS),
      ...measuredOutput(acc?.allGenPoints ?? []),
      sourceNote:
        `NEMWEB SEMIDISPATCHCAP per-DUID curtailment — ` +
        `${fueltech} plant ${duid} (${regionCode}). ` +
        `Coordinates: ${coordSource}.` +
        (points.some((p) => p.mw > 0)
          ? ""
          : ` Measured zero: the feed is current to ${opts.feedLatestUtc} but this ` +
            `plant recorded no curtailment across the 30-day window.`),
    };
  }

  return out;
}

// ─── CLI entry point ─────────────────────────────────────────────────────────

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, PerPlantRegionData>>("aemo-per-plant", run, {
    regionTier: "live" as const,
    tagCached: (c) => Object.fromEntries(
      Object.entries(c).map(([k, v]) => [k, { ...v, sourceStatus: "cached" as const }]),
    ) as Record<string, PerPlantRegionData>,
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("aemo-per-plant loader failed", err);
      process.exit(1);
    });
}

// ─── Export for Observable Framework integration ──────────────────────────────
export const buildAemoPerPlantData = () => run();
