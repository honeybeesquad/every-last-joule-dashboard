import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { RegionData, RegionTier, SourceStatus } from "./types.js";
import { REGIONS } from "./regions.js";
import { applyUncertainty, deriveTier, type ConfidenceTier } from "./uncertainty.js";
import { stampSourceProvenance, sourceProvenanceForRegion } from "./source-provenance.js";
import { withYearlyOutput } from "./yearly-output.js";
import { abortInflightFetches } from "./fetch.js";
import { loaderDeadlineMs } from "./loader-deadline.js";

export const DEFAULT_STALENESS_THRESHOLD_HOURS = 24;

// The deadline's default and its LOADER_DEADLINE_MS parser live in
// ./loader-deadline.ts, which the build's loader prefetch shares.
export { DEFAULT_LOADER_DEADLINE_MS } from "./loader-deadline.js";

export class LoaderDeadlineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoaderDeadlineError";
  }
}

/**
 * What withFallback tells the loader it runs: the wall-clock budget it holds
 * it to. A loader that can return part of its work (ENTSO-E, zone by zone)
 * stops itself at `softStopMs(deadlineMs)` after `startedAt` and returns what
 * it has; past `deadlineMs` withFallback discards the work and serves the
 * snapshot whole. Loaders that do not take the argument are unaffected.
 */
export interface LoaderBudget {
  /** The deadline in ms; 0 when there is none. */
  deadlineMs: number;
  /** Date.now() when withFallback started the loader. */
  startedAt: number;
}

function deadlineFromEnv(): number {
  return loaderDeadlineMs(process.env.LOADER_DEADLINE_MS);
}

async function raceDeadline<T>(work: Promise<T>, deadlineMs: number, cacheName: string): Promise<T> {
  if (!(deadlineMs > 0)) return work;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const aborted = abortInflightFetches(`${cacheName} exceeded ${deadlineMs / 1000}s loader deadline`);
      reject(new LoaderDeadlineError(
        `live fetch exceeded ${deadlineMs / 1000}s deadline (${aborted} in-flight request(s) aborted)`,
      ));
    }, deadlineMs);
  });
  try {
    // Promise.race subscribes to `work`, so a late rejection after the deadline
    // is observed (not an unhandled rejection) and simply ignored.
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Per-region tier lookup, built from the canonical REGIONS table. Used by
 * `enrichWithTier` so multi-region loaders that pass a single loader-level
 * `regionTier` (e.g. entsoe → "live") still emit per-sub-region tier
 * metadata when the canonical table classifies a sub-region differently
 * (e.g. portugal-wind → "anchored", italy-sardinia-wind →
 * "live-domestic-anchored"). See `docs/proposals/b4-option-b-decision.md`.
 */
const REGION_TIER_BY_ID: Record<string, RegionTier> = Object.fromEntries(
  REGIONS.map((r) => [r.id, r.tier]),
);

/**
 * Resilience wrapper. Runs fetchFn, writes its output to a snapshot, and
 * falls back to the snapshot if fetchFn throws.
 *
 * `cacheName` must be filesystem-safe (kebab-case, no slashes).
 * `tagSourceStatus` can set sourceStatus on the result before caching.
 * For multi-region outputs, tagSourceStatus should tag every sub-region.
 *
 * When `regionTier` is provided, the result is additionally enriched with
 * `confidenceTier`, `uncertaintyLowGW`, and `uncertaintyHighGW` via
 * `applyUncertainty` before being cached. This guarantees that the snapshot
 * JSON carries tier metadata even when the loader didn't explicitly call
 * `applyUncertainty` itself (e.g. live-feed loaders that return a bare
 * RegionData). Enrichment is idempotent — sub-regions that already carry
 * `confidenceTier` are left untouched, preserving any loader-specific
 * profileKind classification (e.g. the typical-profile builders set their
 * own T3 tier). The one exception is a record that claims more than the
 * REGIONS table does: it gets the table's tier.
 */
export interface WithFallbackOptions<T> {
  /** Tag sourceStatus on the fresh result. Returns the (possibly-mutated) result. */
  tagLive?: (result: T) => T;
  /** Tag sourceStatus on a cached result. Returns the (possibly-mutated) result. */
  tagCached?: (cached: T) => T;
  /**
   * Loader-level default `Region.tier` value for this loader. When set, the
   * output is enriched with confidenceTier/uncertaintyLow/HighGW at the
   * cache boundary. Idempotent — already-tiered sub-regions are left
   * untouched, unless their tier is above the region's own.
   *
   * Multi-region loaders pass the most-common tier here (typically "live"
   * for ENTSO-E etc.); per-sub-region overrides are pulled from the
   * canonical REGIONS table by id, so the entsoe loader still emits the
   * correct tiers for Italy's zones (T1b), Portugal (T2) and the countries
   * whose waste is unpublished (T3).
   */
  regionTier?: RegionTier;
  /**
   * Maximum age of a last-good snapshot before a cache fallback is labelled
   * degraded instead of cached. Defaults to 24h.
   */
  stalenessThresholdHours?: number;
  /** Test seam for deterministic cache-age classification. */
  now?: () => Date;
  /**
   * Wall-clock budget for fetchFn in ms; past it the last-good snapshot is
   * served. Default LOADER_DEADLINE_MS or DEFAULT_LOADER_DEADLINE_MS; 0 disables.
   */
  deadlineMs?: number;
}

/**
 * Type-guard: detect RegionData by presence of both `regionId` and `profile`.
 * Used to decide whether a fetchFn output is a single RegionData or a
 * `Record<string, RegionData>`. Both shapes occur in this codebase.
 */
function isRegionData(value: unknown): value is RegionData {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { regionId?: unknown }).regionId === "string" &&
    Array.isArray((value as { profile?: unknown }).profile)
  );
}

