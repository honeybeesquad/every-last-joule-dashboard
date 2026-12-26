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
const HOURS_30D = 30 * 24;

const NO_ROWS: EIAResponse = { response: { total: 0, data: [] } };

type Row = EIAResponse["response"]["data"][number];

/**
 * A fuel's two codes since July 2024: plants without a battery and plants with
 * one, whose rows are the output less what charges the battery
 * (https://docs.catalyst.coop/pudl/en/v2026.4.0/_downloads/2297feef7fae5877a95f4a67bdc3cab2/eia930_instructions_2026-07-31.pdf).
 * No grid has sent a row for wind with a battery yet.
 */
const FUEL_CODES = { WND: ["WND", "WNB"], SUN: ["SUN", "SNB"] } as const;
type FuelCode = keyof typeof FUEL_CODES;

/** An hour above FAULT_FACTOR times the top of the best day but three is a fault in the feed. */
const FAULT_FACTOR = 2;
const DAYS_WITH_FAULTS = 3;

/**
 * The rows of one code without the hours that its plants cannot have made. The
 * EIA corrects most faults in its feed, but not the 35,545 MW on 18 September
 * 2026 of TVA's solar plants with batteries, which reach 550.
 */
function withoutFaults(rows: Row[]): Row[] {
  const tops = new Map<string, number>();
  for (const { period, value } of rows) {
    const day = period.slice(0, 10);
    tops.set(day, Math.max(tops.get(day) ?? 0, Number(value)));
  }
  const usual = [...tops.values()].sort((a, b) => b - a)[DAYS_WITH_FAULTS] ?? 0;
  return usual > 0 ? rows.filter(({ value }) => Math.abs(Number(value)) <= FAULT_FACTOR * usual) : rows;
}

/**
 * The rows of a fuel: its plants with and without a battery, added up. An hour
 * counts when each of the two has it, or has no rows yet or no more. The EIA
 * leaves some hours out.
 */
function addUpCodes(rows: Row[], fueltype: FuelCode): Row[] {
  const given = rows.filter(({ value }) => Number.isFinite(Number.parseFloat(value)));
  const [plain, battery] = FUEL_CODES[fueltype].map((code) => withoutFaults(given.filter((row) => row.fueltype === code)));
  // The Salt River Project's takes more than it gives: a battery that charges from the grid.
  if (battery.reduce((sum, { value }) => sum + Number(value), 0) <= 0) return plain;
  const series = [plain, battery].filter((own) => own.length > 0).map((own) => ({
    first: own[0].period,
    last: own.at(-1)!.period,
    mwh: new Map(own.map(({ period, value }) => [period, Number(value)])),
  }));
  const { respondent } = battery[0];
  return [...new Set([...plain, ...battery].map(({ period }) => period))].sort().flatMap((period) => {
    const parts = series
      .filter(({ first, last }) => first <= period && period <= last)
      .map(({ mwh }) => mwh.get(period));
    if (parts.includes(undefined)) return [];
    return [{ period, respondent, fueltype, value: String(parts.reduce<number>((sum, mwh) => sum + mwh!, 0)) }];
  });
}

/**
 * The hours of a large fleet, without the gaps that the EIA fills with zeros, as
 * in the solar of the Southwest Power Pool from 19 February to 16 March 2026,
 * and in New York's until 23 November 2026. No such fleet stands still for a
 * whole day. The zeros of an unfinished day may be a night, unless they go on
 * from such a gap.
 */
function withoutEmptyDays<T extends CurtailmentPoint>(points: T[]): T[] {
  const days = new Map<string, T[]>();
  for (const p of points) {
    const day = p.utcTimestamp.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), p]);
  }
  let inGap = false;
  return [...days.values()].filter((day) => {
    inGap = !day.some((p) => p.mw > 0) && (inGap || day.length >= 24);
    return !inGap;
  }).flat();
}

/** The rows of the 30 days up to the newest hour that the EIA has, for a large fleet without its empty days. */
export function lastThirtyDays(raw: EIAResponse, largeFleet = false): EIAResponse {
  const hours = raw.response.data.map((row) => ({ row, utcTimestamp: eiaHourStartUtc(row.period), mw: Number(row.value) }));
  const window = trailingDays(largeFleet ? withoutEmptyDays(hours) : hours);
  return { ...raw, response: { ...raw.response, data: window.map(({ row }) => row) } };
}

/**
 * The rows without a day or more of zeros at their end. The EIA can stop a fuel
 * that way, as it did with New York's solar in May 2026, and no large fleet
 * stands still for a day. A night is shorter.
 */
function withoutZerosAtEnd(rows: EIAResponse["response"]["data"]): EIAResponse["response"]["data"] {
  const end = rows.map(({ value }) => Number(value) > 0).lastIndexOf(true) + 1;
  return rows.length - end < 24 ? rows : rows.slice(0, end);
}

/** Waste as a share of output: one rate for the whole year, or twelve, January to December. */
export type CurtailmentRate = number | readonly number[];

