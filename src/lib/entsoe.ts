import { XMLParser } from "fast-xml-parser";
import { fetchText } from "./fetch.js";
import { timeOfDayAverageGW, totalTWh30d, peakGW, latestCompleteUtcDayProfileGW } from "./profile.js";
import type { RegionData, CurtailmentPoint } from "./types.js";

const API = "https://web-api.tp.entsoe.eu/api";

/**
 * How long to wait for one answer. A build gives a request 15 s, and ENTSO-E is often
 * slower than that. In December 2026 an answer took 5 to 13 s on a good day, and from
 * 20 to 25 December 36 of 49 builds got none at all.
 */
export const ENTSOE_TIMEOUT_MS = 60_000;

type EntsoeFuel = "solar" | "wind" | "hydro";

export interface EntsoeTechnologySpec {
  psrType: string;
  fuel: EntsoeFuel;
  rate: number;
}

export interface EntsoeSingleZoneSpec {
  id: string;
  domain: string;
  psrType: string;
  rate: number;
  sourceNote: string;
  wasteStatus?: "unpublished";
  allowEmpty?: boolean;
}

export interface EntsoeMultiZoneSpec {
  id: string;
  domain: string;
  technologies: readonly EntsoeTechnologySpec[];
  sourceNote: string;
  wasteStatus?: "unpublished";
  allowEmpty?: boolean;
}

export type EntsoeZoneSpec = EntsoeSingleZoneSpec | EntsoeMultiZoneSpec;

export function inferFromPsrType(psrType: string): EntsoeFuel {
  if (psrType === "B16") return "solar";
  if (psrType === "B18" || psrType === "B19") return "wind";
  if (psrType === "B11" || psrType === "B12" || psrType === "B14") return "hydro";
  return "solar";
}

export function resolutionMs(resolution: string | undefined): number {
  if (resolution === "PT15M") return 15 * 60 * 1000;
  if (resolution === "PT30M") return 30 * 60 * 1000;
  if (resolution === "PT60M" || resolution === "PT1H") return 60 * 60 * 1000;
  return 15 * 60 * 1000;
}

function resolutionHours(resolution: string | undefined): number {
  return resolutionMs(resolution) / (60 * 60 * 1000);
}

interface PeriodValue {
  position: number;
  value: number;
}

/**
 * The value of every interval of one Period. A Point has it under `valueTag`: "quantity"
 * for output and "price.amount" for prices. The platform's answers are curve
 * type A03, which lists a position only where the value changes: a value holds
 * until the next position listed, and the last one until the end of the Period
 * (ENTSO-E, "The introduction of different time series possibilities", v1.4).
 * Read as a plain list, solar has hardly any night hours to average, and a small
 * wind fleet reported in whole MW loses every hour in which it held steady:
 * Slovakia's 30 days came out as 12 in December 2026. A real gap in the data
 * starts a new Period.
 */
export function periodValues(period: any, curveType: unknown, valueTag: "quantity" | "price.amount"): PeriodValue[] {
  const listed: PeriodValue[] = (Array.isArray(period.Point) ? period.Point : [period.Point].filter(Boolean))
    .map((p: any) => ({ position: parseInt(p.position, 10), value: parseFloat(p[valueTag]) }))
    .filter((p: PeriodValue) => Number.isFinite(p.position) && Number.isFinite(p.value));
  if (curveType !== "A03") return listed;

  listed.sort((a, b) => a.position - b.position);
  const periodMs = Date.parse(period.timeInterval.end) - Date.parse(period.timeInterval.start);
  const intervals = Math.round(periodMs / resolutionMs(period.resolution));
  return listed.flatMap((point, i) => {
    const next = listed[i + 1]?.position ?? intervals + 1;
    const held = Number.isFinite(next) ? Math.max(1, next - point.position) : 1;
    return Array.from({ length: held }, (_, k) => ({ position: point.position + k, value: point.value }));
  });
}

