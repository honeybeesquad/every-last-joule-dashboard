#!/usr/bin/env tsx
/**
 * Adds up the wind and solar that four grid operators cut in a calendar year,
 * by region and month, for the yearly floor in data/source-verified-floor/ and
 * for the years on the history page (data/historical/counted-by-year.csv).
 * These four publish the cuts themselves, by 5 minutes to an hour, and keep
 * whole years online:
 *
 * - Great Britain: the bids and offers of wind farms that NESO accepted, since
 *   April 2018.
 * - Spain: REE's I3DIA files (ESIOS archive 32), one a day. An Excel workbook
 *   until September 2026, CSV since. By the hour until 23 May 2022.
 * - Poland: PSE's non-market redispatch, since 24 September 2024.
 * - Australia: AEMO's dispatch by state (DISPATCHREGIONSUM in its archive):
 *   what the weather allowed less what the plants were told to make. Wind and
 *   solar are in one column until August 2020.
 *
 * The first three go through the dashboard loaders' own code, so that a cut
 * means the same here as on the site. Australia's loader works from a list of
 * plants; the totals by state need none. A year is in each operator's own time.
 *
 * Writes one CSV row per region and month, and prints the year in Markdown.
 *
 * Usage: npx tsx scripts/research/operator-calendar-year.ts 2025
 * Env:   OPERATOR_FILES_DIR keeps the downloads, some 150 MB for a year
 *        (default: a folder in the system's temporary directory). A month that is
 *        there is not fetched again: take a new folder to see a revision.
 *        OPERATOR_OUT_DIR overrides the output directory (default docs/research).
 *        OPERATOR_STAMP overrides the date in the file name.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { boaYears, netCuts, parseBoaCsv, placeOf, WIND_BOA_PACKAGE_URL, type NesoResource } from "../../src/data/gb-wind.json.js";
import { cutMw, fetchRedispatch, quarterStart, type RedispatchRow } from "../../src/data/poland-curtailment.json.js";
import { fetchArchive, parseSpanishDay, sheetText } from "../../src/data/spain-grid-cuts.json.js";
import { fetchBytes, fetchJSON } from "../../src/lib/fetch.js";
import { unzipFiles } from "../../src/lib/unzip.js";
import { addDays, zonedDay, zonedDayStartMs } from "../../src/lib/zoned-days.js";
import { isXls, readXls, type XlsCell } from "../lib/xls.js";

const FILES_DIR = process.env.OPERATOR_FILES_DIR ?? join(tmpdir(), "operator-calendar-year");
const OUT_DIR = process.env.OPERATOR_OUT_DIR ?? join(process.cwd(), "docs/research");
const STAMP = process.env.OPERATOR_STAMP ?? "2026-12-26";
const DOWNLOAD_TIMEOUT_MS = 180_000;

/** "mixed" is wind and solar that the operator's file does not split. */
type Kind = "wind" | "solar" | "mixed";
interface Region {
  id: string;
  country: string;
  kind: Kind;
  /** The first and the last month that has this region, if the operator's file changed. */
  from?: string;
  to?: string;
}
export interface OperatorYear {
  regions: Region[];
  /** The clock of the operator's days. */
  timeZone: string;
  /** MWh cut, by region id and day. */
  mwh: Map<string, Map<string, number>>;
  /** MWh cut, by region id and hour: its start, in UTC milliseconds. An hour without a cut may not be there. */
  hours: Map<string, Map<number, number>>;
  /** The days that the operator's files cover from end to end. */
  days: Set<string>;
}
type Cuts = Pick<OperatorYear, "mwh" | "hours" | "days">;

const add = <K>(sums: Map<string, Map<K, number>>, region: string, key: K, value: number) => {
  let own = sums.get(region);
  if (!own) sums.set(region, (own = new Map()));
  own.set(key, (own.get(key) ?? 0) + value);
};
const HOUR_MS = 3_600_000;
const hourOf = (utcMs: number) => Math.floor(utcMs / HOUR_MS) * HOUR_MS;

const monthsOf = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
const lastDayOf = (month: string) => addDays(`${addDays(`${month}-01`, 31).slice(0, 7)}-01`, -1);

