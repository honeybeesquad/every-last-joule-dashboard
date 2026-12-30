#!/usr/bin/env tsx
/**
 * What five grid operators turned away in a year, hour by hour: wind and solar
 * in Great Britain, Spain, Poland, eastern Australia and Brazil, and the hydro
 * spill in Brazil that idle turbines could have used.
 *
 * These operators publish the lost energy itself, by 5 minutes to an hour, and
 * keep whole years online. Nothing here is modelled: every figure is a sum of
 * the operator's own, read by the same code as the yearly counts
 * (operator-calendar-year.ts and Brazil's two scripts) and the dashboard.
 *
 * Writes one CSV for the year, with a row for every region and UTC hour that
 * the files cover, zeros included. A year is in each operator's own time.
 * scripts/build_counted_by_hour.py takes the files of one or more years into
 * data/historical/counted-by-hour.parquet.
 *
 * Usage: OPERATOR_FILES_DIR=<folder> npx tsx scripts/research/counted-by-hour.ts 2025
 *        With the names of grids after the year, it writes those alone, to a
 *        file with their names: counted-by-hour.ts 2025 brazil-wind brazil-solar
 * Env:   OPERATOR_FILES_DIR keeps the downloads, some 1 GB for a year. Take a new
 *        folder for a new year or a revision (see operator-calendar-year.ts).
 *        OPERATOR_HOURS_DIR is where the CSV goes (default: counted-by-hour in
 *        the system's temporary directory).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { MAIN_PLANTS, type parseOnsHydroCsv } from "../../src/data/brazil-hydro.json.js";
import { addDays, zonedDay, zonedDayStartMs } from "../../src/lib/zoned-days.js";
import { checkPlants, filesOf, parseRemoteCsv } from "./brazil-ons-calendar-year.mjs";
import { readYear as readHydroYear } from "./brazil-ons-hydro-spill.js";
import { australia, greatBritain, poland, spain, type OperatorYear } from "./operator-calendar-year.js";

const HOURS_DIR = process.env.OPERATOR_HOURS_DIR ?? join(tmpdir(), "counted-by-hour");
const HOUR_MS = 3_600_000;
const BRAZIL = "America/Sao_Paulo";
/** PSE's table begins on 24 September 2024. */
const POLAND_SINCE = 2024;

export interface HourRow {
  region: string;
  /** "mixed" is wind and solar that the operator's file does not split. */
  kind: "wind" | "solar" | "mixed" | "hydro";
  /** Start of the hour, in UTC milliseconds. */
  hour: number;
  mwh: number;
}

/**
 * Every hour of the days in a year that the operator's files cover from end to end. NESO lists only cuts, so an hour
 * that is not in `hours` is a zero. A region without a single cut in the year is left out: Tasmania has no large solar
 * plant.
 */
export function wholeHours(year: number, { regions, timeZone, hours, days }: Omit<OperatorYear, "mwh">): HourRow[] {
  const spans = [...days]
    .filter((day) => day.startsWith(`${year}-`))
    .sort()
    .map((day) => ({ month: day.slice(0, 7), from: zonedDayStartMs(day, timeZone), to: zonedDayStartMs(addDays(day, 1), timeZone) }));
  return regions.flatMap(({ id, kind, from = "", to = "9999" }) => {
    const own = hours.get(id);
    if (!own || [...own.values()].every((mwh) => mwh === 0)) return [];
    return spans
      .filter(({ month }) => month >= from && month <= to)
      .flatMap((span) =>
        Array.from({ length: (span.to - span.from) / HOUR_MS }, (_, i) => {
          const hour = span.from + i * HOUR_MS;
          return { region: id, kind, hour, mwh: own.get(hour) ?? 0 };
        }),
      );
  });
}

/** The hour of a time in Brasília, "2025-01-31 23:30:00". Brazil has had no summer time since 2019. */
export const brasiliaHour = (local: string) => Math.floor((Date.parse(`${local.replace(" ", "T")}Z`) + 3 * HOUR_MS) / HOUR_MS) * HOUR_MS;

