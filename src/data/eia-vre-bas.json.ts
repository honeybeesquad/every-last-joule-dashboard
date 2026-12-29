import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "url";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { buildEiaIsoRegionPerFuel, type EiaIsoConfig } from "../lib/eia-iso.js";
import { UNKNOWN_TIME } from "../lib/freshness.js";
import { withFallback } from "../lib/resilient.js";
import { rowSource } from "../lib/source-provenance.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import type { RegionData } from "../lib/types.js";
import { isTsoCollected, unpublishedEmptyRegion } from "../lib/waste-status.js";

/** GWh lost and made in 2025 in a region of the western market. */
type YearOfRegion = Record<Fuel, { lost: number; made: number }>;

const westernRegion = (name: string, { wind, solar }: YearOfRegion) => ({
  windRate: wind.lost / wind.made,
  solarRate: solar.lost / solar.made,
  rateSource: `lost in 2025 (market monitor of the California ISO) over output (EIA-930), for the grids of the ${name} together`,
  smallFleet: true,
} as const);

/**
 * What the Western Energy Imbalance Market turned down in 2025, by region, from
 * figures 1.32 to 1.42 of the market monitor's annual report (pp. 63 to 69):
 * https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf
 * The figures are bars without numbers, so the GWh are measured from the file.
 * docs/data-source-log.md, "The western market outside California", has the steps.
 *
 * It is one share for a region, and no grid's own count. The monitor's region
 * California has the grids of Los Angeles and Sacramento in one sum with the
 * ISO, so these two stay without a figure.
 */
export const WESTERN_MARKET = {
  southwest: westernRegion("Desert Southwest", { wind: { lost: 272, made: 11_084 }, solar: { lost: 383, made: 25_458 } }),
  intermountain: westernRegion("Intermountain West", { wind: { lost: 202, made: 20_917 }, solar: { lost: 53, made: 9_239 } }),
  northwest: westernRegion("Pacific Northwest", { wind: { lost: 23, made: 14_939 }, solar: { lost: 0.3, made: 1_533 } }),
};

/**
 * Remaining EIA-930 balancing authorities (BAs) with VRE generation and no
 * published BA curtailment rate. Generation is collected. Waste is unpublished,
 * except in the Western Energy Imbalance Market outside California: its monitor
 * counts the loss of three regions, and each of their grids gets its region's
 * share (`WESTERN_MARKET`).
 * Replaces the typical-shape `florida` and `tva` stubs. SWPW (SPP RTO West)
 * left this list on 2026-11-22: SPP's VER Curtailments report measures its
 * curtailment, so it has its own loader, swpw.json.ts.
 *
 * Ten of them, from PJM to Southern Company, joined it in December 2026. Until
 * then their output was multiplied by rates of 0.2% to 6% that had no source.
 * The ten after those joined it in the same month. They had no row before.
 *
 * Not listed, because the EIA's feed has no wind or solar of theirs that can be
 * used: SPA (Southwestern Power Administration, only hydro, checked 30 Sep
 * 2026), PGE (Portland General Electric, only zeros for 716 MW of wind) and GWA
 * (NaturEner in Montana, 85 GWh in August 2026, when its three wind farms
 * reported 37). The last two have markers with the yearly output of their plants
 * (src/lib/tso-grid-markers.ts).
 *
 * A record whose BA fetch fails is published as its last-good copy or, when
 * none is usable, without a generation series (`failedRecord`). Either way it
 * is `degraded`. When withFallback serves the whole snapshot instead of a run,
 * `loadEiaVreBas` gives every record the same treatment.
 *
 * A month without any output counts as a failure too: it is a gap in the EIA's
 * feed, not a fleet that stood still. The exception is a fuel that the EIA never
 * shows for the BA, its `lacks` (checked on 30 September and 25 December 2026).
 */
