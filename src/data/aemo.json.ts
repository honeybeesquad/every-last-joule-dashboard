import { pathToFileURL } from "node:url";
import { DISPATCH_INTERVAL_HOURS, farmIntervals, measuredOutput, readNewestReports, STALE_AFTER_DAYS } from "../lib/aemo-reports.js";
import { hourlyAverage } from "../lib/csv.js";
import { relayFreshness } from "../lib/freshness.js";
import { latestCompleteUtcDayProfileGW, peakGW, timeOfDayAverageGW, totalTWh30d } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { AEMO_UNIT_MAP, PER_PLANT_DUIDS } from "./aemo-unit-map.js";

type AemoStateId = "aemo-nsw" | "aemo-vic" | "aemo-qld" | "aemo-sa" | "aemo-tas";
type AemoFuel = "wind" | "solar";
type AemoRegionId = `${AemoStateId}-${AemoFuel}`;

const REGION_CODE_TO_ID = {
  NSW1: "aemo-nsw",
  VIC1: "aemo-vic",
  QLD1: "aemo-qld",
  SA1: "aemo-sa",
  TAS1: "aemo-tas",
} as const satisfies Record<string, AemoStateId>;

const REGION_IDS = Object.values(REGION_CODE_TO_ID).flatMap((stateId) => [`${stateId}-wind`, `${stateId}-solar`] as const);

/** What the farms of one row lost and made. Each series has a point for every interval, zero where there was nothing. */
export interface FarmSeries {
  /** MW that AEMO held back. */
  cut: CurtailmentPoint[];
  /** MW that AEMO dispatched. */
  output: CurtailmentPoint[];
}

/**
 * The row that a farm counts towards. The farms that aemo-per-plant.json.ts shows
 * as rows of their own count towards none here, or the headline total would hold
 * them twice.
 */
function rowOf(duid: string): AemoRegionId | undefined {
  if (PER_PLANT_DUIDS.has(duid) || !Object.hasOwn(AEMO_UNIT_MAP, duid)) return undefined;
  const { region, fueltech } = AEMO_UNIT_MAP[duid as keyof typeof AEMO_UNIT_MAP];
  return `${REGION_CODE_TO_ID[region]}-${fueltech}`;
}

/** The loss and the output of each state's wind and solar farms in one daily report. */
export function parseAemoDispatchCsv(csv: string): Record<AemoRegionId, FarmSeries> {
  const sums = new Map<string, { cut: number; output: number }>();
  const intervals = new Set<string>();
  for (const { duid, utcTimestamp, cutMw, outputMw } of farmIntervals(csv, (duid) => rowOf(duid) !== undefined)) {
    intervals.add(utcTimestamp);
    const key = `${rowOf(duid)} ${utcTimestamp}`;
    const sum = sums.get(key);
    if (sum) {
      sum.cut += cutMw;
      sum.output += outputMw;
    } else {
      sums.set(key, { cut: cutMw, output: outputMw });
    }
  }

  // An interval without a cut is a zero, not a gap. Averaged without it, an hour
  // with one cut interval in twelve counted as a full hour of that cut.
  const times = [...intervals].sort();
  const series = (regionId: AemoRegionId, of: keyof FarmSeries): CurtailmentPoint[] =>
    times.map((utcTimestamp) => ({
      utcTimestamp,
      mw: sums.get(`${regionId} ${utcTimestamp}`)?.[of] ?? 0,
      intervalHours: DISPATCH_INTERVAL_HOURS,
    }));
  return Object.fromEntries(
    REGION_IDS.map((regionId) => [regionId, { cut: series(regionId, "cut"), output: series(regionId, "output") }]),
  ) as Record<AemoRegionId, FarmSeries>;
}

/** A state's row from its farms' series over the 30 days. */
export function stateRegion(regionId: AemoRegionId, { cut, output }: FarmSeries, now = new Date()): RegionData {
  const [, state, fuel] = regionId.split("-");
  const hourly = hourlyAverage(cut);
  return {
    regionId,
    profile: timeOfDayAverageGW(hourly),
    latestProfile: latestCompleteUtcDayProfileGW(hourly),
    totalTWh: totalTWh30d(cut),
    peakGW: peakGW(hourly),
    ...measuredOutput(output),
    lastUpdated: hourly.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    lastSuccessAt: hourly.at(-1)?.utcTimestamp ?? new Date().toISOString(),
    sourceStatus: relayFreshness(hourly.at(-1)?.utcTimestamp, now, STALE_AFTER_DAYS),
    sourceNote: `NEMWEB SEMIDISPATCHCAP direct ${fuel} curtailment (${state.toUpperCase()})`,
  };
}

const run = async (): Promise<Record<AemoRegionId, RegionData>> => {
  const days = await readNewestReports(parseAemoDispatchCsv);
  const regions = REGION_IDS.map((regionId) =>
    stateRegion(regionId, {
      cut: days.flatMap((day) => day[regionId].cut),
      output: days.flatMap((day) => day[regionId].output),
    }),
  );

  // Silent-zero guard at the loader level: if 30 days of dispatch CSVs
  // produced no curtailment in any state or fuel, the upstream is almost
  // certainly broken (Australia curtails wind/solar somewhere on the NEM most
  // days). Throw so withFallback degrades to the last-good snapshot rather
  // than emitting flat-zero pillars.
  if (!regions.some((region) => region.totalTWh > 0)) {
    throw new Error(
      "AEMO: 30 days of NEMWEB dispatch CSVs produced zero curtailment across all states — upstream outage or format change. Falling back to last-good snapshot.",
    );
  }
  return Object.fromEntries(regions.map((region) => [region.regionId, region])) as Record<AemoRegionId, RegionData>;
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