/** Brazil's wind or solar. ONS lists every plant in every half hour, so the hours of a region are those in the files. */
async function brazil(year: number, kind: "wind" | "solar"): Promise<HourRow[]> {
  const regions = new Map<string, Map<number, number>>();
  const files: { url: string; plants: number }[] = [];
  for (const { url, month } of filesOf(year).filter(({ fuel }) => fuel === kind)) {
    await parseRemoteCsv(url, kind, month, new Map(), files, (region, halfHour, mwh) => {
      const own = regions.get(region) ?? new Map<number, number>();
      const hour = brasiliaHour(halfHour);
      regions.set(region, own.set(hour, (own.get(hour) ?? 0) + mwh));
    });
  }
  checkPlants(files);
  return [...regions].flatMap(([region, own]) => [...own].map(([hour, mwh]) => ({ region, kind, hour, mwh })));
}

/**
 * Brazil's usable hydro spill. As on the dashboard, an hour counts for a region if all its main plants are in the file,
 * and Itaipu is shared equally between Brazil and Paraguay.
 */
async function brazilHydro(year: number): Promise<HourRow[]> {
  const sums = new Map<string, Map<number, { mwh: number; mainPlants: number }>>();
  await readHydroYear(year, (byGroup: ReturnType<typeof parseOnsHydroCsv>) => {
    for (const [group, plantHours] of Object.entries(byGroup)) {
      const own = sums.get(group) ?? new Map<number, { mwh: number; mainPlants: number }>();
      sums.set(group, own);
      for (const { utcTimestamp, code, spillMw } of plantHours) {
        const hour = Date.parse(utcTimestamp);
        const sum = own.get(hour) ?? { mwh: 0, mainPlants: 0 };
        sum.mwh += spillMw;
        if (code in MAIN_PLANTS[group as keyof typeof MAIN_PLANTS]) sum.mainPlants++;
        own.set(hour, sum);
      }
    }
  });
  return [...sums].flatMap(([group, own]) => {
    const expected = Object.keys(MAIN_PLANTS[group as keyof typeof MAIN_PLANTS]).length;
    const complete = [...own].filter(([hour, { mainPlants }]) => mainPlants === expected && zonedDay(hour, BRAZIL).startsWith(`${year}-`));
    if (complete.length < own.size) console.error(`${group}: ${own.size - complete.length} hours of ${year} lack a main plant`);
    const regions = group === "itaipu" ? ([["brazil-itaipu-hydro", 0.5], ["paraguay", 0.5]] as const) : ([[group, 1]] as const);
    return regions.flatMap(([region, share]) => complete.map(([hour, { mwh }]) => ({ region, kind: "hydro" as const, hour, mwh: mwh * share })));
  });
}

async function main(): Promise<void> {
  const year = Number(process.argv[2]);
  const only = process.argv.slice(3);
  if (!Number.isInteger(year)) throw new Error("usage: counted-by-hour.ts <year> [<grid> ...]");
  if (new Date().toISOString() < `${year + 1}-01-15`) throw new Error(`the files of ${year} are complete from 15 January ${year + 1}`);
  // The grids have the ids of data/historical/counted-by-year.csv.
  const grids: Record<string, () => Promise<HourRow[]>> = {
    "great-britain": async () => wholeHours(year, await greatBritain(year)),
    spain: async () => wholeHours(year, await spain(year)),
    poland: async () => (year >= POLAND_SINCE ? wholeHours(year, await poland(year)) : []),
    "eastern-australia": async () => wholeHours(year, await australia(year)),
    "brazil-wind": () => brazil(year, "wind"),
    "brazil-solar": () => brazil(year, "solar"),
    "brazil-hydro": () => brazilHydro(year),
  };
  const unknown = only.filter((grid) => !(grid in grids));
  if (unknown.length > 0) throw new Error(`no grid ${unknown.join(", ")}: there are ${Object.keys(grids).join(", ")}`);
  const lines: string[] = [];
  for (const [system, read] of Object.entries(grids)) {
    if (only.length > 0 && !only.includes(system)) continue;
    for (const { region, kind, hour, mwh } of await read()) {
      lines.push(`${system},${region},${kind},${new Date(hour).toISOString().slice(0, 13)}:00Z,${Number(mwh.toFixed(3))}`);
    }
  }
  mkdirSync(HOURS_DIR, { recursive: true });
  const path = join(HOURS_DIR, `${[year, ...only].join("-")}.csv`);
  writeFileSync(path, ["system,region_id,kind,hour_utc,curtailed_mwh", ...lines].join("\n") + "\n");
  console.error(`wrote ${lines.length} hours to ${path}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
