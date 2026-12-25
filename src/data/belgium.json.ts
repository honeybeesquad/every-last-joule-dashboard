import { pathToFileURL } from "node:url";
import { hourlyAverage, parseDelimitedRows } from "../lib/csv.js";
import { fetchText } from "../lib/fetch.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { regionFromSeries } from "../lib/waste-status.js";

const DATASETS_URL = "https://opendata.elia.be/api/explore/v2.1/catalog/datasets";
const CURTAILMENT_RATE = 0.02;
const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];

/**
 * Elia's historical sets, which gain a day's measurements the next day. Their
 * real-time twins (ods086 for wind, ods210 for solar) start today and run on
 * into the forecast.
 */
const FEEDS: Record<Fuel, { dataset: string; measured: string; where: string; output: string }> = {
  wind: { dataset: "ods031", measured: "measured", where: "", output: "measured wind output" },
  // From 26 October 2026, in place of ods032 and ods087. Each area has a row for
  // the plants on Elia's grid, one for those on the distribution grids and their total.
  solar: {
    dataset: "ods209",
    measured: "measured_upscaled",
    where: " and gridconnectiontype='Total'",
    output: "solar output, scaled up from metered plants,",
  },
};
const REQUEST_DAYS = 45;
const STALE_AFTER_DAYS = 4;

/**
 * Rows that count each plant once. Wind has a row per region and grid. Solar has
 * one per province, and may have the sums for the country and the regions too.
 */
function withoutOverlap(fuel: Fuel, rows: Array<Record<string, string>>): Array<Record<string, string>> {
  if (fuel === "wind") return rows;
  const country = rows.filter((row) => row.region === "Belgium");
  return country.length > 0 ? country : rows.filter((row) => row.region !== "Flanders" && row.region !== "Wallonia");
}

/** National output × 2% for each quarter hour that has a measurement in every row, oldest first. */
export function parseEliaCsv(fuel: Fuel, csv: string): CurtailmentPoint[] {
  const { dataset, measured } = FEEDS[fuel];
  const rows = parseDelimitedRows(csv, ";");
  for (const column of ["datetime", "region", measured]) {
    if (rows.length > 0 && !(column in rows[0])) {
      throw new Error(`Elia ${dataset}: no ${column} column in ${Object.keys(rows[0]).join(";")}`);
    }
  }
  const quarterHours = new Map<string, number>();
  for (const row of withoutOverlap(fuel, rows)) {
    const utcTimestamp = new Date(row.datetime).toISOString();
    const mw = row[measured] === "" ? NaN : Math.max(0, Number(row[measured]));
    quarterHours.set(utcTimestamp, (quarterHours.get(utcTimestamp) ?? 0) + mw * CURTAILMENT_RATE);
  }
  return [...quarterHours]
    .filter(([, mw]) => !Number.isNaN(mw))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([utcTimestamp, mw]) => ({ utcTimestamp, mw }));
}

export function buildBelgiumRegion(fuel: Fuel, points: CurtailmentPoint[], now: Date): RegionData {
  return regionFromSeries(
    `belgium-${fuel}`,
    thirtyDayWindow(hourlyAverage(points), `Elia ${fuel}`),
    `Elia's ${FEEDS[fuel].output} × 2% curtailment proxy (an assumed rate, not a measured volume)`,
    { now, staleAfterDays: STALE_AFTER_DAYS },
  );
}

const run = async (): Promise<Record<string, RegionData>> => {
  const now = new Date();
  const firstDay = new Date(now.getTime() - REQUEST_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const regions = await Promise.all(FUELS.map(async (fuel) => {
    const { dataset, where } = FEEDS[fuel];
    const params = new URLSearchParams({ delimiter: ";", where: `datetime >= date'${firstDay}'${where}` });
    const csv = await fetchText(`${DATASETS_URL}/${dataset}/exports/csv?${params.toString()}`, { timeoutMs: 60000 });
    return buildBelgiumRegion(fuel, parseEliaCsv(fuel, csv), now);
  }));
  return Object.fromEntries(regions.map((region) => [region.regionId, region]));
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>("belgium", run, { regionTier: "live" as const })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("belgium loader failed", err);
      process.exit(1);
    });
}