export const EIA_VRE_BA_CONFIGS: readonly EiaVreBa[] = [
  { regionId: "tva", respondent: "TVA", displayName: "Tennessee Valley Authority", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "fpl", respondent: "FPL", displayName: "Florida Power & Light", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "fpc", respondent: "FPC", displayName: "Duke Energy Florida", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "tec", respondent: "TEC", displayName: "Tampa Electric", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "nevp", respondent: "NEVP", displayName: "NV Energy", ...WESTERN_MARKET.southwest },
  { regionId: "walc", respondent: "WALC", displayName: "WAPA Desert Southwest", ...WESTERN_MARKET.southwest },
  { regionId: "duk", respondent: "DUK", displayName: "Duke Energy Carolinas", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "cple", respondent: "CPLE", displayName: "Duke Energy Progress East", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "cplw", respondent: "CPLW", displayName: "Duke Energy Progress West", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "lgee", respondent: "LGEE", displayName: "LG&E / KU", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "iid", respondent: "IID", displayName: "Imperial Irrigation District", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "banc", respondent: "BANC", displayName: "Balancing Authority of Northern California", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "ldwp", respondent: "LDWP", displayName: "Los Angeles DWP", windRate: 0, solarRate: 0, wasteMode: "unpublished" },
  { regionId: "pnm", respondent: "PNM", displayName: "Public Service New Mexico", ...WESTERN_MARKET.southwest },
  { regionId: "epe", respondent: "EPE", displayName: "El Paso Electric", ...WESTERN_MARKET.southwest, lacks: "wind" },
  { regionId: "aeci", respondent: "AECI", displayName: "Associated Electric Cooperative", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "solar" },
  { regionId: "sceg", respondent: "SCEG", displayName: "Dominion Energy South Carolina", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  { regionId: "pjm", respondent: "PJM", displayName: "PJM", windRate: 0, solarRate: 0, wasteMode: "unpublished" },
  { regionId: "bpa", respondent: "BPAT", displayName: "BPA", ...WESTERN_MARKET.northwest },
  { regionId: "pace", respondent: "PACE", displayName: "PacifiCorp East", ...WESTERN_MARKET.intermountain },
  { regionId: "pacw", respondent: "PACW", displayName: "PacifiCorp West", ...WESTERN_MARKET.northwest },
  { regionId: "psco", respondent: "PSCO", displayName: "Public Service Colorado", windRate: 0, solarRate: 0, wasteMode: "unpublished" },
  { regionId: "azps", respondent: "AZPS", displayName: "Arizona Public Service", ...WESTERN_MARKET.southwest },
  { regionId: "srp", respondent: "SRP", displayName: "Salt River Project", ...WESTERN_MARKET.southwest },
  { regionId: "ipco", respondent: "IPCO", displayName: "Idaho Power", ...WESTERN_MARKET.intermountain },
  { regionId: "tepc", respondent: "TEPC", displayName: "Tucson Electric Power", ...WESTERN_MARKET.southwest },
  { regionId: "soco", respondent: "SOCO", displayName: "Southern Company", windRate: 0, solarRate: 0, wasteMode: "unpublished", lacks: "wind" },
  // In 2025 the EIA's wind for Avangrid was 5.3 TWh. Its wind farms made 3.6 and its solar farms 1.2 (Form EIA-923).
  { regionId: "avrn", respondent: "AVRN", displayName: "Avangrid Renewables", ...WESTERN_MARKET.northwest, windHoldsSolar: true },
  { regionId: "nwmt", respondent: "NWMT", displayName: "NorthWestern Energy", ...WESTERN_MARKET.intermountain },
  // Not in the Northwest, where the EIA lists it: its output is that of the wind
  // farms Broadview and Grady in New Mexico and of Sun Streams in Arizona.
  { regionId: "gridforce", respondent: "GRID", displayName: "Gridforce Energy Management", windRate: 0, solarRate: 0, wasteMode: "unpublished" },
  { regionId: "psei", respondent: "PSEI", displayName: "Puget Sound Energy", ...WESTERN_MARKET.northwest },
  { regionId: "ava", respondent: "AVA", displayName: "Avista", ...WESTERN_MARKET.intermountain },
  { regionId: "bhba", respondent: "BHBA", displayName: "Black Hills Energy", windRate: 0, solarRate: 0, wasteMode: "unpublished" },
  { regionId: "sc", respondent: "SC", displayName: "Santee Cooper", windRate: 0, solarRate: 0, wasteMode: "unpublished", only: "solar" },
  { regionId: "fmpp", respondent: "FMPP", displayName: "Florida Municipal Power Pool", windRate: 0, solarRate: 0, wasteMode: "unpublished", only: "solar" },
  { regionId: "tal", respondent: "TAL", displayName: "City of Tallahassee", windRate: 0, solarRate: 0, wasteMode: "unpublished", only: "solar" },
  { regionId: "jea", respondent: "JEA", displayName: "JEA", windRate: 0, solarRate: 0, wasteMode: "unpublished", only: "solar" },
];

type Pair = { wind: RegionData; solar: RegionData };
type Fuel = "wind" | "solar";

interface EiaVreBa extends EiaIsoConfig {
  /**
   * A fuel that the EIA never shows for the BA. It has no plant of 1 MW or more,
   * or one that the feed leaves out: then the row shows that plant's yearly
   * output (yearly-output.ts).
   */
  lacks?: Fuel;
  /** The one fuel with a row, for a BA without plants of the other. */
  only?: Fuel;
}

/** The rows of a BA: the id of each, and the fuel under which the EIA has its output. */
export function rowsOf({ regionId, only, windHoldsSolar }: EiaVreBa): [id: string, fuel: Fuel][] {
  if (windHoldsSolar) return [[regionId, "wind"]];
  const fuels: Fuel[] = only ? [only] : ["wind", "solar"];
  return fuels.map((fuel) => [`${regionId}-${fuel}`, fuel]);
}

const CACHE_NAME = "eia-vre-bas";

/**
 * How old a last-good copy may be and still stand in for a failed fetch. The
 * series it holds is a trailing 30-day window, so a copy older than that
 * describes a window that has rolled off entirely, which would show a retired
 * BA's output for as long as the snapshot lasts.
 */
export const LAST_GOOD_MAX_AGE_DAYS = 30;

const DAY_MS = 24 * 3_600_000;

/** Where a served copy's note records that its fetch failed; the original note precedes it. */
const FAILED_MARK = " [fetch failed this build";

/** A row with a loss is T1b: live output, and a loss published for a larger area. One without is T3. */
const stamped = (record: RegionData, fuel: Fuel): RegionData =>
  applyUncertainty(record, {
    regionTier: record.wasteStatus === "unpublished" ? "estimated" : "live-domestic-anchored",
    profileKind: fuel,
  });

/**
 * Why a fetch failed, fit to publish. fetchJSON's HTTP errors quote the request
 * URL, whose query string carries EIA_API_KEY, and the reason goes into a
 * served `sourceNote` and the build log.
 */
export function describeFetchFailure(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/(api_key=)[^&\s)]*/gi, "$1REDACTED").slice(0, 200);
}

