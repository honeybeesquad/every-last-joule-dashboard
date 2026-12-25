import type { Region, RegionData } from "./types.js";

export type QualityBucket = "measured" | "anchored" | "estimated";
/** What the pages show: the bucket, or that there is no waste figure to judge. */
export type PageQuality = QualityBucket | "none";
export type DotStyle = "solid" | "ringed" | "hollow" | "degraded";

/** confidenceTier values of a loss that the grid operator's own figures show. */
const MEASURED_TIERS = new Set([
  "T1a-live-tso",
  "T1-live-TSO", // pre-2026-04-25 alias
]);
/** confidenceTier values of a loss that rests on a published volume or rate. */
const ANCHORED_TIERS = new Set([
  "T1b-live-domestic-anchored",
  "T1c-live-neighbour-anchored",
  "T2-annual-calibrated",
]);

/** The same for region.tier, where there is no record to read. */
const ANCHORED_REGION_TIERS = new Set([
  "live-domestic-anchored",
  "live-neighbour-anchored",
  "anchored",
]);

/**
 * Coarse data-quality bucket for globe encoding. Prefers the per-snapshot
 * `confidenceTier`; falls back to the canonical `region.tier` when a loader
 * has not stamped one. Anything not measured/anchored (incl. T3-modelled,
 * T4-structural-gap, or unknown) is "estimated".
 *
 * "Measured" is about the loss, not the feed: live output times a published
 * rate is "anchored", however fresh the output is.
 */
export function qualityBucket(region: Region, data?: RegionData | null): QualityBucket {
  const ct = data?.confidenceTier;
  if (ct) {
    if (MEASURED_TIERS.has(ct)) return "measured";
    if (ANCHORED_TIERS.has(ct)) return "anchored";
    return "estimated";
  }
  if (region.tier === "live") return "measured";
  if (ANCHORED_REGION_TIERS.has(region.tier)) return "anchored";
  return "estimated";
}

/** Pillar opacity factor per bucket. Multiplies into globe.js visible×sunDim. */
export function qualityOpacity(bucket: QualityBucket): number {
  switch (bucket) {
    case "measured":
      return 1.0;
    case "anchored":
      return 0.8;
    case "estimated":
      return 0.62;
  }
}

/**
 * Base-dot style. A `degraded` sourceStatus (a feed >24h stale, or a record
 * standing in for a failed fetch) overrides the bucket dot with the amber-ring
 * alarm; live/cached use the bucket dot.
 */
export function dotStyleFor(bucket: QualityBucket, sourceStatus?: string | null): DotStyle {
  if (sourceStatus === "degraded") return "degraded";
  switch (bucket) {
    case "measured":
      return "solid";
    case "anchored":
      return "ringed";
    case "estimated":
      return "hollow";
  }
}
