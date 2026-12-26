/**
 * Output of the wind and solar farms on Western Australia's south-western grid (SWIS),
 * every five minutes, from the market operator AEMO. How much they are told to turn down,
 * or turn down because of the price, is not published, so both rows carry output and no
 * waste. AEMO's dispatch files, in the folders beside this one, have the limits on each
 * farm: a count would have to come from them.
 *
 * Replaces output × 8%, a share that no document has (December 2026).
 */
import { pathToFileURL } from "node:url";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { hourlyAverage } from "../lib/csv.js";
import { fetchBytes, fetchText } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unzipFiles } from "../lib/unzip.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";

/** A zip for each day, a day or two later: FacilityScada_20260424.zip, with one JSON file. */
const DIRECTORY_URL = "https://data.wa.aemo.com.au/public/market-data/wemde/facilityScada/previous/";
/** Twice the usual delay. A feed that is later than this has stopped. */
const STALE_AFTER_DAYS = 4;

const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];

/** AEMO ends the code of a wind farm in WF and a number, and that of a solar farm in PV and a number. Merredin's is the exception. */
function fuelOf(code: string): Fuel | null {
  if (/WF\d*$/.test(code)) return "wind";
  return /_PV\d+$/.test(code) || code === "NAMKKN_MERR_SG1" ? "solar" : null;
}

interface FacilityScada {
  data?: {
    facilityScadaDispatchIntervals?: Array<{
      /** Start of the five minutes, in Perth's time: 2026-04-24T08:00:00+08:00. */
      dispatchInterval: string;
      code: string;
      /** MWh in the five minutes. */
      quantity: number;
    }>;
  };
}

/** The output of all wind farms, and of all solar farms, in every five minutes that the file covers. */
export function parseFacilityScada(json: string): Record<Fuel, CurtailmentPoint[]> {
  const intervals = (JSON.parse(json) as FacilityScada).data?.facilityScadaDispatchIntervals ?? [];
  const mwByStart = new Map<string, Record<Fuel, number>>();
  for (const { dispatchInterval, code, quantity } of intervals) {
    // Any plant opens the interval, so that a night without a solar farm in the file is a zero and not a gap.
    const mw = mwByStart.get(dispatchInterval) ?? { wind: 0, solar: 0 };
    mwByStart.set(dispatchInterval, mw);
    const fuel = fuelOf(code);
    if (fuel) mw[fuel] += Math.max(0, Number(quantity) || 0) * 12;
  }
  const output = (fuel: Fuel) =>
    [...mwByStart].map(([start, mw]) => ({ utcTimestamp: new Date(start).toISOString(), mw: mw[fuel] }));
  return { wind: output("wind"), solar: output("solar") };
}

/** The whole grid is never a day without wind, or without sun. A file that says so has new codes or columns, and is a gap. */
const hasOutput = (day: readonly CurtailmentPoint[]) => day.some(({ mw }) => mw > 0);

/** `days` has the points of each daily file. */
export function buildWaSwisOutput(days: readonly Record<Fuel, CurtailmentPoint[]>[], now: Date): Record<string, RegionData> {
  return Object.fromEntries(FUELS.map((fuel) => {
    const regionId = `wa-swis-${fuel}`;
    const points = thirtyDayWindow(hourlyAverage(days.map((day) => day[fuel]).filter(hasOutput).flat()), `AEMO WEM ${fuel}`);
    const stopped = relayFreshness(points.at(-1)!.utcTimestamp, now, STALE_AFTER_DAYS) === "degraded";
    return [regionId, {
      ...unpublishedGenerationRegion(
        regionId,
        fuel,
        points,
        `AEMO, WEM Facility SCADA: ${fuel} output of Western Australia's south-western grid (SWIS), every five minutes. ` +
          "Waste unpublished: no count of what is turned down there was found.",
      ),
      // The newest hour is a day or two old even when the fetch worked, so it does not say how old the record is.
      ...(stopped ? { sourceStatus: "degraded" as const } : { lastSuccessAt: now.toISOString() }),
    }];
  }));
}

const run = async (): Promise<Record<string, RegionData>> => {
  const listing = await fetchText(DIRECTORY_URL);
  const zips = [...listing.matchAll(/href="([^"]*FacilityScada_\d{8}\.zip)"/gi)].map(([, href]) => new URL(href, DIRECTORY_URL).href);
  const days = await mapWithConcurrency(zips.sort().slice(-31), 6, async (url) => {
    try {
      const files = unzipFiles(await fetchBytes(url), (name) => name.endsWith(".json"));
      return parseFacilityScada([...files.values()][0].toString("utf8"));
    } catch (err) {
      console.warn(`AEMO WEM: ${url} skipped: ${(err as Error).message}`);
      return { wind: [], solar: [] };
    }
  });
  return buildWaSwisOutput(days, new Date());
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>("wa-swis-output", run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("wa-swis-output loader failed", err);
      process.exit(1);
    });
}