/** A download, kept for the next run. */
async function kept(name: string, download: () => Promise<Uint8Array>): Promise<Buffer> {
  const path = join(FILES_DIR, name);
  if (!existsSync(path)) {
    mkdirSync(FILES_DIR, { recursive: true });
    writeFileSync(`${path}.part`, await download());
    renameSync(`${path}.part`, path);
    console.error(`${name} downloaded`);
  }
  return readFileSync(path);
}

const UK = "Europe/London";
const HALF_HOUR_MS = 30 * 60_000;

export async function greatBritain(year: number): Promise<OperatorYear> {
  const listing = await fetchJSON<{ result: { resources: NesoResource[] } }>(WIND_BOA_PACKAGE_URL);
  const mwh: OperatorYear["mwh"] = new Map();
  const hours: OperatorYear["hours"] = new Map();
  const days = new Set<string>();
  const midnights = new Map<string, number>();
  for (const file of boaYears(listing.result.resources)) {
    if (file.lastDay < `${year}-01-01` || file.firstDay > `${year}-12-31`) continue;
    // NESO adds to the file of the running year every few hours, so a download is kept for its version only.
    const csv = await kept(`gb-${file.firstDay}-${file.modifiedMs}.csv`, () => fetchBytes(file.url, { timeoutMs: DOWNLOAD_TIMEOUT_MS }));
    for (const { day, period, unit, mw } of netCuts(parseBoaCsv(csv.toString("utf8")))) {
      if (!day.startsWith(`${year}-`)) continue;
      const place = placeOf(unit);
      if (!place) throw new Error(`Great Britain, ${day}: gb-wind-units.ts does not say where ${unit} is`);
      const region = place === "Scotland" ? "gb-scotland-wind" : "gb-england-wales-wind";
      let midnight = midnights.get(day);
      if (midnight === undefined) midnights.set(day, (midnight = zonedDayStartMs(day, UK)));
      add(mwh, region, day, mw / 2);
      add(hours, region, hourOf(midnight + (period - 1) * HALF_HOUR_MS), mw / 2);
    }
    const writtenOn = zonedDay(file.modifiedMs, UK);
    for (let day = file.firstDay; day <= file.lastDay && day < writtenOn; day = addDays(day, 1)) days.add(day);
  }
  return {
    regions: [
      { id: "gb-scotland-wind", country: "GBR", kind: "wind" },
      { id: "gb-england-wales-wind", country: "GBR", kind: "wind" },
    ],
    timeZone: UK,
    mwh,
    hours,
    days,
  };
}

const SPANISH_SHEETS = ["02", "03", "08"] as const;
type SpanishSheets = Record<(typeof SPANISH_SHEETS)[number], string>;

/** A sheet of an old workbook as the text that the loader reads, which is how REE writes its CSV files. */
function workbookSheetText(rows: XlsCell[][]): string {
  if (rows[0]?.[0] === "El informe no ha devuelto datos") return "Sin contenido";
  // Until October 2025 sheet 08 had a name in the first column and the code in the next.
  const codeInNextColumn = rows.some((row) => row[0] === "Redespacho" && row[1] === "Tipo");
  return rows
    .map((row) => {
      const cells = codeInNextColumn && row[0] !== "Redespacho" ? [row[1], ...row.slice(1)] : row;
      return cells.map((cell) => (typeof cell === "number" ? String(cell).replace(".", ",") : (cell ?? ""))).join(";");
    })
    .join("\n");
}

/** One day's I3DIA file: a zip with a CSV for each sheet, a zip with a workbook or, twice in 2025, the bare workbook. */
export function spanishSheets(file: Uint8Array): SpanishSheets {
  const files = isXls(file) ? new Map([["day.xls", Buffer.from(file)]]) : unzipFiles(file, (name) => /\.(csv|xls)$/.test(name));
  const sheets: Partial<SpanishSheets> = {};
  for (const [name, content] of files) {
    const csv = /^I3DIA(02|03|08)_\d{8}\.csv$/.exec(name);
    if (csv) sheets[csv[1] as keyof SpanishSheets] = sheetText(content);
    if (!name.endsWith(".xls")) continue;
    for (const [sheet, rows] of readXls(content, (sheet) => SPANISH_SHEETS.some((n) => sheet === `I3DIA${n}`))) {
      sheets[sheet.slice(5) as keyof SpanishSheets] = workbookSheetText(rows);
    }
  }
  const missing = SPANISH_SHEETS.filter((n) => sheets[n] === undefined);
  if (missing.length > 0) throw new Error(`no sheet ${missing.join(", ")}`);
  return sheets as SpanishSheets;
}

