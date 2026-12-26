import { fetchJSON } from "./fetch.js";
import { relayFreshness } from "./freshness.js";
import { keepLastGood, readLastGood } from "./last-good.js";
import { MIN_WINDOW_HOURS, timeOfDayAverageGW, totalTWh30d, peakGW, latestCompleteUtcDayProfileGW, trailingDays } from "./profile.js";
import { withFallback } from "./resilient.js";
import { splitRegion } from "./split-region.js";
import type { CurtailmentPoint, RegionData } from "./types.js";
import { pathToFileURL } from "url";

const API_BASE = "https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/";

export interface EIAResponse {
  response: {
    total: string | number;
    data: Array<{
      period: string;
      respondent: string;
      fueltype: string;
      value: string;
    }>;
  };
  warnings?: unknown;
}

/**
 * One request to the EIA API, under the site's own name. Node's fetch calls
 * itself "node" when it is given no User-Agent, and since 18 December 2026 the
 * EIA has answered that with 403 and an "Access Denied" page. It does so after
 * checking the key, so the refusal looked like a bad key and was not one.
 */
export function fetchEia(url: string): Promise<EIAResponse> {
  return fetchJSON<EIAResponse>(url, {
    headers: { "User-Agent": "every-last-joule-build/1.0 (+https://everylastjoule.com)" },
  });
}

/**
 * The UTC start of an EIA-930 hour. The EIA stamps an hour with the time it
 * ends (https://www.eia.gov/electricity/930-content/about.html), and profiles
 * here file a point under the hour it starts.
 */
export function eiaHourStartUtc(period: string): string {
  return new Date(Date.parse(`${period}:00:00Z`) - 3_600_000).toISOString();
}

/**
 * Days asked of the EIA. Its newest hour is a day old or more, so 30 days up to
 * now held 29 days of data, and every 30-day total was 3 to 4% short.
 */
const REQUEST_DAYS = 45;
/** A fuel without a row for this long has stopped. Its last 30 days are not the last 30 days. */
const STALE_AFTER_DAYS = 4;

/** The rows of the 30 days up to the newest hour that the EIA has. */
export function lastThirtyDays(raw: EIAResponse): EIAResponse {
  const rows = raw.response.data.map((row) => ({ row, utcTimestamp: eiaHourStartUtc(row.period) }));
  return { ...raw, response: { ...raw.response, data: trailingDays(rows).map(({ row }) => row) } };
}

/** One value for the whole year, or twelve, January to December. */
export type ByMonth<T> = T | readonly T[];

/** The value that holds in the month a time falls in. */
function inMonthOf<T>(value: ByMonth<T>, utcTimestamp: string): T {
  return Array.isArray(value) ? value[new Date(utcTimestamp).getUTCMonth()] : (value as T);
}

/** Waste as a share of output. */
export type CurtailmentRate = ByMonth<number>;

/** How waste divides between wind and solar. */
export interface FuelSplit {
  wind: number;
  solar: number;
}

export interface EiaIsoConfig {
  regionId: string;
  respondent: string;
  displayName: string;
  windRate: CurtailmentRate;
  solarRate: CurtailmentRate;
  /** Where the rates come from. It ends the source note. */
  rateSource?: string;
  /**
   * Default fuel share used by the stale-cache shape adapter when the
   * EIA-fail fallback path returns a pre-Phase-3b aggregate snapshot
   * (regionId="<iso>", flat profile). The adapter splits the aggregate
   * profile into wind/solar children using this share so consumer lookups
   * like `caiso["caiso-wind"]` succeed instead of returning undefined and
   * crashing aggregateAtHour. Tuned loosely to recent observed VRE mix
   * per RTO; only matters during the EIA-outage window before the next
   * cron-bot regen overwrites the snapshot with real per-fuel data.
   *
   * It also sizes solar waste from wind waste while the EIA's solar output is
   * all zeros. There it should be the ratio the rates' own source gives.
   */
  fallbackSplit?: ByMonth<FuelSplit>;
  /**
   * Generation-only BAs: EIA-930 WND/SUN is collected, the operator does not
   * publish a curtailment rate. `profile` stays zeros with wasteStatus
   * unpublished. Never T1a.
   */
  wasteMode?: "unpublished";
}

