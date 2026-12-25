/**
 * Output of Denmark's wind and solar plants, by price area. How much more they could
 * have made is not published, so the four rows carry output and no waste.
 *
 * The grid operator Energinet used to stop up to 1,000 GWh of wind a year to spare the
 * German grid. In the second half of 2023, after a change of rules, it was 0 to 10
 * (https://via.ritzau.dk/pressemeddelelse/13771855/slut-med-stoppede-vindmoller-i-blaesevejr?publisherId=10304728&lang=da).
 * No later figure was found, and no count of what owners stop because of the price.
 *
 * Replaces output × 4%, a rate without a source (December 2026).
 */
import { pathToFileURL } from "node:url";
import { fetchText } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";

const API = "https://api.energidataservice.dk/dataset/ProductionConsumptionSettlement";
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

/** Hourly output for each price area and fuel, by region id, oldest hour first. */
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
      (series[`${area}-${fuel}`] ??= []).push({ utcTimestamp, mw: Math.max(0, mwh) });
    }
  }
  for (const points of Object.values(series)) {
    points.sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
  }
  return series;
}

export function buildDenmarkOutput(series: Record<string, CurtailmentPoint[]>, now: Date): Record<string, RegionData> {
  const regions: Record<string, RegionData> = {};
  for (const [priceArea, area] of Object.entries(AREAS)) {
    for (const fuel of FUELS) {
      const regionId = `${area}-${fuel}`;
      const points = thirtyDayWindow(series[regionId] ?? [], `Energinet ${priceArea} ${fuel}`);
      const stopped = relayFreshness(points.at(-1)?.utcTimestamp, now, STALE_AFTER_DAYS) === "degraded";
      regions[regionId] = {
        ...unpublishedGenerationRegion(
          regionId,
          fuel,
          points,
          `Energinet: hourly ${fuel} output in the price area ${priceArea}. Waste unpublished: no count of cuts since 2023 was found.`,
        ),
        // The newest hour is ten days old even when the fetch worked, so it does not say how old the record is.
        ...(stopped ? { sourceStatus: "degraded" as const } : { lastSuccessAt: now.toISOString() }),
      };
    }
  }
  return regions;
}

const run = async (): Promise<Record<string, RegionData>> => {
  const now = new Date();
  const params = new URLSearchParams({
    start: new Date(now.getTime() - REQUEST_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 16),
    end: now.toISOString().slice(0, 16),
  });
  return buildDenmarkOutput(parseEnerginetPayload(await fetchText(`${API}?${params.toString()}`)), now);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>("denmark-output", run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("denmark-output loader failed", err);
      process.exit(1);
    });
}