const SPAIN = "Europe/Madrid";
/** REE's archive has this instead of a table if it could not make one: sheet 08 from 4 to 6 January 2024. */
const SPANISH_ERROR = "El objeto ha devuelto un error";

/**
 * A sheet with a column for every quarter hour, which is what the loader reads. Until 23 May 2022 the sheets have a
 * column for every hour ("00-01"), which becomes four quarters with a fourth of its energy each. `whole` is false when
 * REE left out a part of the day.
 */
export function inQuarters(day: string, sheet: string): { csv: string; whole: boolean } {
  if (sheet.trim().startsWith(SPANISH_ERROR)) return { csv: "Sin contenido", whole: false };
  const lines = sheet.split(/\r?\n/).map((line) => line.split(";"));
  const headerAt = lines.findIndex((cells) => cells.includes("Total"));
  if (headerAt < 0) return { csv: sheet, whole: true }; // nothing was redispatched
  const first = lines[headerAt].indexOf("Total") + 1;
  const columns = lines[headerAt].slice(first).filter((cell) => cell.trim() !== "");
  const perColumn = /^\d\d-\d\d/.test(columns[0] ?? "") ? 4 : 1;
  const given = columns.length * perColumn;
  const quarters = (zonedDayStartMs(addDays(day, 1), SPAIN) - zonedDayStartMs(day, SPAIN)) / QUARTER_HOUR_MS;
  if (given > quarters) throw new Error(`Spain, ${day}: ${columns.length} columns for ${quarters} quarter hours`);
  if (perColumn === 1 && given === quarters) return { csv: sheet, whole: true };
  const energy = (cell = "") => (Number(cell.replaceAll(".", "").replace(",", ".")) || 0) / perColumn;
  const table = lines.slice(headerAt).map((cells, row) => [
    ...cells.slice(0, first),
    ...Array.from({ length: quarters }, (_, i) => {
      if (row === 0) return String(i + 1);
      return i < given ? String(energy(cells[first + Math.floor(i / perColumn)])).replace(".", ",") : "0";
    }),
  ]);
  return { csv: table.map((cells) => cells.join(";")).join("\n"), whole: given === quarters };
}

/**
 * MWh cut by fuel and day in REE's archives of a month each. A day that lacks a part still counts with the rest, but it
 * is not in `days`.
 */
export function sumSpanishDays(archives: Iterable<Uint8Array>): Cuts {
  const mwh: OperatorYear["mwh"] = new Map();
  const hours: OperatorYear["hours"] = new Map();
  const seen = new Set<string>();
  const days = new Set<string>();
  for (const archive of archives) {
    for (const [name, file] of unzipFiles(archive, (entry) => /^I3DIA_\d{8}(\.xls)?\.zip$/.test(entry))) {
      const day = name.replace(/^I3DIA_(\d{4})(\d{2})(\d{2}).*$/, "$1-$2-$3");
      if (seen.has(day)) throw new Error(`Spain, ${day}: the archive has two files`);
      seen.add(day);
      const sheets = spanishSheets(file);
      if (sheets["02"].trim() === "Sin contenido") {
        console.warn(`Spain, ${day}: the file has no output, so the day is left out`); // 8 January 2022
        continue;
      }
      const parts = SPANISH_SHEETS.map((name) => {
        const { csv, whole } = inQuarters(day, sheets[name]);
        if (!whole) console.warn(`Spain, ${day}: a part of the day is missing in sheet ${name}`);
        sheets[name] = csv;
        return whole;
      });
      const { dayAhead, realTime, unknown } = parseSpanishDay(day, sheets);
      const midnight = zonedDayStartMs(day, SPAIN);
      for (const fuel of ["wind", "solar"] as const) {
        const sum = (cuts: { wind: number[]; solar: number[] }) => cuts[fuel].reduce((total, value) => total + value, 0);
        if (sum(unknown) > 0) throw new Error(`Spain, ${day}: ${sum(unknown)} MWh of ${fuel} under a code that the loader does not know`);
        add(mwh, `spain-${fuel}`, day, sum(dayAhead) + sum(realTime));
        dayAhead[fuel].forEach((value, i) => add(hours, `spain-${fuel}`, hourOf(midnight + i * QUARTER_HOUR_MS), value + realTime[fuel][i]));
      }
      if (parts.every(Boolean)) days.add(day);
    }
  }
  return { mwh, hours, days };
}