/**
 * Stale-cache shape adapter. Pre-Phase-3b ISO snapshots have aggregate
 * shape ({regionId, profile, ...} as a flat RegionData with merged
 * wind+solar curtailment). The Phase-3b loaders return per-fuel shape
 * ({wind, solar}). On the EIA-fail fallback path withFallback hands us
 * the on-disk shape verbatim, so without this adapter `caiso["caiso-wind"]`
 * resolves to undefined and the dashboard crashes in regionGWAtHour
 * (same crash class as malta and baltics — see
 * memory/feedback_loader_wiring_pattern.md).
 *
 * Idempotent: passes through already-per-fuel cache contents unchanged.
 */
export function adaptCachedAggregateToPerFuel(
  cached: unknown,
  regionId: string,
  fallbackSplit: ByMonth<FuelSplit>,
): { wind: RegionData; solar: RegionData } {
  if (
    cached &&
    typeof cached === "object" &&
    "wind" in cached &&
    "solar" in cached
  ) {
    return cached as { wind: RegionData; solar: RegionData };
  }

  const agg = cached as RegionData;
  const split = inMonthOf(fallbackSplit, agg.lastUpdated);
  const note = ` [stale-cache: aggregate split via fallback adapter — replaced on next loader regen]`;
  // Strip aggregate's fuelShare (a country/zone-level mix) when scaling
  // down to a per-fuel slice. dominantFuel must derive from region.kind,
  // not from a shared mix that would collapse all fuels to one colour.
  const { fuelShare: _aggFuelShare, ...aggBase } = agg;
  const scale = (share: number, suffix: "wind" | "solar"): RegionData => ({
    ...aggBase,
    regionId: `${regionId}-${suffix}`,
    profile: agg.profile.map((g) => g * share),
    latestProfile: agg.latestProfile ? agg.latestProfile.map((g) => g * share) : null,
    peakGW: (agg.peakGW ?? 0) * share,
    totalTWh: (agg.totalTWh ?? 0) * share,
    sourceNote: `${agg.sourceNote ?? ""}${note}`,
  });

  return {
    wind: scale(split.wind, "wind"),
    solar: scale(split.solar, "solar"),
  };
}

function mergeSum(a: CurtailmentPoint[], b: CurtailmentPoint[]): CurtailmentPoint[] {
  const map = new Map<string, number>();
  for (const p of a) map.set(p.utcTimestamp, (map.get(p.utcTimestamp) ?? 0) + p.mw);
  for (const p of b) map.set(p.utcTimestamp, (map.get(p.utcTimestamp) ?? 0) + p.mw);
  return Array.from(map.entries())
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([utcTimestamp, mw]) => ({ utcTimestamp, mw }));
}

function toPoints(raw: EIAResponse, rate: CurtailmentRate): CurtailmentPoint[] {
  return raw.response.data.map((r) => {
    const utcTimestamp = eiaHourStartUtc(r.period);
    return { utcTimestamp, mw: Math.max(0, Number(r.value) * inMonthOf(rate, utcTimestamp)) };
  });
}

/** A rate for a source note. Monthly rates give what they came to over the window. */
function formatRate(rate: CurtailmentRate, waste: CurtailmentPoint[], generation: CurtailmentPoint[]): string {
  const sum = (points: CurtailmentPoint[]) => points.reduce((s, p) => s + p.mw, 0);
  const effective = typeof rate === "number" ? rate : sum(waste) / (sum(generation) || 1);
  return `${(effective * 100).toFixed(1)}%`;
}

/** Extract raw generation points (pre-rate) from an EIA response. */
function toGenPoints(raw: EIAResponse): CurtailmentPoint[] {
  return raw.response.data.map((r) => ({
    utcTimestamp: eiaHourStartUtc(r.period),
    mw: Math.max(0, Number(r.value)),
  }));
}