export function parseEntsoeXml(xml: string): CurtailmentPoint[] {
  const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: true });
  const doc = parser.parse(xml);
  const marketDocument = doc.GL_MarketDocument;
  if (!marketDocument) return [];

  const timeSeriesList = Array.isArray(marketDocument.TimeSeries)
    ? marketDocument.TimeSeries
    : [marketDocument.TimeSeries].filter(Boolean);

  const pointsMap = new Map<string, { mw: number; intervalHours: number }>();

  for (const ts of timeSeriesList) {
    const periods = Array.isArray(ts.Period) ? ts.Period : [ts.Period].filter(Boolean);
    for (const period of periods) {
      if (!period?.timeInterval?.start) continue;

      const startTime = new Date(period.timeInterval.start).getTime();
      const stepMs = resolutionMs(period.resolution);
      const intervalHours = resolutionHours(period.resolution);

      for (const { position, value } of periodValues(period, ts.curveType, "quantity")) {
        const timestamp = new Date(startTime + (position - 1) * stepMs).toISOString();
        const existing = pointsMap.get(timestamp);
        pointsMap.set(timestamp, {
          mw: (existing?.mw ?? 0) + value,
          intervalHours: existing?.intervalHours ?? intervalHours,
        });
      }
    }
  }

  return Array.from(pointsMap.entries())
    .map(([utcTimestamp, point]) => ({
      utcTimestamp,
      mw: point.mw,
      intervalHours: point.intervalHours,
    }))
    .sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
}

export function buildZoneData(
  id: string,
  rawPoints: CurtailmentPoint[],
  rate: number,
  sourceNote: string,
  fuelShare?: RegionData["fuelShare"],
): RegionData {
  const points = rawPoints.map((p) => ({
    utcTimestamp: p.utcTimestamp,
    mw: Math.max(0, p.mw * rate),
    intervalHours: p.intervalHours,
  }));

  const data: RegionData = {
    regionId: id,
    profile: timeOfDayAverageGW(points),
    latestProfile: latestCompleteUtcDayProfileGW(points),
    totalTWh: totalTWh30d(points),
    peakGW: peakGW(points),
    lastUpdated: rawPoints.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    lastSuccessAt: rawPoints.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    sourceNote,
    generationProfile: timeOfDayAverageGW(rawPoints),
    generationTotalTWh: totalTWh30d(rawPoints),
    // `points` above is `rawPoints x rate`, so curtailment/generation is the
    // rate constant by construction — an input, not an observation.
    generationBasis: "derived-from-generation",
  };

  if (fuelShare && Object.keys(fuelShare).length > 0) data.fuelShare = fuelShare;
  return data;
}

function normalizeTechnologies(zone: EntsoeZoneSpec): readonly EntsoeTechnologySpec[] {
  if ("technologies" in zone) return zone.technologies;
  return [{ psrType: zone.psrType, fuel: inferFromPsrType(zone.psrType), rate: zone.rate }];
}

/** For a rate from ACER's figure for 2024, https://aegis.acer.europa.eu/chest/dataitems/823/view */
export const acerNote = (country: string): string =>
  `ACER, the agency of the EU's energy regulators, counts this share of ${country}'s renewable output as curtailed in 2024.`;

/** A zone's note, after the output it reads and the share of it that counts as lost. */
export function noteWithRate(zone: EntsoeZoneSpec): string {
  if (zone.wasteStatus === "unpublished") return zone.sourceNote;
  const shares = normalizeTechnologies(zone)
    .map(({ fuel, rate }) => `${fuel} output × ${Number((rate * 100).toPrecision(3))}%`);
  return `ENTSO-E ${shares.join(" + ")}. ${zone.sourceNote}`;
}

/**
 * A record of an earlier build, at today's rate. A zone keeps its last record for as
 * long as ENTSO-E does not answer, which can be days, and its rate may have changed
 * since. The record's output is what was read, so the waste follows from it. Only the
 * peak of a record that had no rate is unknown: the highest hour of the average day
 * stands in for it.
 *
 * `sourceNote` is today's note, which names the rate. A record that starts with it is
 * returned as it is.
 */
