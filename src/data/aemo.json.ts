import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { fetchText } from "../lib/fetch.js";
import { hourlyAverage } from "../lib/csv.js";
import { latestCompleteUtcDayProfileGW, peakGW, timeOfDayAverageGW, totalTWh30d } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { AEMO_UNIT_MAP, PER_PLANT_DUIDS } from "./aemo-unit-map.js";

const DIRECTORY_URL = "https://nemweb.com.au/Reports/Current/Next_Day_Dispatch/";

type AemoStateId = "aemo-nsw" | "aemo-vic" | "aemo-qld" | "aemo-sa" | "aemo-tas";
type AemoFuel = "wind" | "solar";
type AemoRegionId = `${AemoStateId}-${AemoFuel}`;

const REGION_CODE_TO_ID: Record<string, AemoStateId> = {
  NSW1: "aemo-nsw",
  VIC1: "aemo-vic",
  QLD1: "aemo-qld",
  SA1: "aemo-sa",
  TAS1: "aemo-tas",
};

/**
 * Start of a 5-minute dispatch interval, in UTC. SETTLEMENTDATE is its end, in
 * market time (UTC+10 all year).
 */
function parseAemoDate(localAest: string): string | null {
  const match = localAest.match(/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const utcMs = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour) - 10,
    Number(minute) - 5,
    Number(second),
  );
  return new Date(utcMs).toISOString();
}

/** Every series has one point per dispatch interval in the file, zero where nothing was cut. */
export interface AemoParsed {
  /** Total (wind+solar) curtailment points per state. */
  points: Record<AemoStateId, CurtailmentPoint[]>;
  /** Wind-only curtailment points per state. */
  windPoints: Record<AemoStateId, CurtailmentPoint[]>;
  /** Solar-only curtailment points per state. */
  solarPoints: Record<AemoStateId, CurtailmentPoint[]>;
  /** Per-state 30-day-window wind MWh total, for fuelShare derivation. */
  windMwhTotal: Record<AemoStateId, number>;
  /** Per-state 30-day-window solar MWh total. */
  solarMwhTotal: Record<AemoStateId, number>;
}

function emptyAemoMap<T>(factory: () => T): Record<AemoStateId, T> {
  return {
    "aemo-nsw": factory(),
    "aemo-vic": factory(),
    "aemo-qld": factory(),
    "aemo-sa": factory(),
    "aemo-tas": factory(),
  };
}