export function parseEiaIsoRegionPerFuel(
  config: EiaIsoConfig,
  windRaw: EIAResponse,
  solarRaw?: EIAResponse,
): { wind: RegionData; solar: RegionData } {
  if (config.wasteMode === "unpublished") {
    const windGenPoints = toGenPoints(windRaw);
    const solarGenPoints = toGenPoints(solarRaw ?? { response: { total: 0, data: [] } });
    const windLast = windGenPoints.at(-1)?.utcTimestamp ?? new Date().toISOString();
    const solarLast = solarGenPoints.at(-1)?.utcTimestamp ?? new Date().toISOString();
    const note = (fuel: string) =>
      `EIA-930 ${config.respondent} ${fuel} generation collected; ${config.displayName} does not publish a curtailment/spill series. wasteStatus unpublished — missing ≠ zero.`;
    const wind: RegionData = {
      regionId: `${config.regionId}-wind`,
      profile: Array(24).fill(0),
      latestProfile: null,
      totalTWh: 0,
      peakGW: 0,
      lastUpdated: windLast,
      lastSuccessAt: windLast,
      sourceNote: note("wind"),
      wasteStatus: "unpublished",
      generationProfile: timeOfDayAverageGW(windGenPoints),
      generationTotalTWh: totalTWh30d(windGenPoints),
    };
    const solar: RegionData = {
      regionId: `${config.regionId}-solar`,
      profile: Array(24).fill(0),
      latestProfile: null,
      totalTWh: 0,
      peakGW: 0,
      lastUpdated: solarLast,
      lastSuccessAt: solarLast,
      sourceNote: note("solar"),
      wasteStatus: "unpublished",
      generationProfile: timeOfDayAverageGW(solarGenPoints),
      generationTotalTWh: totalTWh30d(solarGenPoints),
    };
    return { wind, solar };
  }

  const windPoints = toPoints(windRaw, config.windRate);
  const solarPoints = toPoints(solarRaw ?? { response: { total: 0, data: [] } }, config.solarRate);

  const windLast = windPoints.at(-1)?.utcTimestamp ?? new Date().toISOString();
  const solarLast = solarPoints.at(-1)?.utcTimestamp ?? new Date().toISOString();

  const windTotalMw = windPoints.reduce((s, p) => s + p.mw, 0);
  const solarTotalMw = solarPoints.reduce((s, p) => s + p.mw, 0);
  if (solarPoints.length > 0 && solarTotalMw === 0) {
    throw new Error(
      `EIA ${config.respondent} solar data contains ${solarPoints.length} points but all values are zero`,
    );
  }
  const denom = windTotalMw + solarTotalMw;
  const fuelShare = denom > 0
    ? { wind: windTotalMw / denom, solar: solarTotalMw / denom }
    : { wind: 1, solar: 0 };

  // Raw generation points (pre-rate) for the two-sided output.
  const windGenPoints = toGenPoints(windRaw);
  const solarGenPoints = toGenPoints(solarRaw ?? { response: { total: 0, data: [] } });
  const rateSource = config.rateSource ? `. Rate: ${config.rateSource}` : "";
  const shareNote = (fuel: "wind" | "solar") =>
    windPoints.length > 0 && solarPoints.length > 0 ? ` (observed 30d share: ${fuel} ${(fuelShare[fuel] * 100).toFixed(0)}%)` : "";

  const wind: RegionData = {
    regionId: `${config.regionId}-wind`,
    profile: timeOfDayAverageGW(windPoints),
    latestProfile: latestCompleteUtcDayProfileGW(windPoints),
    totalTWh: totalTWh30d(windPoints),
    peakGW: peakGW(windPoints),
    lastUpdated: windLast,
    lastSuccessAt: windLast,
    sourceNote: `EIA ${config.respondent} wind × ${formatRate(config.windRate, windPoints, windGenPoints)} calibrated curtailment${shareNote("wind")}${rateSource}`,
    generationProfile: timeOfDayAverageGW(windGenPoints),
    generationTotalTWh: totalTWh30d(windGenPoints),
    // Curtailment above IS this generation x config.windRate, so the implied
    // share is only the rate again. Declared derived so `curtailmentShare()`
    // refuses to publish it. See src/lib/generation-share.ts.
    generationBasis: "derived-from-generation",
  };

  const solar: RegionData = {
    regionId: `${config.regionId}-solar`,
    profile: timeOfDayAverageGW(solarPoints),
    latestProfile: latestCompleteUtcDayProfileGW(solarPoints),
    totalTWh: totalTWh30d(solarPoints),
    peakGW: peakGW(solarPoints),
    lastUpdated: solarLast,
    lastSuccessAt: solarLast,
    sourceNote: `EIA ${config.respondent} solar × ${formatRate(config.solarRate, solarPoints, solarGenPoints)} calibrated curtailment${shareNote("solar")}${rateSource}`,
    generationProfile: timeOfDayAverageGW(solarGenPoints),
    generationTotalTWh: totalTWh30d(solarGenPoints),
    generationBasis: "derived-from-generation",
  };

  return { wind, solar };
}

