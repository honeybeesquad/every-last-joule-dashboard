/**
 * What the wind and solar farms of Texas made each hour, and what they could have
 * made, as ERCOT publishes it: reports NP4-732-CD (wind) and NP4-737-CD (solar).
 * There is a new file every hour, with the last 48 hours in it, and each goes away
 * after a week. `scripts/capture/ercot.ts` keeps the hours in ERCOT_DIR.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { fetchBytes, fetchJSON, type FetchJSONOptions } from "./fetch.js";
import { unzipFiles } from "./unzip.js";
import { zonedDayStartMs } from "./zoned-days.js";

export const ERCOT_DIR = join("data", "historical", "ercot-hsl");
const TIME_ZONE = "America/Chicago";
const HOUR_MS = 3_600_000;

/** ERCOT's numbers for the two reports on its public file list. */
export const REPORTS = { wind: 13028, solar: 13483 } as const;
type Fuel = keyof typeof REPORTS;

const COLUMNS = ["wind_gen", "wind_hsl", "solar_gen", "solar_hsl"] as const;
const HEADER = ["utc_hour", ...COLUMNS].join(",");

/** One UTC hour, e.g. "2026-12-26T19", and its values in MW. A value that is not published is "". */
export type Hours = Map<string, Record<(typeof COLUMNS)[number], string>>;

const blank = () => Object.fromEntries(COLUMNS.map((column) => [column, ""])) as Record<(typeof COLUMNS)[number], string>;

/**
 * The UTC hour of a line. `hourEnding` counts the hours by the clock on the wall,
 * 1 to 24, so on the day the clocks go back 2 comes twice, the second time with
 * the flag "Y". On the day they go forward there is no 3.
 */
export function utcHour(deliveryDate: string, hourEnding: string, dstFlag: string): string {
  const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(deliveryDate);
  const hour = Number(hourEnding);
  if (!date || !Number.isInteger(hour) || hour < 1 || hour > 24) throw new Error(`ercot: ${deliveryDate} ${hourEnding} is not an hour`);
  const day = `${date[3]}-${date[1]}-${date[2]}`;
  const start = zonedDayStartMs(day, TIME_ZONE);
  const nextStart = zonedDayStartMs(new Date(Date.parse(`${day}T12:00:00Z`) + 24 * HOUR_MS).toISOString().slice(0, 10), TIME_ZONE);
  const shift = (nextStart - start) / HOUR_MS - 24;
  const passed = hour - 1 + (shift !== 0 && (hour > 2 || dstFlag === "Y") ? shift : 0);
  return new Date(start + passed * HOUR_MS).toISOString().slice(0, 13);
}

/** The hours of one file that have a value for what was made. Those ahead have only forecasts. */
export function parseReport(text: string, fuel: Fuel): Hours {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const names = header.split(",");
  const [date, hour, gen, hsl, flag] = ["DELIVERY_DATE", "HOUR_ENDING", "SYSTEM_WIDE_GEN", "SYSTEM_WIDE_HSL", "DSTFlag"].map((name) => {
    const at = names.indexOf(name);
    if (at < 0) throw new Error(`ercot: the ${fuel} file has no column ${name}`);
    return at;
  });
  const hours: Hours = new Map();
  for (const line of lines) {
    const cells = line.split(",");
    if (cells[gen] === "" && cells[hsl] === "") continue;
    for (const value of [cells[gen], cells[hsl]]) {
      if (value !== "" && !Number.isFinite(Number(value))) throw new Error(`ercot: ${value} is not a power (${line.slice(0, 60)})`);
    }
    hours.set(utcHour(cells[date], cells[hour], cells[flag]), { ...blank(), [`${fuel}_gen`]: cells[gen], [`${fuel}_hsl`]: cells[hsl] });
  }
  if (hours.size === 0) throw new Error(`ercot: the ${fuel} file has no hour with an output`);
  return hours;
}

/** Several captures as one, value by value. A later argument wins, and a blank never does. */
export function mergeHours(...captures: Hours[]): Hours {
  const merged: Hours = new Map();
  for (const capture of captures) {
    for (const [hour, values] of capture) {
      const kept = merged.get(hour) ?? blank();
      for (const column of COLUMNS) kept[column] = values[column] || kept[column];
      merged.set(hour, kept);
    }
  }
  return new Map([...merged].sort(([a], [b]) => (a < b ? -1 : 1)));
}

export const toCsv = (hours: Hours): string =>
  [HEADER, ...[...hours].map(([hour, values]) => [hour, ...COLUMNS.map((column) => values[column])].join(","))].join("\n") + "\n";

export function parseCsv(text: string): Hours {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  if (header !== HEADER) throw new Error(`ercot: unexpected columns ${header.slice(0, 80)}`);
  return new Map(lines.map((line) => {
    const [hour, ...values] = line.split(",");
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(hour) || values.length !== COLUMNS.length) throw new Error(`ercot: cannot read the line ${line.slice(0, 80)}`);
    return [hour, Object.fromEntries(COLUMNS.map((column, i) => [column, values[i]])) as Record<(typeof COLUMNS)[number], string>];
  }));
}

/** The captures in a folder, by file name. */
export function readFolder(dir: string): Map<string, string> {
  if (!existsSync(dir)) return new Map();
  const names = readdirSync(dir).filter((name) => /^\d{4}-\d{2}\.csv$/.test(name));
  return new Map(names.map((name) => [name, readFileSync(join(dir, name), "utf8")]));
}

/** All the hours that are kept, in order. */
export const readKeptHours = (dir = ERCOT_DIR): Hours =>
  mergeHours(...[...readFolder(dir)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, text]) => parseCsv(text)));

interface FileList {
  ListDocsByRptTypeRes?: { DocumentList?: { Document: { ConstructedName: string; DocID: string; PublishDate: string } }[] };
}

/** The first file of each day on the list, and the newest one, from the oldest on. */
export function filesToRead(list: FileList): string[] {
  const files = (list.ListDocsByRptTypeRes?.DocumentList ?? [])
    .map(({ Document }) => Document)
    .filter(({ ConstructedName }) => ConstructedName.endsWith("_csv.zip"))
    .sort((a, b) => (a.PublishDate < b.PublishDate ? -1 : 1));
  if (files.length === 0) throw new Error("ercot: no file on the list");
  const days = new Set<string>();
  return files
    .filter(({ PublishDate }, i) => {
      const first = !days.has(PublishDate.slice(0, 10));
      days.add(PublishDate.slice(0, 10));
      return first || i === files.length - 1;
    })
    .map(({ DocID }) => DocID);
}

async function readReport(fuel: Fuel, options: FetchJSONOptions): Promise<Hours> {
  const list = await fetchJSON<FileList>(`https://www.ercot.com/misapp/servlets/IceDocListJsonWS?reportTypeId=${REPORTS[fuel]}`, options);
  const captures = await Promise.all(filesToRead(list).map(async (id) => {
    const zip = await fetchBytes(`https://www.ercot.com/misdownload/servlets/mirDownload?doclookupId=${id}`, options);
    const [text] = unzipFiles(zip, (name) => name.endsWith(".csv")).values();
    if (!text) throw new Error(`ercot: no table in file ${id}`);
    return parseReport(text.toString("utf8"), fuel);
  }));
  return mergeHours(...captures);
}

/** The hours that ERCOT's files have now, nine days of them. */
export async function fetchErcotHours(options: FetchJSONOptions = {}): Promise<Hours> {
  return mergeHours(...(await Promise.all([readReport("wind", options), readReport("solar", options)])));
}