export function atTodaysRate(
  record: RegionData,
  { rate, sourceNote, wasteStatus }: { rate: number; sourceNote: string; wasteStatus?: "unpublished" },
): RegionData {
  const { generationProfile, generationTotalTWh } = record;
  if (!generationProfile || generationTotalTWh === undefined || record.sourceNote?.startsWith(sourceNote)) return record;
  // Without its tier and bounds, withFallback works them out again.
  const {
    confidenceTier: _tier, uncertaintyLowGW: _low, uncertaintyHighGW: _high, sourceProvenance: _provenance,
    generationBasis: _basis, wasteStatus: _status, ...kept
  } = record;
  const profile = generationProfile.map((gw) => gw * rate);
  const earlierRate = generationTotalTWh > 0 ? record.totalTWh / generationTotalTWh : 0;
  return {
    ...kept,
    profile,
    latestProfile: earlierRate > 0 ? record.latestProfile?.map((gw) => (gw * rate) / earlierRate) ?? null : null,
    totalTWh: generationTotalTWh * rate,
    peakGW: earlierRate > 0 ? (record.peakGW * rate) / earlierRate : Math.max(...profile),
    sourceNote,
    ...(wasteStatus ? { wasteStatus } : { generationBasis: "derived-from-generation" }),
  };
}

/**
 * Why a request failed, for the log. undici reports a network failure as just
 * "fetch failed" and keeps the reason (ECONNRESET, ENOTFOUND, a connect
 * timeout) in `cause`. A host with several addresses fails as an AggregateError
 * with no message of its own, its reasons in `errors` and a `code`. A fetch
 * error's message also names the request URL, and the URL carries the API token.
 */
function describeFailure(err: unknown): string {
  if (!(err instanceof Error)) return String(err) || "unknown error";
  const cause = err.cause instanceof Error ? causeText(err.cause) : undefined;
  const message = cause && cause !== err.message ? `${err.message} (${cause})` : err.message;
  // Never empty: the caller tells a failed request from an answered one by whether this is set.
  return (message || err.name).replace(/securityToken=[^&\s)]*/g, "securityToken=[REDACTED]");
}

function causeText(cause: Error): string | undefined {
  if (cause.message) return cause.message;
  if (cause instanceof AggregateError) {
    const inner = [...new Set(cause.errors.map((e) => (e instanceof Error ? e.message : String(e))).filter(Boolean))];
    if (inner.length > 0) return inner.join("; ");
  }
  return (cause as { code?: string }).code;
}

/** ENTSO-E's answer for a period, as XML. The error of a request that failed does not show the API token. */
export async function requestEntsoe(query: Record<string, string>, start: Date, end: Date): Promise<string> {
  const token = process.env.ENTSOE_API_TOKEN;
  if (!token) throw new Error("ENTSOE_API_TOKEN not set");
  const minute = (d: Date) => d.toISOString().replace(/[-:T]/g, "").slice(0, 12);
  const params = new URLSearchParams({ securityToken: token, ...query, periodStart: minute(start), periodEnd: minute(end) });
  try {
    return await fetchText(`${API}?${params.toString()}`, {
      timeoutMs: ENTSOE_TIMEOUT_MS,
      retries: 1,
      retryTimeouts: false, // a minute without an answer is enough
    });
  } catch (err) {
    throw new Error(describeFailure(err));
  }
}