export function parseEiaIsoRegion(
  config: EiaIsoConfig,
  windRaw: EIAResponse,
  solarRaw?: EIAResponse,
): RegionData {
  const windPoints = toPoints(windRaw, config.windRate);
  const solarPoints = toPoints(solarRaw ?? { response: { total: 0, data: [] } }, config.solarRate);

  const combined = mergeSum(windPoints, solarPoints);
  const windTotalMw = windPoints.reduce((sum, p) => sum + p.mw, 0);
  const solarTotalMw = solarPoints.reduce((sum, p) => sum + p.mw, 0);
  const denom = windTotalMw + solarTotalMw;
  const fuelShare = denom > 0
    ? { wind: windTotalMw / denom, solar: solarTotalMw / denom }
    : { wind: 1, solar: 0 };
  const lastPeriod = combined.at(-1)?.utcTimestamp ?? new Date().toISOString();

  // Raw generation points (pre-rate) merged for the two-sided output.
  const windGenPoints = toGenPoints(windRaw);
  const solarGenPoints = toGenPoints({ response: { total: solarRaw?.response?.total ?? 0, data: solarRaw?.response?.data ?? [] } });
  const combinedGen = mergeSum(windGenPoints, solarGenPoints);

  return {
    regionId: config.regionId,
    profile: timeOfDayAverageGW(combined),
    latestProfile: latestCompleteUtcDayProfileGW(combined),
    totalTWh: totalTWh30d(combined),
    peakGW: peakGW(combined),
    lastUpdated: lastPeriod,
    lastSuccessAt: lastPeriod,
    sourceNote: `EIA ${config.respondent} hourly wind × ${formatRate(config.windRate, windPoints, windGenPoints)} + solar × ${formatRate(config.solarRate, solarPoints, solarGenPoints)} calibrated curtailment (observed 30d split: wind ${(fuelShare.wind * 100).toFixed(0)}% / solar ${(fuelShare.solar * 100).toFixed(0)}%)`,
    fuelShare,
    generationProfile: timeOfDayAverageGW(combinedGen),
    generationTotalTWh: totalTWh30d(combinedGen),
    generationBasis: "derived-from-generation",
  };
}

/**
 * One fuel's hourly output in one balancing authority, over the last 30 days
 * that the EIA has. A fuel that has stopped gives no rows, so that its old hours
 * are not taken for current ones.
 */
export async function fetchFueltype(
  apiKey: string,
  respondent: string,
  fueltype: "WND" | "SUN",
): Promise<EIAResponse> {
  const now = new Date();
  const end = now.toISOString().slice(0, 13);
  const start = new Date(now.getTime() - REQUEST_DAYS * 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 13);
  const params = new URLSearchParams({
    api_key: apiKey,
    frequency: "hourly",
    "data[0]": "value",
    "facets[respondent][]": respondent,
    "facets[fueltype][]": fueltype,
    start,
    end,
    "sort[0][column]": "period",
    "sort[0][direction]": "asc",
    length: "5000",
  });
  const window = lastThirtyDays(await fetchEia(`${API_BASE}?${params.toString()}`));
  const newest = window.response.data.at(-1)?.period;
  if (newest && relayFreshness(eiaHourStartUtc(newest), now, STALE_AFTER_DAYS) === "degraded") {
    console.warn(`EIA ${respondent} ${fueltype} has stopped: nothing newer than ${newest}`);
    return { response: { total: 0, data: [] } };
  }
  return window;
}