/** The rate that holds in the month a time falls in. */
function rateAt(rate: CurtailmentRate, utcTimestamp: string): number {
  return typeof rate === "number" ? rate : rate[new Date(utcTimestamp).getUTCMonth()];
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
   * Generation-only BAs: EIA-930 WND/SUN is collected, the operator does not
   * publish a curtailment rate. `profile` stays zeros with wasteStatus
   * unpublished. Never T1a.
   */
  wasteMode?: "unpublished";
  /** The EIA files the grid's solar farms under wind too, so that its rows for wind are for both. */
  windHoldsSolar?: true;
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
    return { utcTimestamp, mw: Math.max(0, Number(r.value) * rateAt(rate, utcTimestamp)) };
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
    const windNote = config.windHoldsSolar ? "wind and solar (one series, which the EIA calls wind)" : "wind";
    const wind: RegionData = {
      regionId: `${config.regionId}-wind`,
      profile: Array(24).fill(0),
      latestProfile: null,
      totalTWh: 0,
      peakGW: 0,
      lastUpdated: windLast,
      lastSuccessAt: windLast,
      sourceNote: note(windNote),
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
  const solarPoints = toPoints(solarRaw ?? NO_ROWS, config.solarRate);

  const windLast = windPoints.at(-1)?.utcTimestamp ?? new Date().toISOString();
  const solarLast = solarPoints.at(-1)?.utcTimestamp ?? new Date().toISOString();

  const windTotalMw = windPoints.reduce((s, p) => s + p.mw, 0);
  const solarTotalMw = solarPoints.reduce((s, p) => s + p.mw, 0);
  const denom = windTotalMw + solarTotalMw;
  const fuelShare = denom > 0
    ? { wind: windTotalMw / denom, solar: solarTotalMw / denom }
    : { wind: 1, solar: 0 };

  // Raw generation points (pre-rate) for the two-sided output.
  const windGenPoints = toGenPoints(windRaw);
  const solarGenPoints = toGenPoints(solarRaw ?? NO_ROWS);
  const rateSource = config.rateSource ? `. Rate: ${config.rateSource}` : "";
  const shareNote = (fuel: "wind" | "solar") =>
    windTotalMw > 0 && solarTotalMw > 0 ? ` (observed 30d share: ${fuel} ${(fuelShare[fuel] * 100).toFixed(0)}%)` : "";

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
 * that the EIA has, with or without a battery at the plant, and without faults
 * in the feed. A fuel that has stopped gives no rows, so that its old hours
 * are not taken for current ones. Nor does one of a large fleet with too many
 * hours missing for a 30-day total.
 */
async function fetchFueltype(
  apiKey: string,
  respondent: string,
  fueltype: FuelCode,
  largeFleet = false,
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
    start,
    end,
    "sort[0][column]": "period",
    "sort[0][direction]": "asc",
    length: "5000",
  });
  for (const code of FUEL_CODES[fueltype]) params.append("facets[fueltype][]", code);
  const { response } = await fetchEia(`${API_BASE}?${params.toString()}`);
  const window = lastThirtyDays({ response: { ...response, data: addUpCodes(response.data, fueltype) } }, largeFleet);
  const hours = window.response.data.length;
  const newest = window.response.data.at(-1)?.period;
  if (newest && relayFreshness(eiaHourStartUtc(newest), now, STALE_AFTER_DAYS) === "degraded") {
    console.warn(`EIA ${respondent} ${fueltype} has stopped: no output after ${newest}`);
    return NO_ROWS;
  }
  if (largeFleet && hours < MIN_WINDOW_HOURS) {
    console.warn(`EIA ${respondent} ${fueltype} has output for ${hours} of ${HOURS_30D} hours`);
    return NO_ROWS;
  }
  return window;
}

/**
 * The hourly output of both fuels. One that gives no answer has no rows, so that
 * the other one can still be shown. Throws when that leaves nothing.
 */