/**
 * A last-good record that can stand in for a failed fetch: a real generation
 * series (finite, 24 points) fetched within `LAST_GOOD_MAX_AGE_DAYS` and not
 * after `now`. The records this loader publishes without a series never
 * qualify, nor does one without a loss for a row that has one now.
 */
function usableLastGood(prev: RegionData | undefined, now: Date, wasteMode: EiaVreBa["wasteMode"]): RegionData | null {
  if (!prev || typeof prev !== "object") return null;
  if (prev.sourceNote !== undefined && typeof prev.sourceNote !== "string") return null;
  if (!isTsoCollected(prev) || !prev.generationProfile!.every(Number.isFinite)) return null;
  if (!Number.isFinite(prev.generationTotalTWh)) return null;
  if ((prev.wasteStatus === "unpublished") !== (wasteMode === "unpublished")) return null;
  // Snapshots from before this loader marked its failures hold a zero series
  // under this note; a zero from a failed fetch is not a measurement.
  if (/generation fetch failed \(/.test(prev.sourceNote ?? "")) return null;
  // An unparseable stamp gives NaN, which fails both comparisons.
  const ageMs = now.getTime() - Date.parse(prev.lastSuccessAt);
  return ageMs >= 0 && ageMs <= LAST_GOOD_MAX_AGE_DAYS * DAY_MS ? prev : null;
}

/**
 * The last-good record, unchanged but for its status and note. `degraded`
 * whatever its age: withFallback's "cached" already means a modelled record
 * built this run, so a copy from an earlier run must not share it. Its times
 * stay those of the fetch that produced it, so a copy served again next build
 * keeps ageing towards `LAST_GOOD_MAX_AGE_DAYS`.
 */
function staleCopy(prev: RegionData, reason: string): RegionData {
  const original = (prev.sourceNote ?? "").split(FAILED_MARK)[0];
  return {
    ...prev,
    sourceStatus: "degraded",
    sourceNote: `${original}${FAILED_MARK} (${reason}); serving the copy fetched ${prev.lastSuccessAt}]`,
  };
}

/**
 * A record with nothing to serve. Its waste is marked unpublished, for a row with
 * a rate too, so its 24 zeros keep meaning "no figure". Generation is different: a
 * zero would claim a measurement of no output, so the series is left out and
 * the record does not count as TSO-collected. Its times are `UNKNOWN_TIME`.
 */
function unavailable(regionId: string, { respondent, wasteMode }: EiaVreBa, reason: string): RegionData {
  const note =
    `The EIA's hourly feed (Form EIA-930, ${respondent}) gave nothing for this build (${reason}), and there is no copy ` +
    `of the last ${LAST_GOOD_MAX_AGE_DAYS} days to show in its place, so no output is shown. ` +
    (wasteMode === "unpublished" ? "The waste is unpublished." : "The loss is a share of the output, so there is none either.");
  const { generationProfile: _series, generationTotalTWh: _total, ...noSeries } =
    unpublishedEmptyRegion(regionId, note, UNKNOWN_TIME);
  return { ...noSeries, sourceStatus: "degraded" };
}

/**
 * What to publish for a record whose fetch failed: its last-good copy, or
 * failing that a record with no generation. Never a fresh zero: the failure
 * used to become zero-generation records stamped `cached` with the build time,
 * which nothing could tell from a BA that worked.
 */
function failedRecord(
  regionId: string,
  config: EiaVreBa,
  reason: string,
  lastGood: Record<string, RegionData>,
  now: Date,
): RegionData {
  const prev = usableLastGood(lastGood[regionId], now, config.wasteMode);
  return prev ? staleCopy(prev, reason) : unavailable(regionId, config, reason);
}

/** The record of a fuel that the EIA never shows for the BA, whether the fetch works or not. */
const withoutFeed = (id: string, fuel: Fuel, now: Date): RegionData =>
  stamped(unpublishedEmptyRegion(id, rowSource(id), now.toISOString()), fuel);

/** The records of a BA whose fetch failed. */
function recordsWithoutFetch(config: EiaVreBa, reason: string, lastGood: Record<string, RegionData>, now: Date): RegionData[] {
  return rowsOf(config).map(([id, fuel]) =>
    fuel === config.lacks
      ? withoutFeed(id, fuel, now)
      : stamped(failedRecord(id, config, reason, lastGood, now), fuel));
}

const asRecord = (value: unknown): Record<string, RegionData> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, RegionData>) : {};

