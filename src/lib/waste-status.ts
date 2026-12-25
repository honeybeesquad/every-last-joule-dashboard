import { relayFreshness } from "./freshness.js";
import { latestCompleteUtcDayProfileGW, peakGW, timeOfDayAverageGW, totalTWh30d, trailingDays } from "./profile.js";
import { qualityBucket, type PageQuality } from "./region-quality.js";
import type { CurtailmentPoint, GenerationBasis, Region, RegionData, WasteStatus } from "./types.js";
import { applyUncertainty, type TierInputs } from "./uncertainty.js";

export const WASTE_STATUS_VALUES = ["measured", "measured-zero", "unpublished"] as const;

export function isWasteStatus(value: unknown): value is WasteStatus {
  return value === "measured" || value === "measured-zero" || value === "unpublished";
}

/** Legacy snapshots omit the field; treat them as waste-displayable. */
export function wasteStatusOf(data?: RegionData | null): WasteStatus | undefined {
  return data?.wasteStatus;
}

/**
 * Waste pillars render for measured waste (including measured zeros) and for
 * legacy snapshots. Unpublished waste is generation-only: never a pillar.
 */
export function showsWastePillar(data?: RegionData | null): boolean {
  if (!data) return false;
  return data.wasteStatus !== "unpublished";
}

/** TSO-collected claim: generation is a first-class 24-hour profile. */
export function isTsoCollected(data?: RegionData | null): boolean {
  return Array.isArray(data?.generationProfile) && data.generationProfile.length === 24;
}

/**
 * How many regions actually publish waste — the number the dashboard's lead
 * copy is entitled to claim curtailment "across".
 *
 * NOT `REGIONS.length`. Since the TSO-grid completeness work, the roster also
 * carries grids we track for generation while their operator publishes no
 * waste at all (`wasteStatus: "unpublished"`). Counting those in a sentence
 * about wasted energy would assert curtailment this project has explicitly
 * declined to invent — the same failure as calling a modelled figure measured.
 *
 * Legacy snapshots omit `wasteStatus` and count, matching `showsWastePillar`:
 * a region absent from the payload entirely does not.
 */
export function countPublishedWasteRegions(
  regionData: Record<string, RegionData | null | undefined>,
  regionIds: readonly { id: string }[],
): number {
  return regionIds.reduce((n, r) => n + (showsWastePillar(regionData[r.id]) ? 1 : 0), 0);
}

/**
 * How many regions have each data quality. The three with a figure add up to
 * countPublishedWasteRegions(), so one page never gives two totals. A region
 * whose data file did not load is left out: it is not one without a figure.
 */
export function countByQuality(
  regionData: Record<string, RegionData | null | undefined>,
  regions: readonly Region[],
): Record<PageQuality, number> {
  const counts = { measured: 0, anchored: 0, estimated: 0, none: 0 };
  for (const region of regions) {
    const data = regionData[region.id];
    if (data) counts[showsWastePillar(data) ? qualityBucket(region) : "none"] += 1;
  }
  return counts;
}

/**
 * For a feed in which a day without a cut looks the same as a day nobody filled
 * in. Finds the latest spell of such days that is longer than `longest(day)`,
 * the most that can be real at that time of year, and returns its last day, or
 * null if there is none. A spell up to the newest day means that the feed has
 * probably stopped. If cuts came after it, it was either a new record or some
 * days are missing. A spell that runs into a stricter season is counted from the
 * start of that season.
 */
export function endOfOverlongQuiet(
  days: readonly string[],
  hasCut: (day: string) => boolean,
  longest: (day: string) => number,
): string | null {
  let quiet = 0;
  let limit = 0;
  let overlong = false;
  let end: string | null = null;
  for (const day of days) {
    const stricter = longest(day) < limit;
    limit = longest(day);
    quiet = hasCut(day) ? 0 : stricter ? 1 : quiet + 1;
    overlong = quiet > 0 && (overlong || quiet > limit);
    if (overlong) end = day;
  }
  return end;
}

/**
 * A region's record from a series with one point for every interval of its
 * window. A series that ends more than `staleAfterDays` before `now` is
 * `degraded` however well the fetch went; set it above the operator's usual
 * delay.
 */
export function regionFromSeries(
  regionId: string,
  points: CurtailmentPoint[],
  sourceNote: string,
  { now, staleAfterDays }: { now: Date; staleAfterDays: number },
): RegionData {
  const last = points.at(-1)?.utcTimestamp;
  if (!last) throw new Error(`${regionId}: no intervals in the window`);
  return {
    regionId,
    profile: timeOfDayAverageGW(points),
    latestProfile: latestCompleteUtcDayProfileGW(points),
    totalTWh: totalTWh30d(points),
    peakGW: peakGW(points),
    lastUpdated: last,
    lastSuccessAt: last,
    sourceNote,
    sourceStatus: relayFreshness(last, now, staleAfterDays),
  };
}