export function parseAemoDispatchCsv(csv: string): AemoParsed {
  const totals = new Map<AemoStateId, Map<string, number>>();
  const windTotals = new Map<AemoStateId, Map<string, number>>();
  const solarTotals = new Map<AemoStateId, Map<string, number>>();
  const windMwh = emptyAemoMap<number>(() => 0);
  const solarMwh = emptyAemoMap<number>(() => 0);
  const settlementDates = new Set<string>();
  let headers: string[] = [];
  let sawDataRow = false;
  const lines = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);

  for (const line of lines) {
    if (line.startsWith("I,DISPATCH,UNIT_SOLUTION,")) {
      headers = line.split(",").slice(4);
      continue;
    }
    if (!line.startsWith("D,DISPATCH,UNIT_SOLUTION,")) continue;
    sawDataRow = true;
    if (!headers.length) continue;

    const cells = line.split(",");
    const values = cells.slice(4);
    const get = (name: string) => values[headers.indexOf(name)]?.replace(/^"|"$/g, "");
    const localTimestamp = get("SETTLEMENTDATE");
    if (localTimestamp) settlementDates.add(localTimestamp);
    const duid = get("DUID");
    const totalCleared = Number(get("TOTALCLEARED") || 0);
    const availability = Number(get("AVAILABILITY") || 0);
    const semidispatchCap = Number(get("SEMIDISPATCHCAP") || 0);
    const uigf = Number(get("UIGF") || 0);

    if (!duid || semidispatchCap !== 1) continue;
    // Skip DUIDs that are emitted as first-class per-plant regions in
    // aemo-per-plant.json.ts — they must not also appear in the state aggregate
    // or they get double-counted in the headline total.
    if (PER_PLANT_DUIDS.has(duid)) continue;
    const unit = AEMO_UNIT_MAP[duid as keyof typeof AEMO_UNIT_MAP];
    if (!unit) continue;
    const regionId = REGION_CODE_TO_ID[unit.region];
    const utcTimestamp = localTimestamp ? parseAemoDate(localTimestamp) : null;
    if (!regionId || !utcTimestamp) continue;

    const unconstrained = Number.isFinite(uigf) && uigf > 0 ? uigf : availability;
    const curtailedMw = Math.max(0, unconstrained - (Number.isFinite(totalCleared) ? totalCleared : 0));
    if (curtailedMw <= 0) continue;

    let bucket = totals.get(regionId);
    if (!bucket) totals.set(regionId, (bucket = new Map<string, number>()));
    bucket.set(utcTimestamp, (bucket.get(utcTimestamp) ?? 0) + curtailedMw);

    // Accumulate per-fuel totals for observed wind/solar split.
    const tech = (unit as { fueltech?: string }).fueltech;
    if (tech === "wind") {
      let windBucket = windTotals.get(regionId);
      if (!windBucket) windTotals.set(regionId, (windBucket = new Map<string, number>()));
      windBucket.set(utcTimestamp, (windBucket.get(utcTimestamp) ?? 0) + curtailedMw);
      windMwh[regionId] += curtailedMw;
    } else if (tech === "solar") {
      let solarBucket = solarTotals.get(regionId);
      if (!solarBucket) solarTotals.set(regionId, (solarBucket = new Map<string, number>()));
      solarBucket.set(utcTimestamp, (solarBucket.get(utcTimestamp) ?? 0) + curtailedMw);
      solarMwh[regionId] += curtailedMw;
    }
  }

  // Silent-zero guard: a CSV with `D,DISPATCH,UNIT_SOLUTION,` rows but no
  // matching `I,DISPATCH,UNIT_SOLUTION,` header means AEMO changed the
  // file format. We were about to silently drop every row; throw so the
  // loader falls back to last-good cache and the failure is visible.
  if (sawDataRow && !headers.length) {
    throw new Error(
      "AEMO CSV: data rows present but no I,DISPATCH,UNIT_SOLUTION, header line found — upstream format may have changed.",
    );
  }

  // An interval without a cut is a zero, not a gap. Averaged without it, an hour
  // with one cut interval in twelve counted as a full hour of that cut.
  const intervals = [...settlementDates].flatMap((date) => parseAemoDate(date) ?? []).sort();
  const pointsFrom = (source: Map<AemoStateId, Map<string, number>>) => Object.fromEntries(
    Object.values(REGION_CODE_TO_ID).map((stateId) => [
      stateId,
      intervals.map((utcTimestamp) => ({ utcTimestamp, mw: source.get(stateId)?.get(utcTimestamp) ?? 0 })),
    ]),
  ) as Record<AemoStateId, CurtailmentPoint[]>;

  const points = pointsFrom(totals);

  return {
    points,
    windPoints: pointsFrom(windTotals),
    solarPoints: pointsFrom(solarTotals),
    windMwhTotal: windMwh,
    solarMwhTotal: solarMwh,
  };
}

export const parseAemoIntermittentCsv = parseAemoDispatchCsv;

/** Backwards-compat helper for tests: returns just the per-state points. */
export function parseAemoDispatchCsvPoints(csv: string): Record<AemoStateId, CurtailmentPoint[]> {
  return parseAemoDispatchCsv(csv).points;
}