/** Every record of this loader built from `lastGood` alone: withFallback is serving its snapshot. */
function fromLastGood(lastGood: Record<string, RegionData>, reason: string, now: Date): Record<string, RegionData> {
  const source = asRecord(lastGood);
  const records = EIA_VRE_BA_CONFIGS.flatMap((config) => recordsWithoutFetch(config, reason, source, now));
  return Object.fromEntries(records.map((record) => [record.regionId, record]));
}

export interface EiaVreBasDeps {
  /** Test seam: fetch one BA's records. Defaults to the EIA-930 fetch. */
  fetchPair?: (config: EiaIsoConfig) => Promise<Pair>;
  /**
   * Test seam: the last-good snapshot. Defaults to the committed one.
   * `loadEiaVreBas` still reads and writes that file through withFallback, at
   * process.cwd(): a test that calls it must point cwd at a temp directory.
   */
  lastGood?: Record<string, RegionData>;
  now?: () => Date;
  /** Test seam: withFallback's deadline in ms. Defaults to LOADER_DEADLINE_MS. */
  deadlineMs?: number;
}

function readLastGood(): Record<string, RegionData> {
  const cachePath = join(process.cwd(), "data", "snapshots", "last-good", `${CACHE_NAME}.json`);
  try {
    return asRecord(JSON.parse(readFileSync(cachePath, "utf-8")));
  } catch (err) {
    // A missing file is ordinary; one that cannot be read or parsed is not.
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn(`[${CACHE_NAME}] ignoring the last-good snapshot, which cannot be read: ${(err as Error).message}`);
    }
    return {};
  }
}

