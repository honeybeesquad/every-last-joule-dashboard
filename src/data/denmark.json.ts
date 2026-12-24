import { pathToFileURL } from "node:url";
import { fetchText } from "../lib/fetch.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { splitRegion } from "../lib/split-region.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { regionFromSeries } from "../lib/waste-status.js";

const API = "https://api.energidataservice.dk/dataset/ProductionConsumptionSettlement";
const CURTAILMENT_RATE = 0.04;
/** Energinet publishes an hour about ten days later, so the request reaches back further than 30 days. */
const REQUEST_DAYS = 60;
/** Twice the usual delay. A feed that is later than this has stopped. */
const STALE_AFTER_DAYS = 21;

const AREAS: Record<string, string> = { DK1: "denmark-west", DK2: "denmark-east" };
const FUEL_COLUMNS: Record<"wind" | "solar", string[]> = {
  wind: [
    "OffshoreWindLt100MW_MWh",
    "OffshoreWindGe100MW_MWh",
    "OnshoreWindLt50kW_MWh",
    "OnshoreWindGe50kW_MWh",
  ],
  solar: [
    "SolarPowerLt10kW_MWh",
    "SolarPowerGe10Lt40kW_MWh",
    "SolarPowerGe40kW_MWh",
    "SolarPowerSelfConMWh",
  ],
};
const FUELS = ["wind", "solar"] as const;

interface EnerginetResponse {
  records?: Array<Record<string, string | number | null>>;
}

/** Hourly output × 4% for each price area and fuel, by region id, oldest hour first. */
export function parseEnerginetPayload(payload: string): Record<string, CurtailmentPoint[]> {
  const { records = [] } = JSON.parse(payload) as EnerginetResponse;
  const series: Record<string, CurtailmentPoint[]> = {};
  for (const row of records) {
    const area = AREAS[String(row.PriceArea)];
    if (!area || !row.HourUTC) continue;
    const utcTimestamp = new Date(`${row.HourUTC}Z`).toISOString();
    for (const fuel of FUELS) {
      const mwh = FUEL_COLUMNS[fuel].reduce((sum, column) => {
        // A renamed column must not read as a zero.
        if (!(column in row)) throw new Error(`Energinet: no ${column} column`);
        return sum + (Number(row[column]) || 0);
      }, 0);
      (series[`${area}-${fuel}`] ??= []).push({ utcTimestamp, mw: Math.max(0, mwh) * CURTAILMENT_RATE });
    }
  }
  for (const points of Object.values(series)) {
    points.sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
  }
  return series;
}

export function buildDenmarkRegions(
  series: Record<string, CurtailmentPoint[]>,
  now: Date,
): Record<string, RegionData> {
  const regions: Record<string, RegionData> = {};
  for (const [priceArea, area] of Object.entries(AREAS)) {
    for (const fuel of FUELS) {
      const regionId = `${area}-${fuel}`;
      regions[regionId] = regionFromSeries(
        regionId,
        thirtyDayWindow(series[regionId] ?? [], `Energinet ${priceArea} ${fuel}`),
        `Energinet ${priceArea} ${fuel} output × 4% curtailment proxy (an assumed rate, not a measured volume)`,
        { now, staleAfterDays: STALE_AFTER_DAYS },
      );
    }
  }
  return regions;
}

/**
 * Snapshots written before 25 December 2026 hold one national record, which the
 * pages divided 75/25 between DK1 and DK2. Divide such a copy the same way.
 */
export function fromNationalSnapshot(
  cached: Record<string, RegionData> | RegionData,
): Record<string, RegionData> {
  if (!Array.isArray(cached.profile)) return cached as Record<string, RegionData>;
  const { fuelShare = { wind: 0.7, solar: 0.3 }, ...national } = cached as RegionData;
  const areaShare: Record<string, number> = { DK1: 0.75, DK2: 0.25 };
  return Object.fromEntries(
    Object.entries(AREAS).flatMap(([priceArea, area]) => FUELS.map((fuel) => {
      const id = `${area}-${fuel}`;
      return [id, splitRegion(national, id, areaShare[priceArea] * (fuelShare[fuel] ?? 0), `share of ${priceArea} ${fuel} assumed`)];
    })),
  );
}

const run = async (): Promise<Record<string, RegionData>> => {
  const now = new Date();
  const params = new URLSearchParams({
    start: new Date(now.getTime() - REQUEST_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 16),
    end: now.toISOString().slice(0, 16),
  });
  return buildDenmarkRegions(parseEnerginetPayload(await fetchText(`${API}?${params.toString()}`)), now);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>("denmark", run, {
    regionTier: "live" as const,
    tagCached: fromNationalSnapshot,
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("denmark loader failed", err);
      process.exit(1);
    });
}