/** The tiers, from the most to the least certain. */
const BY_CERTAINTY: readonly ConfidenceTier[] = [
  "T1-live-TSO",
  "T1a-live-tso",
  "T1b-live-domestic-anchored",
  "T1c-live-neighbour-anchored",
  "T2-annual-calibrated",
  "T3-modelled",
  "T4-structural-gap",
];

/**
 * A record may claim less than the REGIONS table, as a modelled stand-in for a
 * live feed does, but never more. The last-good copy of a build from before a
 * region's tier was lowered still carries the higher one.
 */
function claimsMoreThan(tier: ConfidenceTier, regionTier: RegionTier): boolean {
  return BY_CERTAINTY.indexOf(tier) < BY_CERTAINTY.indexOf(deriveTier({ regionTier }));
}

/** The record with a tier the REGIONS table allows. A copy that claimed more gets the table's source label too. */
function withRegionTier(record: RegionData, regionTier: RegionTier): RegionData {
  if (!record.confidenceTier) return applyUncertainty(record, { regionTier });
  if (!claimsMoreThan(record.confidenceTier, regionTier)) return record;
  const sourceProvenance = sourceProvenanceForRegion(record.regionId) ?? record.sourceProvenance;
  return applyUncertainty({ ...record, sourceProvenance }, { regionTier });
}

/**
 * Apply uncertainty fields to every RegionData reachable from `value`,
 * preserving any that already carry a `confidenceTier` the REGIONS table
 * allows (idempotent).
 *
 * The loader passes one default `regionTier`; for each sub-region we
 * prefer the canonical REGIONS-table entry by id when available so
 * loaders don't have to thread per-region tier metadata explicitly.
 */