export async function buildEiaVreBasData(deps: EiaVreBasDeps = {}): Promise<Record<string, RegionData>> {
  const fetchPair = deps.fetchPair ?? ((config: EiaIsoConfig) => buildEiaIsoRegionPerFuel(config).run());
  const lastGood = deps.lastGood ?? readLastGood();
  const now = deps.now ?? (() => new Date());
  const failed = new Set<string>();
  let succeeded = 0;
  let firstReason: string | undefined;

  const records = await mapWithConcurrency(EIA_VRE_BA_CONFIGS, 4, async (config): Promise<RegionData[]> => {
    try {
      const pair = await fetchPair(config);
      succeeded++;
      return rowsOf(config).map(([id, fuel]) => {
        if ((pair[fuel].generationTotalTWh ?? 0) > 0) return stamped({ ...pair[fuel], regionId: id }, fuel);
        if (fuel === config.lacks) return withoutFeed(id, fuel, now());
        const reason = `EIA-930 gave no recent ${fuel} output for ${config.respondent}`;
        console.warn(`[${CACHE_NAME}] ${id}: ${reason}; its record is marked degraded.`);
        return stamped(failedRecord(id, config, reason, lastGood, now()), fuel);
      });
    } catch (err) {
      const reason = describeFetchFailure(err);
      // Once withFallback's deadline has passed, every queued fetch is skipped and nobody reads the result.
      if (!reason.startsWith("fetch skipped:")) {
        failed.add(config.regionId);
        firstReason ??= reason;
        console.warn(
          `[${CACHE_NAME}] ${config.regionId}: EIA-930 ${config.respondent} fetch failed (${reason}); ` +
            `its records are marked degraded (last-good copy where one is usable, else no generation).`,
        );
      }
      return recordsWithoutFetch(config, reason, lastGood, now());
    }
  });

  // Like the ENTSO-E and Norway loaders: a run in which nothing succeeded is a
  // failed run. withFallback then serves the snapshot without writing over it,
  // where returning these records would store a failure as the new last-good.
  if (succeeded === 0) {
    throw new Error(`All ${EIA_VRE_BA_CONFIGS.length} EIA-930 balancing authorities failed (first error: ${firstReason ?? "none"})`);
  }

  if (failed.size > 0) {
    const ids = EIA_VRE_BA_CONFIGS.filter((c) => failed.has(c.regionId)).map((c) => c.regionId);
    console.warn(`[${CACHE_NAME}] ${ids.length} of ${EIA_VRE_BA_CONFIGS.length} balancing authorities failed this build: ${ids.join(", ")}`);
  }
  return Object.fromEntries(records.flat().map((record) => [record.regionId, record]));
}

/** The loader as the build runs it: `buildEiaVreBasData` under withFallback. */
export function loadEiaVreBas(deps: EiaVreBasDeps = {}): Promise<Record<string, RegionData>> {
  const now = deps.now ?? (() => new Date());
  // Why the run gave way to the snapshot, for the notes. A deadline never
  // reaches the wrapper below, so this is what a deadline reads as.
  let cause = "the loader ran past its deadline";
  return withFallback<Record<string, RegionData>>(
    CACHE_NAME,
    async () => {
      try {
        return await buildEiaVreBasData({ ...deps, now });
      } catch (err) {
        cause = describeFetchFailure(err);
        throw err;
      }
    },
    {
      regionTier: "estimated" as const,
      // Serving the snapshot is the whole loader failing: its records get the
      // rules a BA that failed on its own gets.
      tagCached: (cached) => fromLastGood(cached, cause, now()),
      // `cached` means a modelled record built this run, so a record from an
      // earlier run is `degraded` whatever its age.
      stalenessThresholdHours: 0,
      deadlineMs: deps.deadlineMs,
      now,
    },
  );
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  loadEiaVreBas()
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("eia-vre-bas loader failed", err);
      process.exit(1);
    });
}