async function fetchBothFuels(
  respondent: string,
  largeFleets = false,
): Promise<{ wind: EIAResponse; solar: EIAResponse }> {
  const apiKey = process.env.EIA_API_KEY;
  if (!apiKey) throw new Error("EIA_API_KEY not set");
  const answers = await Promise.allSettled([
    fetchFueltype(apiKey, respondent, "WND", largeFleets),
    fetchFueltype(apiKey, respondent, "SUN", largeFleets),
  ]);
  const [wind, solar] = answers.map((answer) => (answer.status === "fulfilled" ? answer.value : NO_ROWS));
  const failed = answers.find((answer) => answer.status === "rejected");
  if (failed) {
    if (wind.response.data.length === 0 && solar.response.data.length === 0) throw failed.reason;
    console.warn(`EIA ${respondent} answered for one fuel only: ${(failed.reason as Error).message}`);
  }
  return { wind, solar };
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

/** Hourly points of a balancing authority, each fuel by itself. */
export interface FuelPoints {
  wind: CurtailmentPoint[];
  solar: CurtailmentPoint[];
}

/** The output of one balancing authority over the last 30 days. */
export async function fetchEiaOutput(respondent: string): Promise<FuelPoints> {
  const { wind, solar } = await fetchBothFuels(respondent);
  return { wind: toGenPoints(wind), solar: toGenPoints(solar) };
}

/** 30 times a mean day, in TWh. An hour that is missing makes it no smaller. */
const thirtyTimes = (profile: number[] = []): number => (profile.reduce((sum, gw) => sum + gw, 0) * 30) / 1000;

/**
 * The output beside a measured loss. The loss is brought to 30 days from the
 * days its report has, so the output is too, or the two would not make a share.
 * With under MIN_WINDOW_HOURS hours of output the loss stands alone.
 */
function withOutput(loss: RegionData, points: CurtailmentPoint[], label: string): RegionData {
  const held = withoutEmptyDays(points);
  if (held.length < MIN_WINDOW_HOURS) {
    console.warn(`${label} EIA-930 output has ${held.length} of ${HOURS_30D} hours, measured curtailment only`);
    return loss;
  }
  const generationProfile = timeOfDayAverageGW(held);
  return {
    ...loss,
    generationProfile,
    generationTotalTWh: thirtyTimes(generationProfile),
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

/** A part of a grid that has a row of its own for a fuel. */
export interface GridPart {
  regionId: string;
  /** Its part of the grid's waste of the fuel, 0 to 1. */
  wasteShare: number;
  /** Its part of the grid's output of the fuel, 0 to 1. */
  outputShare: number;
  /** What the two shares are. It ends the source note. */
  note: string;
}

/**
 * A grid's rows by region id, with a fuel divided where it has parts. The loader
 * does this and not the page, so that the archive of the builds and the table of
 * all regions, which read the loaders' files, have every part too.
 */
export function divideGrid(
  grid: { wind: RegionData; solar: RegionData },
  parts: { wind?: readonly GridPart[]; solar?: readonly GridPart[] },
): Record<string, RegionData> {
  const rows = (["wind", "solar"] as const).flatMap((fuel) =>
    parts[fuel]?.map((part) => splitRegion(grid[fuel], part.regionId, part.wasteShare, part.note, part.outputShare))
      ?? [grid[fuel]]);
  return Object.fromEntries(rows.map((row) => [row.regionId, row]));
}

/**
 * The rows of a loader, with the last good one in place of each without output:
 * the EIA has sent nothing for its fuel for days, or only zeros, or its last 30
 * days have too many hours missing (see fetchFueltype).
 */
export function keepStoppedFuels<T extends Record<string, RegionData>>(cacheName: string, rows: T): T {
  const lastGood = readLastGood(cacheName);
  const now = new Date();
  return Object.fromEntries(Object.entries(rows).map(([key, row]) => [
    key,
    row.generationTotalTWh === 0 ? keepLastGood(cacheName, key, lastGood, "has no current output from the EIA", now) : row,
  ])) as T;
}

/**
 * A row with 30 times its mean day as the total. That is the sum of the window
 * when every hour is there, and an hour that is missing does not make it smaller.
 */
function overThirtyDays(row: RegionData): RegionData {
  return { ...row, totalTWh: thirtyTimes(row.profile), generationTotalTWh: thirtyTimes(row.generationProfile) };
}

export function buildEiaIsoRegionPerFuel(config: EiaIsoConfig) {
  const parsePerFuel = (windRaw: EIAResponse, solarRaw?: EIAResponse) =>
    parseEiaIsoRegionPerFuel(config, windRaw, solarRaw);

  /**
   * Both fuels of the grid. One without output reads zero: see keepStoppedFuels.
   * The grids with a rate are large. The others include fleets that can make
   * nothing on a still or overcast day.
   */
  const run = async (): Promise<{ wind: RegionData; solar: RegionData }> => {
    const { wind: windRaw, solar: solarRaw } = await fetchBothFuels(config.respondent, config.wasteMode !== "unpublished");

    // Dead respondent: EIA returned NO rows for either fuel across the whole
    // window. That is categorically different from "rows arrived and they are
    // zero" (a small BA with genuinely no wind/solar output in the period; for
    // the large ones fetchFueltype takes zeros for missing rows).
    // Emitting zeros here would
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
        `EIA respondent ${config.respondent} gave no current wind or solar output — ` +
        `the BA code may be retired or renamed (check it is still valid), ` +
        `or the BA may report neither fuel (a hydro-only BA does not)`,
      );
    }

    const { wind, solar } = parsePerFuel(windRaw, solarRaw);
    return { wind: overThirtyDays(wind), solar: overThirtyDays(solar) };
  };

  const runCli = async (): Promise<void> => {
    const data = await withFallback<{ wind: RegionData; solar: RegionData }>(
      config.regionId,
      async () => keepStoppedFuels(config.regionId, await run()),
      {
        regionTier: config.wasteMode === "unpublished" ? "estimated" : "live-domestic-anchored",
        tagLive: (r) => r,
        tagCached: (c) => c as { wind: RegionData; solar: RegionData },
      },
    );
    process.stdout.write(JSON.stringify(data));
  };

  const isMain = (metaUrl: string) => Boolean(process.argv[1] && metaUrl === pathToFileURL(process.argv[1]).href);

  return { parsePerFuel, run, runCli, isMain };
}