export function buildEiaIsoRegion(config: EiaIsoConfig) {
  const parse = (windRaw: EIAResponse, solarRaw?: EIAResponse) => parseEiaIsoRegion(config, windRaw, solarRaw);

  const run = async (): Promise<RegionData> => {
    const apiKey = process.env.EIA_API_KEY;
    if (!apiKey) throw new Error("EIA_API_KEY not set");
    const [wind, solar] = await Promise.all([
      fetchFueltype(apiKey, config.respondent, "WND"),
      fetchFueltype(apiKey, config.respondent, "SUN").catch((err) => {
        console.warn(`${config.displayName} SUN fetch failed, continuing wind-only: ${(err as Error).message}`);
        return undefined;
      }),
    ]);
    return parse(wind, solar);
  };

  const runCli = async (): Promise<void> => {
    const data = await withFallback<RegionData>(config.regionId, run, {
      regionTier: "live" as const,
      tagLive: (r) => ({ ...r, sourceStatus: "live" as const }),
      tagCached: (c) => ({ ...c, sourceStatus: "cached" as const }),
    });
    process.stdout.write(JSON.stringify(data));
  };

  const isMain = (metaUrl: string) => Boolean(process.argv[1] && metaUrl === pathToFileURL(process.argv[1]).href);

  return { parse, run, runCli, isMain };
}

// When EIA returns data points that are all zero (e.g. a data-pipeline stall
// or null-fill on the SUN respondent), we keep wind fresh and synthesise solar
// from the wind profile, each hour scaled by its own month's fallback split,
// rather than degrading both fuels to a stale snapshot. The shape is wrong (wind ≠ solar diurnal pattern)
// but it is far less misleading than showing weeks-old data as live.
function synthesizeSolarFromWind(
  windRaw: EIAResponse,
  config: EiaIsoConfig,
  fallbackSplit: ByMonth<FuelSplit>,
): { wind: RegionData; solar: RegionData } {
  const windPoints = toPoints(windRaw, config.windRate);
  const solarPoints = windPoints.map((p) => {
    const split = inMonthOf(fallbackSplit, p.utcTimestamp);
    return { ...p, mw: p.mw * (split.wind > 0 ? split.solar / split.wind : 1) };
  });
  const windLast = windPoints.at(-1)?.utcTimestamp ?? new Date().toISOString();
  const windTotalMw = windPoints.reduce((s, p) => s + p.mw, 0);
  const solarTotalMw = solarPoints.reduce((s, p) => s + p.mw, 0);
  const denom = windTotalMw + solarTotalMw;
  const fuelShare = denom > 0 ? { wind: windTotalMw / denom, solar: solarTotalMw / denom } : { wind: 1, solar: 0 };
  const rateSource = config.rateSource ? `. Rate: ${config.rateSource}` : "";
  return {
    wind: {
      regionId: `${config.regionId}-wind`,
      profile: timeOfDayAverageGW(windPoints),
      latestProfile: latestCompleteUtcDayProfileGW(windPoints),
      totalTWh: totalTWh30d(windPoints),
      peakGW: peakGW(windPoints),
      lastUpdated: windLast,
      lastSuccessAt: windLast,
      sourceNote: `EIA ${config.respondent} wind × ${formatRate(config.windRate, windPoints, toGenPoints(windRaw))} calibrated curtailment (observed 30d share: wind ${(fuelShare.wind * 100).toFixed(0)}%)${rateSource}`,
    },
    solar: {
      regionId: `${config.regionId}-solar`,
      profile: timeOfDayAverageGW(solarPoints),
      latestProfile: latestCompleteUtcDayProfileGW(solarPoints),
      totalTWh: totalTWh30d(solarPoints),
      peakGW: peakGW(solarPoints),
      lastUpdated: windLast,
      lastSuccessAt: windLast,
      sourceNote: `EIA ${config.respondent} solar output has a gap: synthesized from wind curtailment via a ${(fuelShare.solar * 100).toFixed(0)}% fallback split`,
    },
  };
}