export async function spain(year: number): Promise<OperatorYear> {
  const archives: Buffer[] = [];
  for (const month of monthsOf(year)) {
    const query = new URLSearchParams({
      locale: "es",
      date_type: "datos",
      start_date: `${month}-01T00:00:00+00:00`,
      end_date: `${lastDayOf(month)}T23:59:59+00:00`,
    });
    archives.push(await kept(`es-${month}.zip`, () => fetchArchive(`https://api.esios.ree.es/archives/32/download?${query}`)));
  }
  return {
    regions: [
      { id: "spain-wind", country: "ESP", kind: "wind" },
      { id: "spain-solar", country: "ESP", kind: "solar" },
    ],
    timeZone: SPAIN,
    ...sumSpanishDays(archives),
  };
}

const POLAND = "Europe/Warsaw";
/** PSE's table begins on 24 September 2024. */
const POLANDS_FIRST_WHOLE_YEAR = 2025;
const QUARTER_HOUR_MS = 15 * 60_000;

export async function poland(year: number): Promise<OperatorYear> {
  const mwh: OperatorYear["mwh"] = new Map();
  const hours: OperatorYear["hours"] = new Map();
  const quarters = new Map<string, Set<number>>();
  for (const month of monthsOf(year)) {
    const json = await kept(`pl-${month}.json`, async () => Buffer.from(JSON.stringify(await fetchRedispatch(`${month}-01`, lastDayOf(month)))));
    for (const row of JSON.parse(json.toString("utf8")) as RedispatchRow[]) {
      const start = quarterStart(row);
      const day = zonedDay(start, POLAND);
      const seen = quarters.get(day) ?? new Set();
      quarters.set(day, seen);
      if (seen.has(start)) continue;
      seen.add(start);
      for (const fuel of ["wind", "solar"] as const) {
        add(mwh, `poland-${fuel}`, day, cutMw(row, fuel) / 4);
        add(hours, `poland-${fuel}`, hourOf(start), cutMw(row, fuel) / 4);
      }
    }
  }
  const inDay = (day: string) => (zonedDayStartMs(addDays(day, 1), POLAND) - zonedDayStartMs(day, POLAND)) / QUARTER_HOUR_MS;
  return {
    regions: [
      { id: "poland-wind", country: "POL", kind: "wind" },
      { id: "poland-solar", country: "POL", kind: "solar" },
    ],
    timeZone: POLAND,
    mwh,
    hours,
    days: new Set([...quarters].filter(([day, seen]) => seen.size === inDay(day)).map(([day]) => day)),
  };
}

const AUSTRALIAN_STATES = { NSW1: "nem-nsw", VIC1: "nem-vic", QLD1: "nem-qld", SA1: "nem-sa", TAS1: "nem-tas" } as const;
const INTERVALS_A_DAY = 288;
/** AEMO's market time is the time of Brisbane, which has no summer time. */
const MARKET_TIME = "Australia/Brisbane";
const MARKET_TIME_MS = 10 * HOUR_MS;
/** The last month in which AEMO's table has wind and solar in one column. */
const LAST_MONTH_WITHOUT_SPLIT = "2020-08";

export interface StateInterval {
  /** Start of the 5 minutes, in market time (UTC+10 all year): "2025-01-01T00:00:00". */
  start: string;
  region: string;
  /** MW cut, by kind of plant. */
  cut: Partial<Record<Kind, number>>;
}

