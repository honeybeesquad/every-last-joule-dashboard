import { pathToFileURL } from "url";
import { acerNote, atTodaysRate, fetchEntsoeZone, noteWithRate, type EntsoeMultiZoneSpec } from "../lib/entsoe.js";
import { abortInflightFetches } from "../lib/fetch.js";
import { UNKNOWN_TIME } from "../lib/freshness.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { softStopMs } from "../lib/loader-deadline.js";
import { withFallback, type LoaderBudget } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { unpublishedEmptyRegion } from "../lib/waste-status.js";

/**
 * Norway's five bidding zones: the hydro of each, and the wind of all but NO5.
 *
 * How much water the hydro plants spill is not published by zone, year or month, so their
 * rows show the output only. Until 26 December 2026 they counted 1.5% to 8% of it as lost,
 * shares that no document has. NO5 had no output at all: it was asked for under a code
 * that does not exist, which ENTSO-E answers as it does a zone without data.
 */
const ZONES = [
  { id: "norway-no1", domain: "10YNO-1--------2", place: "NO1, Oslo and the south-east" },
  { id: "norway-no2", domain: "10YNO-2--------T", place: "NO2, Kristiansand and the south-west" },
  { id: "norway-no3", domain: "10YNO-3--------J", place: "NO3, Trondheim and the middle" },
  { id: "norway-no4", domain: "10YNO-4--------9", place: "NO4, Tromsø and the north" },
  { id: "norway-no5", domain: "10Y1001A1001A48H", place: "NO5, Bergen and the west" },
];

/** The wind of every zone: ACER's figure for the country, the only one published. */
const WIND_RATE = 0.0012;

const ROWS: readonly EntsoeMultiZoneSpec[] = ZONES.flatMap(({ id, domain, place }): EntsoeMultiZoneSpec[] => {
  const hasWindRow = id !== "norway-no5";
  const hydro: EntsoeMultiZoneSpec = {
    id: hasWindRow ? `${id}-hydro` : id,
    domain,
    // Run-of-river and reservoirs, which ENTSO-E publishes apart.
    technologies: [{ psrType: "B11", fuel: "hydro", rate: 0 }, { psrType: "B12", fuel: "hydro", rate: 0 }],
    sourceNote: `ENTSO-E hydro output of ${place}. No figure for the water that its turbines could have used is published. The regulator NVE puts all water that goes past the country's turbines, in floods and for minimum flows, at about 14 TWh a year (report 29/2013, mean of 1981 to 2010), without a split by zone.`,
    wasteStatus: "unpublished",
  };
  const wind: EntsoeMultiZoneSpec = {
    id: `${id}-wind`,
    domain,
    technologies: [{ psrType: "B19", fuel: "wind", rate: WIND_RATE }],
    sourceNote: acerNote("Norway"),
  };
  return hasWindRow ? [hydro, wind] : [hydro];
});

/** An earlier build's records at today's rates. A hydro row without a record of its output is a marker, without a time: nothing was fetched. */
function asOfToday(records: Readonly<Record<string, RegionData>>): Record<string, RegionData> {
  const out: Record<string, RegionData> = {};
  for (const row of ROWS) {
    const sourceNote = noteWithRate(row);
    const record = records[row.id];
    if (row.wasteStatus === "unpublished" && !record?.generationTotalTWh) {
      out[row.id] = { ...unpublishedEmptyRegion(row.id, sourceNote, UNKNOWN_TIME), sourceStatus: "degraded" };
    } else if (record) {
      out[row.id] = atTodaysRate(record, { rate: row.technologies[0].rate, sourceNote, wasteStatus: row.wasteStatus });
    }
  }
  return out;
}

async function tryRow(row: EntsoeMultiZoneSpec): Promise<RegionData | undefined> {
  try {
    return await fetchEntsoeZone(row);
  } catch (err) {
    console.warn(`Norway: ${(err as Error).message}`);
    return undefined;
  }
}

export async function buildNorwayData(
  budget: LoaderBudget = { deadlineMs: 0, startedAt: Date.now() },
): Promise<Record<string, RegionData>> {
  // Past its deadline withFallback throws away the rows that did answer, so stop before it.
  const stopAfterMs = softStopMs(budget.deadlineMs);
  const stopTimer = stopAfterMs > 0
    ? setTimeout(
        () => abortInflightFetches(`norway stopped at its ${stopAfterMs / 1000}s budget`),
        budget.startedAt + stopAfterMs - Date.now(),
      )
    : undefined;
  try {
    // All rows at once: an answer can take a minute, and the loader has three.
    const first = await Promise.all(ROWS.map(tryRow));
    if (!first.some(Boolean)) throw new Error("ENTSO-E answered for no zone of Norway");
    const fresh = await Promise.all(ROWS.map((row, i) => first[i] ?? tryRow(row)));

    const earlier = asOfToday(readLastGood("norway"));
    return Object.fromEntries(ROWS.map((row, i) =>
      [row.id, fresh[i] ?? keepLastGood("norway", row.id, earlier, "got no answer from ENTSO-E", new Date())]));
  } finally {
    clearTimeout(stopTimer);
  }
}

export function loadNorway(): Promise<Record<string, RegionData>> {
  return withFallback<Record<string, RegionData>>("norway", buildNorwayData, { regionTier: "live", tagCached: asOfToday });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  loadNorway()
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("norway loader failed", err);
      process.exit(1);
    });
}