/** Hourly points of a balancing authority, each fuel by itself. */
export interface FuelPoints {
  wind: CurtailmentPoint[];
  solar: CurtailmentPoint[];
}

/** The output of one balancing authority over the last 30 days. */
export async function fetchEiaOutput(respondent: string): Promise<FuelPoints> {
  const apiKey = process.env.EIA_API_KEY;
  if (!apiKey) throw new Error("EIA_API_KEY not set");
  const [wind, solar] = await Promise.all([
    fetchFueltype(apiKey, respondent, "WND"),
    fetchFueltype(apiKey, respondent, "SUN"),
  ]);
  return { wind: toGenPoints(wind), solar: toGenPoints(solar) };
}

const HOURS_30D = 30 * 24;

/**
 * The output beside a measured loss. The loss is brought to 30 days from the
 * days its report has, so the output is too, or the two would not make a share.
 * With under MIN_WINDOW_HOURS hours of output the loss stands alone. No whole
 * fleet stands still for a day, so a day of zeros is a gap in the EIA's feed.
 */
function withOutput(loss: RegionData, points: CurtailmentPoint[], label: string): RegionData {
  const days = new Map<string, CurtailmentPoint[]>();
  for (const p of points) {
    const day = p.utcTimestamp.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), p]);
  }
  const held = [...days.values()].filter((day) => day.length < 24 || day.some((p) => p.mw > 0)).flat();
  if (held.length < MIN_WINDOW_HOURS) {
    console.warn(`${label} EIA-930 output has ${held.length} of ${HOURS_30D} hours, measured curtailment only`);
    return loss;
  }
  return {
    ...loss,
    generationProfile: timeOfDayAverageGW(held),
    generationTotalTWh: totalTWh30d(held) * (HOURS_30D / held.length),
    generationBasis: "measured-independent",
  };
}

/**
 * A grid operator's own count of the lost energy, with the EIA's output beside
 * it. Without the count this throws, so that withFallback serves the last
 * measured snapshot, stamped cached: an output times a rate is never served as
 * measured. Without the output the count stands alone.
 */
export async function measuredWithOutput(
  name: string,
  measured: Promise<{ wind: RegionData; solar: RegionData }>,
  output: Promise<FuelPoints>,
): Promise<{ wind: RegionData; solar: RegionData }> {
  const [count, eia] = await Promise.allSettled([measured, output]);
  if (count.status === "rejected") {
    throw new Error(`${name} measured curtailment unavailable: ${(count.reason as Error).message}`);
  }
  if (eia.status === "rejected") {
    console.warn(`${name} EIA-930 output unavailable, measured curtailment only: ${(eia.reason as Error).message}`);
    return count.value;
  }
  return {
    wind: withOutput(count.value.wind, eia.value.wind, `${name} wind`),
    solar: withOutput(count.value.solar, eia.value.solar, `${name} solar`),
  };
}

/** A part of a grid whose wind has a row of its own. */
export interface WindPart {
  regionId: string;
  /** Its part of the grid's wind waste, 0 to 1. */
  wasteShare: number;
  /** Its part of the grid's wind output, 0 to 1. */
  outputShare: number;
  /** What the two shares are. It ends the source note. */
  note: string;
}

/**
 * A grid's rows by region id, with its wind divided into parts. The loader does
 * this and not the page, so that the archive of the builds and the table of all
 * regions, which read the loaders' files, have every part too.
 */
export function divideWind(
  grid: { wind: RegionData; solar: RegionData },
  parts: readonly WindPart[],
): Record<string, RegionData> {
  const wind = parts.map((part) =>
    splitRegion(grid.wind, part.regionId, part.wasteShare, part.note, part.outputShare));
  return Object.fromEntries([...wind, grid.solar].map((row) => [row.regionId, row]));
}

/**
 * The rows of a loader, with the last good one in place of each whose fuel has
 * stopped. It would read zero otherwise, and no whole fleet stands still for a
 * month.
 */
