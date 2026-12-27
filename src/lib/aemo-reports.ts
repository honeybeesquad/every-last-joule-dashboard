import { constants, inflateRawSync } from "node:zlib";
import { mapWithConcurrency } from "./concurrency.js";
import { hourlyAverage } from "./csv.js";
import { fetchBytes, fetchText } from "./fetch.js";
import { MIN_WINDOW_HOURS, timeOfDayAverageGW, totalTWh30d } from "./profile.js";
import type { CurtailmentPoint, RegionData } from "./types.js";

/**
 * AEMO's daily dispatch reports. For every wind and solar farm that AEMO
 * dispatches in eastern Australia, and for every five minutes, they hold what the
 * farm could have made and what AEMO told it to make. src/data/aemo.json.ts adds
 * the farms up by state, and src/data/aemo-per-plant.json.ts shows ten by themselves.
 */
const DIRECTORY_URL = "https://nemweb.com.au/Reports/Current/Next_Day_Dispatch/";
const DOWNLOADS_AT_ONCE = 3;
/** A report is 8 MB. */
const DOWNLOAD_TIMEOUT_MS = 60_000;
/** Compressed bytes to unpack first. The table of the farms ended after 4.1 MB in December 2026. */
const FIRST_PART_BYTES = 5 * 1024 * 1024;

export const DISPATCH_INTERVAL_HOURS = 5 / 60;
/** A day's report comes at a quarter past four the next morning, when its last interval is minutes old. */
export const STALE_AFTER_DAYS = 3;

/**
 * The newest reports in the directory's listing, oldest first, one for each day.
 * AEMO sometimes issues a day again, as it did for 28 October 2026. The later
 * file then counts, and only that one.
 */
export function newestReports(listing: string, days = 30): string[] {
  const byDay = new Map<string, string>();
  for (const [, href, day] of listing.matchAll(/HREF="([^"]*PUBLIC_NEXT_DAY_DISPATCH_(\d{8})_[^"]+\.zip)"/gi)) {
    const url = new URL(href, DIRECTORY_URL).href;
    if (url > (byDay.get(day) ?? "")) byDay.set(day, url);
  }
  return [...byDay.keys()].sort().slice(-days).flatMap((day) => byDay.get(day) ?? []);
}

/**
 * The UNIT_SOLUTION table of a report. The ZIP holds one CSV of 128 MB with four
 * tables. This is the first of them, so the other 89 MB need not be unpacked.
 */
export function unitSolutionTable(zip: Uint8Array, firstPart = FIRST_PART_BYTES): string {
  const file = Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength);
  if (file.length < 30 || file.readUInt32LE(0) !== 0x04034b50 || file.readUInt16LE(8) !== 8) {
    throw new Error("AEMO report: not a ZIP with a deflated file");
  }
  const packed = file.subarray(30 + file.readUInt16LE(26) + file.readUInt16LE(28));
  for (let size = firstPart; ; size *= 2) {
    const text = inflateRawSync(packed.subarray(0, size), { finishFlush: constants.Z_SYNC_FLUSH }).toString("latin1");
    const start = text.indexOf("I,DISPATCH,UNIT_SOLUTION,");
    // The next table starts with an I line, and the file ends with a C line.
    const end = start < 0 ? -1 : text.slice(start).search(/\n[IC],/);
    if (end >= 0) return text.slice(start, start + end);
    if (size >= packed.length) throw new Error("AEMO report: no whole UNIT_SOLUTION table in it");
  }
}

/** One farm in one five-minute interval. */
export interface FarmInterval {
  /** AEMO's identifier of the farm. */
  duid: string;
  /** Start of the interval. */
  utcTimestamp: string;
  /** MW that AEMO dispatched. */
  outputMw: number;
  /** MW that the farm could have made on top of that, had AEMO not capped it. */
  cutMw: number;
}

/** SETTLEMENTDATE is the end of the interval in market time, which is UTC+10 all year. */
function intervalStart(settlementDate: string): string {
  const match = settlementDate.match(/^"?(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})"?$/);
  if (!match) throw new Error(`AEMO report: unknown time ${settlementDate}`);
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 10, minute - 5, second)).toISOString();
}