/**
 * The MW of wind and solar cut in each state and 5 minutes. UIGF is the
 * forecast that AEMO dispatches by: what a plant can make with the wind or sun
 * of that moment. If AEMO intervened in the market, an interval is there twice,
 * and the run with the higher number is the one that plants followed.
 */
export function parseStateCuts(csv: string, { split = true } = {}): StateInterval[] {
  const lines = csv.split(/\r?\n/);
  const header = lines.find((line) => line.startsWith("I,DISPATCH,REGIONSUM,"))?.split(",");
  const at = (name: string) => {
    const index = header?.indexOf(name) ?? -1;
    if (index < 0) throw new Error(`AEMO DISPATCHREGIONSUM: no column ${name}`);
    return index;
  };
  const [ended, region, intervention] = [at("SETTLEMENTDATE"), at("REGIONID"), at("INTERVENTION")];
  const kinds: { kind: Kind; possible: number; cleared: number }[] = split
    ? [
        { kind: "wind", possible: at("SS_WIND_UIGF"), cleared: at("SS_WIND_CLEAREDMW") },
        { kind: "solar", possible: at("SS_SOLAR_UIGF"), cleared: at("SS_SOLAR_CLEAREDMW") },
      ]
    : [{ kind: "mixed", possible: at("UIGF"), cleared: at("SEMISCHEDULE_CLEAREDMW") }];

  const byInterval = new Map<string, { run: number; interval: StateInterval }>();
  for (const line of lines) {
    if (!line.startsWith("D,DISPATCH,REGIONSUM,")) continue;
    const cells = line.split(",");
    const end = cells[ended].replaceAll('"', "").replaceAll("/", "-").replace(" ", "T");
    const run = Number(cells[intervention]);
    const key = `${end} ${cells[region]}`;
    if (run < (byInterval.get(key)?.run ?? 0)) continue;
    byInterval.set(key, {
      run,
      interval: {
        start: new Date(Date.parse(`${end}Z`) - 5 * 60_000).toISOString().slice(0, 19),
        region: cells[region],
        cut: Object.fromEntries(kinds.map(({ kind, possible, cleared }) => [kind, Math.max(0, Number(cells[possible]) - Number(cells[cleared]))])),
      },
    });
  }
  return [...byInterval.values()].map(({ interval }) => interval);
}

/** MWh cut by region, by day and by hour, and the days with every interval of every state. */
export function sumStates(intervals: StateInterval[]): Cuts {
  const mwh: OperatorYear["mwh"] = new Map();
  const hours: OperatorYear["hours"] = new Map();
  const seen = new Map<string, number>();
  for (const { start, region, cut } of intervals) {
    const state = AUSTRALIAN_STATES[region as keyof typeof AUSTRALIAN_STATES];
    if (!state) throw new Error(`AEMO DISPATCHREGIONSUM: unknown region ${region}`);
    const day = start.slice(0, 10);
    seen.set(day, (seen.get(day) ?? 0) + 1);
    const hour = hourOf(Date.parse(`${start}Z`) - MARKET_TIME_MS);
    for (const [kind, mw] of Object.entries(cut)) {
      add(mwh, `${state}-${kind}`, day, mw / 12);
      add(hours, `${state}-${kind}`, hour, mw / 12);
    }
  }
  const wholeDay = INTERVALS_A_DAY * Object.keys(AUSTRALIAN_STATES).length;
  return { mwh, hours, days: new Set([...seen].filter(([, count]) => count === wholeDay).map(([day]) => day)) };
}