export function keepStoppedFuels<T extends Record<string, RegionData>>(cacheName: string, rows: T): T {
  const lastGood = readLastGood(cacheName);
  const now = new Date();
  return Object.fromEntries(Object.entries(rows).map(([key, row]) => [
    key,
    row.generationTotalTWh === 0 ? keepLastGood(cacheName, key, lastGood, "has no current output from the EIA", now) : row,
  ])) as T;
}

export function buildEiaIsoRegionPerFuel(config: EiaIsoConfig) {
  const parsePerFuel = (windRaw: EIAResponse, solarRaw?: EIAResponse) =>
    parseEiaIsoRegionPerFuel(config, windRaw, solarRaw);
  const fallbackSplit = config.fallbackSplit ?? { wind: 0.5, solar: 0.5 };

  const run = async (): Promise<{ wind: RegionData; solar: RegionData }> => {
    const apiKey = process.env.EIA_API_KEY;
    if (!apiKey) throw new Error("EIA_API_KEY not set");
    const [windRaw, solarRaw] = await Promise.all([
      fetchFueltype(apiKey, config.respondent, "WND"),
      fetchFueltype(apiKey, config.respondent, "SUN"),
    ]);

    // Dead respondent: EIA returned NO rows for either fuel across the whole
    // window. That is categorically different from "rows arrived and they are
    // zero" (a real BA with genuinely no wind/solar output in the period),
    // which the solar-gap branch below handles. Emitting zeros here would
    // stamp `sourceStatus: "live"` with a current timestamp on a feed that has
    // stopped publishing — which is exactly what happened to WACM: retired as
    // a balancing authority on 2026-04-01 (absorbed into SPP West / `SWPW`),
    // last EIA-930 row 2026-04-02, yet the loader kept emitting a fresh-stamped
    // 0 GW indefinitely. Monitoring could not see it either: the freshness
    // check trusted the current timestamp, and the zero-peak check only
    // inspects live-tier regions, so a T2 region was exempt. Throw instead, so
    // withFallback degrades honestly and the staleness becomes visible.
    // (The wacm-wind / wacm-solar regions themselves were removed 2026-08-19 —
    // the owner chose removal over repointing to SWPW — but this guard and its
    // history stay, since other EIA-930 respondents can retire the same way.)
    // Empty rows do not always mean a dead feed: SPA reports only hydro, and
    // drew this error on every build until it was removed on 2026-09-30.
    if (windRaw.response.data.length === 0 && solarRaw.response.data.length === 0) {
      throw new Error(
        `EIA respondent ${config.respondent} returned no wind or solar rows for the window — ` +
        `the BA code may be retired or renamed (check it is still valid), ` +
        `or the BA may report neither fuel (a hydro-only BA does not)`,
      );
    }

    // Detect EIA data gap: API returned rows but every value is zero/null.
    // Don't fall back to a stale snapshot — keep wind fresh and synthesise solar.
    const solarGap = windRaw.response.data.length > 0 && solarRaw.response.data.length > 0 &&
      solarRaw.response.data.every((r) => !Number(r.value));
    if (solarGap && config.wasteMode !== "unpublished") {
      console.warn(
        `[${config.regionId}] EIA ${config.respondent} solar returned ${solarRaw.response.data.length} all-zero points; ` +
        `synthesizing solar from wind profile via the fallback split`,
      );
      return synthesizeSolarFromWind(windRaw, config, fallbackSplit);
    }

    return parsePerFuel(windRaw, solarRaw);
  };

  const runCli = async (): Promise<void> => {
    const data = await withFallback<{ wind: RegionData; solar: RegionData }>(
      config.regionId,
      async () => keepStoppedFuels(config.regionId, await run()),
      {
        regionTier: config.wasteMode === "unpublished" ? "estimated" : "live-domestic-anchored",
        tagLive: (r) => r,
        tagCached: (c) =>
          adaptCachedAggregateToPerFuel(c, config.regionId, fallbackSplit),
      },
    );
    process.stdout.write(JSON.stringify(data));
  };

  const isMain = (metaUrl: string) => Boolean(process.argv[1] && metaUrl === pathToFileURL(process.argv[1]).href);

  return { parsePerFuel, run, runCli, isMain };
}