function enrichWithTier<T>(value: T, defaultTier: RegionTier): T {
  if (value == null || typeof value !== "object") return value;

  if (isRegionData(value)) {
    return withRegionTier(value, REGION_TIER_BY_ID[value.regionId] ?? defaultTier) as unknown as T;
  }

  // Record<string, RegionData> case: walk each sub-region.
  const record = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  let touched = false;
  for (const [k, v] of Object.entries(record)) {
    // Prefer regionId on the payload; fall back to the record key (=id)
    // when the sub-region object is missing one (defensive).
    out[k] = isRegionData(v) ? withRegionTier(v, REGION_TIER_BY_ID[v.regionId ?? k] ?? defaultTier) : v;
    if (out[k] !== v) touched = true;
  }
  return (touched ? (out as unknown as T) : value);
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTimestampCarrier(value: unknown): value is Record<string, unknown> {
  return isObjectRecord(value) && (
    "sourceStatus" in value ||
    "lastSuccessAt" in value ||
    "lastUpdated" in value
  );
}

function normalizeIso(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}

function cacheTimestamp(value: Record<string, unknown>, fallbackIso: string): string {
  return normalizeIso(value.lastSuccessAt) ?? normalizeIso(value.lastUpdated) ?? fallbackIso;
}

function cachedStatus(lastSuccessAt: string, now: Date, thresholdHours: number): SourceStatus {
  const last = new Date(lastSuccessAt).getTime();
  const ageMs = now.getTime() - last;
  if (Number.isFinite(ageMs) && ageMs > thresholdHours * 60 * 60 * 1000) return "degraded";
  return "cached";
}

function mapSnapshotLike<T>(
  value: T,
  mapper: (record: Record<string, unknown>) => Record<string, unknown>,
): T {
  if (!isObjectRecord(value)) return value;

  if (isRegionData(value) || isTimestampCarrier(value)) {
    return mapper(value as Record<string, unknown>) as T;
  }

  const out: Record<string, unknown> = {};
  let touched = false;
  for (const [k, v] of Object.entries(value)) {
    if (isRegionData(v) || isTimestampCarrier(v)) {
      out[k] = mapper(v as Record<string, unknown>);
      touched = true;
    } else {
      out[k] = v;
    }
  }
  return (touched ? out : value) as T;
}

function stampLive<T>(value: T, nowIso: string): T {
  return mapSnapshotLike(value, (record) => {
    // Preserve "cached"/"degraded" status that a multi-region run() set
    // internally for zones that fell back to their own cached data. Overwriting
    // those with "live" would misrepresent stale sub-regions as live.
    if (record.sourceStatus === "cached" || record.sourceStatus === "degraded") {
      return record;
    }
    // A modelled (T3) region has no verified live upstream feed — its payload is
    // a typical-shape profile scaled to an anchor, not a fresh fetch. Stamping
    // it "live" would violate the repo's honesty contract (CLAUDE.md rule 3 /
    // AGENTS.md data-contract boundaries) and light the "live" dot on the
    // globe for data that was never fetched live. Keep it as "cached" (modelled
    // proxy computed this build) so the freshness badge and legend are truthful.
    // This also catches the ~75 loaders that swallow a live-fetch error and
    // return a modelled fallback: withFallback would otherwise stamp that
    // fallback "live".
    //
    // A region is T3-modelled if EITHER (a) it already carries confidenceTier
    // "T3-modelled" (set by applyUncertainty / withFallback(regionTier)), OR
    // (b) its canonical table tier is "estimated" and the loader didn't stamp a
    // confidenceTier at all (≈39 loaders pass no regionTier). Without the
    // fallback we'd let a genuinely estimated region slip through as "live".
    const isT3 =
      record.confidenceTier === "T3-modelled" ||
      (typeof record.regionId === "string" &&
        REGION_TIER_BY_ID[record.regionId] === "estimated" &&
        !record.confidenceTier);

    // The T3 test above misses one shape: a modelled region that lands on a
    // *higher* confidence tier. `buildTypicalHydroRegion` passes regionTier
    // "anchored", so its output is T2-annual-calibrated even though the
    // payload is a typical shape scaled to an annual anchor — nothing was
    // fetched. Two Chinese hydro rows once reached the globe stamped "live"
    // that way.
    //
    // Canonical `sourceProvenance` is the durable signal here: a region the
    // REGIONS table declares "modelled-fallback" has no upstream feed to be
    // fresh from, at any tier. Read it from the table rather than the record,
    // because stampSourceProvenance has not run yet at this point — only
    // loaders that set the field by hand would carry it. The source-provenance
    // coherence gate already classes a live tier paired with modelled-fallback
    // as an *impossible* pairing; this stops withFallback minting one.
    const isModelled =
      typeof record.regionId === "string" &&
      (record.sourceProvenance === "modelled-fallback" ||
        sourceProvenanceForRegion(record.regionId) === "modelled-fallback");

    if (isT3 || isModelled) {
      return { ...record, sourceStatus: "cached", lastSuccessAt: nowIso };
    }
    return {
      ...record,
      sourceStatus: "live",
      lastSuccessAt: nowIso,
    };
  });
}

function stampCached<T>(value: T, now: Date, thresholdHours: number): T {
  const fallbackIso = now.toISOString();
  return mapSnapshotLike(value, (record) => {
    const lastSuccessAt = cacheTimestamp(record, fallbackIso);
    return {
      ...record,
      sourceStatus: cachedStatus(lastSuccessAt, now, thresholdHours),
      lastSuccessAt,
    };
  });
}

const stampYearlyOutput = <T>(value: T): T =>
  mapSnapshotLike(value, (record) => (isRegionData(record) ? { ...withYearlyOutput(record) } : record));

export async function withFallback<T>(
  cacheName: string,
  fetchFn: (budget: LoaderBudget) => Promise<T>,
  opts: WithFallbackOptions<T> = {},
): Promise<T> {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(cacheName)) {
    throw new Error(`invalid cacheName "${cacheName}" - must be kebab-case`);
  }

  const cacheDir = join(process.cwd(), "data", "snapshots", "last-good");
  const cachePath = join(cacheDir, `${cacheName}.json`);
  const now = opts.now?.() ?? new Date();
  const stalenessThresholdHours = opts.stalenessThresholdHours ?? DEFAULT_STALENESS_THRESHOLD_HOURS;
  const deadlineMs = opts.deadlineMs ?? deadlineFromEnv();
  const startedAt = Date.now();

  try {
    const fresh = await raceDeadline(fetchFn({ deadlineMs, startedAt }), deadlineMs, cacheName);
    let tagged = opts.tagLive ? opts.tagLive(fresh) : fresh;
    if (opts.regionTier) tagged = enrichWithTier(tagged, opts.regionTier);
    tagged = stampLive(tagged, now.toISOString());
    tagged = stampSourceProvenance(tagged);
    tagged = stampYearlyOutput(tagged);

    // Whole or not at all: the build's prefetch can stop a loader mid-write,
    // and a truncated snapshot would break the next run's fallback.
    const tmpPath = `${cachePath}.${process.pid}.tmp`;
    try {
      mkdirSync(cacheDir, { recursive: true });
      writeFileSync(tmpPath, JSON.stringify(tagged));
      renameSync(tmpPath, cachePath);
    } catch (writeErr) {
      try {
        rmSync(tmpPath, { force: true });
      } catch {
        // Left behind; the next successful write replaces the snapshot anyway.
      }
      console.error(
        `[${cacheName}] snapshot write failed (non-fatal): ${(writeErr as Error).message}`,
      );
    }

    return tagged;
  } catch (err) {
    const msg = (err as Error).message;
    console.error(`[${cacheName}] live fetch failed after ${((Date.now() - startedAt) / 1000).toFixed(1)}s: ${msg}`);

    if (!existsSync(cachePath)) {
      console.error(`[${cacheName}] no cached snapshot at ${cachePath}; re-throwing`);
      throw err;
    }

    console.warn(`[${cacheName}] falling back to cached snapshot at ${cachePath}`);
    const cached = JSON.parse(readFileSync(cachePath, "utf8")) as T;
    let tagged = opts.tagCached ? opts.tagCached(cached) : cached;
    if (opts.regionTier) tagged = enrichWithTier(tagged, opts.regionTier);
    tagged = stampCached(tagged, now, stalenessThresholdHours);
    tagged = stampSourceProvenance(tagged);
    return stampYearlyOutput(tagged);
  }
}