/**
 * The rows of the UNIT_SOLUTION table for the farms that `wants` accepts. A cut is
 * the forecast that AEMO dispatches by (UIGF, else the availability) less the
 * dispatched output, in the intervals in which AEMO capped the farm. If AEMO
 * intervened in the market, a farm has two rows for an interval, and the run with
 * the higher number is the one that it followed.
 */
export function farmIntervals(table: string, wants: (duid: string) => boolean): FarmInterval[] {
  const rows = new Map<string, FarmInterval & { run: number }>();
  const starts = new Map<string, string>();
  let columns: string[] = [];
  const column = (name: string) => {
    const index = columns.indexOf(name);
    if (index < 0) throw new Error(`AEMO report: no column ${name} in UNIT_SOLUTION`);
    return index;
  };
  let [endedAt, duidAt, clearedAt, availabilityAt, forecastAt, cappedAt, runAt] = new Array<number>(7).fill(-1);

  for (const line of table.split(/\r?\n/)) {
    if (line.startsWith("I,DISPATCH,UNIT_SOLUTION,")) {
      columns = line.split(",");
      [endedAt, duidAt, clearedAt, availabilityAt, forecastAt, cappedAt] =
        ["SETTLEMENTDATE", "DUID", "TOTALCLEARED", "AVAILABILITY", "UIGF", "SEMIDISPATCHCAP"].map(column);
      runAt = columns.indexOf("INTERVENTION");
    }
    if (!line.startsWith("D,DISPATCH,UNIT_SOLUTION,")) continue;
    if (!columns.length) {
      throw new Error("AEMO report: rows of UNIT_SOLUTION without the I line that names their columns");
    }
    // Two rows in three are of other plants, so look before splitting all 73 cells.
    const duid = line.split(",", duidAt + 1)[duidAt].replaceAll('"', "");
    if (!wants(duid)) continue;

    const cells = line.split(",");
    const mw = (index: number) => Number(cells[index]) || 0;
    const key = `${cells[endedAt]} ${duid}`;
    const run = mw(runAt);
    if (run < (rows.get(key)?.run ?? 0)) continue;
    let utcTimestamp = starts.get(cells[endedAt]);
    if (!utcTimestamp) starts.set(cells[endedAt], (utcTimestamp = intervalStart(cells[endedAt])));
    const outputMw = Math.max(0, mw(clearedAt));
    const possibleMw = mw(forecastAt) > 0 ? mw(forecastAt) : mw(availabilityAt);
    const cutMw = mw(cappedAt) === 1 ? Math.max(0, possibleMw - outputMw) : 0;
    rows.set(key, { duid, utcTimestamp, outputMw, cutMw, run });
  }
  return [...rows.values()];
}

/** What `parse` makes of the UNIT_SOLUTION table of each of the last 30 reports, oldest first. */
export async function readNewestReports<T>(parse: (table: string) => T): Promise<T[]> {
  const urls = newestReports(await fetchText(DIRECTORY_URL));
  if (urls.length * 24 < MIN_WINDOW_HOURS) {
    throw new Error(`AEMO lists ${urls.length} daily dispatch reports, too few for a 30-day total`);
  }
  return mapWithConcurrency(urls, DOWNLOADS_AT_ONCE, async (url) =>
    parse(unitSolutionTable(await fetchBytes(url, { timeoutMs: DOWNLOAD_TIMEOUT_MS }))),
  );
}

/**
 * The output fields of a row, from the dispatched output of the farms whose loss it
 * shows. AEMO counts the two apart, so the share lost is an observation. A row whose
 * farms made nothing gets none of the fields.
 */
export function measuredOutput(points: CurtailmentPoint[]): Partial<RegionData> {
  const generationTotalTWh = totalTWh30d(points);
  if (!(generationTotalTWh > 0)) return {};
  return {
    generationProfile: timeOfDayAverageGW(hourlyAverage(points)),
    generationTotalTWh,
    generationBasis: "measured-independent",
  };
}