/**
 * Waste the operator publishes as its own quantity. The intervals without a cut
 * are in `points` at zero (`zeroFilledPoints`), so a window with no cut at all
 * is a finding: `measured-zero`. A series that `mayHaveGaps` is `degraded`, as a
 * late one is. `generation` is the operator's own output for the same window. It
 * lets the site show the share that was lost.
 */
export function measuredWasteRegion(
  regionId: string,
  points: CurtailmentPoint[],
  sourceNote: string,
  { now, staleAfterDays, mayHaveGaps = false, generation }: {
    now: Date;
    staleAfterDays: number;
    mayHaveGaps?: boolean;
    generation?: CurtailmentPoint[];
  },
): RegionData {
  const region = regionFromSeries(regionId, points, sourceNote, { now, staleAfterDays });
  return {
    ...region,
    ...(mayHaveGaps && {
      sourceNote: `${sourceNote} It has more days in a row without a cut than ever before, so some may be missing.`,
      sourceStatus: "degraded" as const,
    }),
    wasteStatus: region.totalTWh > 0 ? "measured" : "measured-zero",
    ...(generation && {
      generationProfile: timeOfDayAverageGW(generation),
      generationTotalTWh: totalTWh30d(generation),
      generationBasis: "measured-independent" as const,
    }),
  };
}

export function unpublishedEmptyRegion(
  regionId: string,
  sourceNote: string,
  lastUpdated = new Date().toISOString(),
): RegionData {
  return {
    regionId,
    profile: Array(24).fill(0),
    latestProfile: null,
    totalTWh: 0,
    peakGW: 0,
    lastUpdated,
    lastSuccessAt: lastUpdated,
    sourceNote,
    wasteStatus: "unpublished",
    generationProfile: Array(24).fill(0),
    generationTotalTWh: 0,
  };
}

export type UnpublishedProfileKind = NonNullable<TierInputs["profileKind"]>;

/**
 * Generation collected, waste unpublished. `profile` / `totalTWh` stay zero.
 * Short windows (<25 days) annualise the 30-day generation total from the
 * diurnal mean so a 48-hour TSO page is not filed as two days of energy.
 */
export function unpublishedGenerationRegion(
  regionId: string,
  kind: UnpublishedProfileKind,
  allPoints: CurtailmentPoint[],
  note: string,
  opts: { minPoints?: number } = {},
): RegionData {
  // An append-only relay file (PREPA's hourly snapshots) grows past 30 days;
  // keep the trailing 30 so generationTotalTWh stays a 30-day figure.
  const points = trailingDays(allPoints, 30);
  const minPoints = opts.minPoints ?? 24;
  if (points.length < minPoints) {
    throw new Error(`${regionId}: fewer than ${minPoints} generation points`);
  }
  const first = points[0]?.utcTimestamp;
  const last = points.at(-1)?.utcTimestamp ?? new Date().toISOString();
  const generationProfile = timeOfDayAverageGW(points);
  const fromPoints = totalTWh30d(points);
  const fromProfile = (generationProfile.reduce((sum, gw) => sum + gw, 0) * 30) / 1000;
  const spanDays = first ? (Date.parse(last) - Date.parse(first)) / 86_400_000 : 0;
  const generationTotalTWh = spanDays >= 25 ? fromPoints : fromProfile;
  const base: RegionData = {
    regionId,
    profile: Array(24).fill(0),
    latestProfile: null,
    totalTWh: 0,
    peakGW: 0,
    lastUpdated: last,
    lastSuccessAt: last,
    sourceNote: note,
    sourceStatus: "cached",
    sourceProvenance: "official-lead",
    wasteStatus: "unpublished",
    generationProfile,
    generationTotalTWh,
  };
  return applyUncertainty(base, { regionTier: "estimated", profileKind: kind });
}

/**
 * A record of collected generation, with an estimate of the waste: `profile` is a
 * day's loss in GW by UTC hour. `basis` says why the two make no share.
 */
export function withEstimatedWaste(
  { wasteStatus: _unpublished, ...region }: RegionData,
  profile: number[],
  basis: Exclude<GenerationBasis, "measured-independent">,
): RegionData {
  const waste = {
    profile,
    totalTWh: (profile.reduce((sum, gw) => sum + gw, 0) * 30) / 1000,
    peakGW: Math.max(...profile),
    generationBasis: basis,
  };
  return applyUncertainty({ ...region, ...waste }, { regionTier: "estimated" });
}