export async function australia(year: number): Promise<OperatorYear> {
  const intervals: StateInterval[] = [];
  for (const month of monthsOf(year)) {
    const [y, m] = month.split("-");
    const url =
      `https://nemweb.com.au/Data_Archive/Wholesale_Electricity/MMSDM/${y}/MMSDM_${y}_${m}/MMSDM_Historical_Data_SQLLoader/DATA/` +
      (month < "2024-08" ? "PUBLIC_DVD_DISPATCHREGIONSUM_" : "PUBLIC_ARCHIVE%23DISPATCHREGIONSUM%23FILE01%23") +
      `${y}${m}010000.zip`;
    const zip = await kept(`au-${month}.zip`, () => fetchBytes(url, { timeoutMs: DOWNLOAD_TIMEOUT_MS }));
    for (const csv of unzipFiles(zip, (name) => /\.csv$/i.test(name)).values()) {
      for (const interval of parseStateCuts(csv.toString("latin1"), { split: month > LAST_MONTH_WITHOUT_SPLIT })) intervals.push(interval);
    }
  }
  const split = (kind: Kind) => ({ kind, country: "AUS", from: addDays(lastDayOf(LAST_MONTH_WITHOUT_SPLIT), 1).slice(0, 7) });
  const kinds = [split("wind"), split("solar"), { kind: "mixed" as const, country: "AUS", to: LAST_MONTH_WITHOUT_SPLIT }];
  return {
    regions: Object.values(AUSTRALIAN_STATES).flatMap((state) => kinds.map((kind) => ({ id: `${state}-${kind.kind}`, ...kind }))),
    timeZone: MARKET_TIME,
    ...sumStates(intervals),
  };
}

interface RegionMonth extends Omit<Region, "from" | "to"> {
  month: string;
  mwh: number;
  daysRead: number;
}

/** What each region lost in each month. A region without any cut in the year means that a name in the files has changed. */
export function monthlyCuts(year: number, { regions, mwh, days }: Omit<OperatorYear, "timeZone" | "hours">): RegionMonth[] {
  return regions.flatMap(({ from = "", to = "9999", ...region }) => {
    const cuts = [...(mwh.get(region.id) ?? [])];
    const inFile = monthsOf(year).filter((month) => month >= from && month <= to);
    const months = inFile.map((month) => ({
      ...region,
      month,
      mwh: cuts.reduce((sum, [day, value]) => sum + (day.startsWith(month) ? value : 0), 0),
      daysRead: [...days].filter((day) => day.startsWith(month)).length,
    }));
    const quiet = months.filter((month) => month.mwh === 0).map(({ month }) => month);
    if (quiet.length < months.length || months.length === 0) {
      if (quiet.length > 0) console.warn(`${region.id}: no cut in ${quiet.join(", ")}. Check that no name in the files has changed`);
      return months;
    }
    if (region.id === "nem-tas-solar") return []; // Tasmania has no large solar plant
    throw new Error(`${region.id}: no cut in all of ${year}, so a name in the files may have changed`);
  });
}

async function main(): Promise<void> {
  const year = Number(process.argv[2]);
  if (!Number.isInteger(year)) throw new Error("usage: operator-calendar-year.ts <year>");
  // REE's files come up to ten days late, and PSE lists a day with empty cells before it is over. A download is kept,
  // so one that was made too early would never be made again.
  if (new Date().toISOString() < `${year + 1}-01-15`) throw new Error(`the files of ${year} are complete from 15 January ${year + 1}`);
  const operators = await Promise.all([
    greatBritain(year),
    spain(year),
    ...(year >= POLANDS_FIRST_WHOLE_YEAR ? [poland(year)] : []),
    australia(year),
  ]);

  const months = operators.flatMap((operator) => monthlyCuts(year, operator));
  const rows = months.map(({ id, country, kind, month, mwh, daysRead }) =>
    [id, country, kind, month, mwh.toFixed(1), daysRead, Number(lastDayOf(month).slice(8))].join(","),
  );
  const table = [...new Set(months.map(({ id }) => id))].map((id) => {
    const own = months.filter((month) => month.id === id);
    const gwh = own.reduce((sum, { mwh }) => sum + mwh, 0) / 1000;
    return `| \`${id}\` | ${gwh.toFixed(1)} | ${own.reduce((sum, { daysRead }) => sum + daysRead, 0)} |`;
  });
  mkdirSync(OUT_DIR, { recursive: true });
  const path = join(OUT_DIR, `${STAMP}-operator-calendar-year-${year}.csv`);
  writeFileSync(path, ["region_id,country,kind,month,curtailed_mwh,days_read,days_in_month", ...rows].join("\n") + "\n");
  console.error(`wrote ${rows.length} rows to ${path}`);
  console.log([`| Region | GWh cut in ${year} | Days read |`, "|---|---:|---:|", ...table].join("\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