function unzipCsv(zipBytes: Uint8Array): string {
  const dir = mkdtempSync(join(tmpdir(), "aemo-"));
  const zipPath = join(dir, "report.zip");
  try {
    writeFileSync(zipPath, zipBytes);
    return execFileSync("unzip", ["-p", zipPath], { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function listRecentZips(html: string, limit = 30): string[] {
  const matches = Array.from(
    html.matchAll(/HREF="([^"]*PUBLIC_NEXT_DAY_DISPATCH_[^"]+\.zip)"/gi),
  ).map((m) => m[1]);
  return matches.slice(-limit).map((href) => new URL(href, DIRECTORY_URL).toString());
}

const run = async (): Promise<Record<AemoRegionId, RegionData>> => {
  const listing = await fetchText(DIRECTORY_URL);
  const urls = listRecentZips(listing, 30);
  if (!urls.length) throw new Error("AEMO directory listing returned no daily dispatch zips");

  const windPoints: Record<AemoStateId, CurtailmentPoint[]> = emptyAemoMap(() => []);
  const solarPoints: Record<AemoStateId, CurtailmentPoint[]> = emptyAemoMap(() => []);

  for (const url of urls) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const csv = unzipCsv(new Uint8Array(await res.arrayBuffer()));
    const parsed = parseAemoDispatchCsv(csv);
    for (const stateId of Object.values(REGION_CODE_TO_ID)) {
      windPoints[stateId].push(...parsed.windPoints[stateId]);
      solarPoints[stateId].push(...parsed.solarPoints[stateId]);
    }
  }

  // Silent-zero guard at the loader level: if 30 days of dispatch CSVs
  // produced no curtailment in any state or fuel, the upstream is almost
  // certainly broken (Australia curtails wind/solar somewhere on the NEM most
  // days). Throw so withFallback degrades to the last-good snapshot rather
  // than emitting flat-zero pillars.
  const anyCut = [...Object.values(windPoints), ...Object.values(solarPoints)]
    .some((points) => points.some((point) => point.mw > 0));
  if (!anyCut) {
    throw new Error(
      "AEMO: 30 days of NEMWEB dispatch CSVs produced zero curtailment across all states — upstream outage or format change. Falling back to last-good snapshot.",
    );
  }

  const out = {} as Record<AemoRegionId, RegionData>;
  const buildRegion = (stateId: AemoStateId, fuel: AemoFuel, rawPoints: CurtailmentPoint[]): RegionData => {
    const points = hourlyAverage(rawPoints);
    const regionId = `${stateId}-${fuel}` as AemoRegionId;
    return {
      regionId,
      profile: timeOfDayAverageGW(points),
      latestProfile: latestCompleteUtcDayProfileGW(points),
      totalTWh: totalTWh30d(points),
      peakGW: peakGW(points),
      lastUpdated: points.at(-1)?.utcTimestamp ?? new Date().toISOString(),
      lastSuccessAt: points.at(-1)?.utcTimestamp ?? new Date().toISOString(),
      sourceNote: `NEMWEB SEMIDISPATCHCAP direct ${fuel} curtailment (${stateId.replace("aemo-", "").toUpperCase()})`,
    };
  };

  for (const stateId of Object.values(REGION_CODE_TO_ID)) {
    out[`${stateId}-wind` as AemoRegionId] = buildRegion(stateId, "wind", windPoints[stateId]);
    out[`${stateId}-solar` as AemoRegionId] = buildRegion(stateId, "solar", solarPoints[stateId]);
  }

  return out;
};

function splitLegacyAemoCache(
  cached: Record<AemoStateId, RegionData> | Record<AemoRegionId, RegionData>,
): Record<AemoRegionId, RegionData> {
  if ("aemo-nsw-wind" in cached && "aemo-nsw-solar" in cached) {
    return cached as Record<AemoRegionId, RegionData>;
  }

  const out = {} as Record<AemoRegionId, RegionData>;
  for (const stateId of Object.values(REGION_CODE_TO_ID)) {
    const parent = (cached as Record<AemoStateId, RegionData>)[stateId];
    if (!parent) continue;
    const scale = (fuel: AemoFuel, share: number): RegionData => ({
      ...parent,
      regionId: `${stateId}-${fuel}` as AemoRegionId,
      profile: parent.profile.map((value) => value * share),
      latestProfile: parent.latestProfile ? parent.latestProfile.map((value) => value * share) : null,
      totalTWh: parent.totalTWh * share,
      peakGW: parent.peakGW * share,
      sourceNote: `NEMWEB SEMIDISPATCHCAP direct ${fuel} curtailment (${stateId.replace("aemo-", "").toUpperCase()}; split from legacy state wind+solar cache)`,
      fuelShare: undefined,
      confidenceTier: undefined,
      uncertaintyLowGW: undefined,
      uncertaintyHighGW: undefined,
    });
    out[`${stateId}-wind` as AemoRegionId] = scale("wind", parent.fuelShare?.wind ?? 0);
    out[`${stateId}-solar` as AemoRegionId] = scale("solar", parent.fuelShare?.solar ?? 0);
  }
  return out;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<AemoRegionId, RegionData> | Record<AemoStateId, RegionData>>("aemo", run, {
    regionTier: "live" as const,
    tagLive: (r) => Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, { ...v, sourceStatus: "live" as const }]),
    ) as Record<AemoRegionId, RegionData>,
    tagCached: (c) => splitLegacyAemoCache(
      Object.fromEntries(
        Object.entries(c).map(([k, v]) => [k, { ...v, sourceStatus: "cached" as const }]),
      ) as Record<AemoStateId, RegionData> | Record<AemoRegionId, RegionData>,
    ),
  })
    .then((data) => process.stdout.write(JSON.stringify(splitLegacyAemoCache(data))))
    .catch((err) => {
      console.error("aemo loader failed", err);
      process.exit(1);
    });
}