export async function fetchEntsoeZone(zone: EntsoeZoneSpec): Promise<RegionData> {
  const now = new Date();
  const start = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  const technologies = normalizeTechnologies(zone);

  type TechnologyResult = { technology: EntsoeTechnologySpec; points: CurtailmentPoint[]; error?: string };
  const series = await Promise.all(technologies.map(async (technology): Promise<TechnologyResult> => {
    const query = { documentType: "A75", processType: "A16", in_Domain: zone.domain, psrType: technology.psrType };
    try {
      const points = parseEntsoeXml(await requestEntsoe(query, start, now));
      if (points.length === 0) {
        console.warn(`ENTSO-E ${zone.id} ${technology.psrType} returned zero data; continuing`);
      }
      return { technology, points };
    } catch (err) {
      return { technology, points: [], error: (err as Error).message };
    }
  }));

  // A request that failed is not an empty answer. Both used to come back here
  // as zero points, so an allowEmpty zone whose requests failed was returned as
  // a fresh "A75 empty in-window" record, and a zone that lost one of its
  // technologies as a live record of the rest: on 29 Sep 2026 netherlands-wind's
  // B18 request timed out at 13:04:55 and the zone was built live from B19
  // alone (that run was then cut off at the deadline, so production did not
  // serve it). A zone is fetched in full or it fails, and the loader falls back
  // on the zone's last-good record. An empty answer still is one: ENTSO-E
  // replies "no data" with HTTP 200, not with an error.
  const failures = series.flatMap((s) => (s.error === undefined ? [] : [`${s.technology.psrType} request failed: ${s.error}`]));
  if (failures.length > 0) {
    throw new Error(`ENTSO-E ${zone.id}: ${failures.join("; ")}`);
  }

  const summed = new Map<string, { mw: number; intervalHours: number | undefined }>();
  const fuelTotals: Partial<Record<EntsoeFuel, number>> = {};
  let lastUpdated: string | undefined;

  for (const { technology, points } of series) {
    for (const point of points) {
      const mw = Math.max(0, point.mw * technology.rate);
      const existing = summed.get(point.utcTimestamp);
      summed.set(point.utcTimestamp, {
        mw: (existing?.mw ?? 0) + mw,
        intervalHours: existing?.intervalHours ?? point.intervalHours,
      });
      fuelTotals[technology.fuel] = (fuelTotals[technology.fuel] ?? 0) + mw * (point.intervalHours ?? 1);
      if (!lastUpdated || point.utcTimestamp > lastUpdated) lastUpdated = point.utcTimestamp;
    }
  }

  const points = Array.from(summed.entries())
    .map(([utcTimestamp, point]) => ({
      utcTimestamp,
      mw: point.mw,
      intervalHours: point.intervalHours,
    }))
    .sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));

  // Silent-zero guard: if every technology in this zone returned zero
  // usable points, the loader was about to emit a 24-zero profile that
  // would pass the snapshot validator but render as a flat pillar in
  // production. Throw so withFallback degrades to the last-good cache
  // instead. Common causes: expired ENTSOE_API_TOKEN, ENTSO-E outage,
  // upstream schema change.
  if (points.length === 0) {
    if (zone.allowEmpty) {
      const empty: RegionData = {
        regionId: zone.id,
        profile: Array(24).fill(0),
        latestProfile: null,
        totalTWh: 0,
        peakGW: 0,
        lastUpdated: new Date().toISOString(),
        lastSuccessAt: new Date().toISOString(),
        sourceNote: `${zone.sourceNote} ENTSO-E has no output of it for the last 30 days.`,
        wasteStatus: zone.wasteStatus ?? "unpublished",
        generationProfile: Array(24).fill(0),
        generationTotalTWh: 0,
      };
      return empty;
    }
    throw new Error(
      `ENTSO-E ${zone.id}: all technologies returned zero points (likely token revoked, outage, or schema change). Falling back to last-good snapshot.`,
    );
  }

  // Accumulate raw generation points (pre-rate) across all technologies
  // for the two-sided output. Each series contributes its raw A75 MW values.
  const genSummed = new Map<string, { mw: number; intervalHours: number | undefined }>();
  for (const { technology, points: techPoints } of series) {
    for (const point of techPoints) {
      const existing = genSummed.get(point.utcTimestamp);
      genSummed.set(point.utcTimestamp, {
        mw: (existing?.mw ?? 0) + Math.max(0, point.mw),
        intervalHours: existing?.intervalHours ?? point.intervalHours,
      });
    }
  }
  const genPoints = Array.from(genSummed.entries())
    .map(([utcTimestamp, point]) => ({
      utcTimestamp,
      mw: point.mw,
      intervalHours: point.intervalHours,
    }))
    .sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));

  const denom = Object.values(fuelTotals).reduce((sum, value) => sum + (value ?? 0), 0);
  const fuelShare = denom > 0
    ? Object.fromEntries(
        Object.entries(fuelTotals)
          .filter(([, value]) => (value ?? 0) > 0)
          .map(([fuel, value]) => [fuel, (value ?? 0) / denom]),
      ) as RegionData["fuelShare"]
    : undefined;

  return {
    regionId: zone.id,
    profile: timeOfDayAverageGW(points),
    latestProfile: latestCompleteUtcDayProfileGW(points),
    totalTWh: totalTWh30d(points),
    peakGW: peakGW(points),
    lastUpdated: lastUpdated ?? new Date().toISOString(),
    lastSuccessAt: lastUpdated ?? new Date().toISOString(),
    sourceNote: noteWithRate(zone),
    ...(fuelShare ? { fuelShare } : {}),
    generationProfile: timeOfDayAverageGW(genPoints),
    generationTotalTWh: totalTWh30d(genPoints),
    ...(zone.wasteStatus === "unpublished"
      ? { wasteStatus: "unpublished" as const }
      : { generationBasis: "derived-from-generation" as const }),
  };
}
