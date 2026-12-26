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
 * Writes one CSV for the year, with a row for every region and UTC hour of the
 * days that the files cover from end to end, zeros included. An hour that is
 * not there was not published. A year is in each operator's own time. The files
 * of several years go through scripts/build_measured_hours.py, which makes
 * data/historical/measured_hours.parquet and the history page's table of it.
 *
 * Usage: OPERATOR_FILES_DIR=<folder> npx tsx scripts/research/measured-hours.ts 2025
 * Env:   OPERATOR_FILES_DIR keeps the downloads, some 1 GB for a year.
 *        OPERATOR_HOURS_DIR is where the CSV goes (default: a folder in the
 *        system's temporary directory).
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

const HOURS_DIR = process.env.OPERATOR_HOURS_DIR ?? join(tmpdir(), "measured-hours");
const HOUR_MS = 3_600_000;
const BRAZIL = "America/Sao_Paulo";
/** PSE's table begins on 24 September 2024. */
const POLAND_SINCE = 2024;

export interface HourRow {
  region: string;
  /** Start of the hour, in UTC milliseconds. */
  hour: number;
  mwh: number;
}

/** Every hour of a year's whole days, for each region that the operator's file has at that time. */
export function wholeHours(year: number, { regions, timeZone, hours, days }: Omit<OperatorYear, "mwh">): HourRow[] {
  const ofYear = [...days].filter((day) => day.startsWith(`${year}-`)).sort();
  const spans = ofYear.map((day) => ({
    month: day.slice(0, 7),
    from: zonedDayStartMs(day, timeZone),
    to: zonedDayStartMs(addDays(day, 1), timeZone),
  }));
  return regions.flatMap(({ id, from = "", to = "9999" }) => {
    const own = hours.get(id);
    if (!own) return []; // a region without a single cut in the year: Tasmania has no large solar plant
    return spans
      .filter(({ month }) => month >= from && month <= to)
      .flatMap((span) =>
        Array.from({ length: (span.to - span.from) / HOUR_MS }, (_, i) => {
          const hour = span.from + i * HOUR_MS;
          return { region: id, hour, mwh: own.get(hour) ?? 0 };
        }),
      );
  });
}

/** Brazil has had no summer time since 2019, so its clock is always three hours behind. */
const brasiliaMs = (local: string) => Date.parse(`${local.replace(" ", "T")}Z`) + 3 * HOUR_MS;

async function brazilWindAndSolar(year: number): Promise<HourRow[]> {
  const totals = new Map<string, { regionId: string; fuel: string }>();
  const files: { url: string; fuel: string; plants: number }[] = [];
  const hours: OperatorYear["hours"] = new Map();
  const add = (region: string, local: string, mwh: number) => {
    const hour = Math.floor(brasiliaMs(local) / HOUR_MS) * HOUR_MS;
    const own = hours.get(region) ?? new Map<number, number>();
    hours.set(region, own.set(hour, (own.get(hour) ?? 0) + mwh));
  };
  const months: Record<string, string[]> = { wind: [], solar: [] };
  for (const { url, fuel, month } of filesOf(year)) {
    const read: typeof files = [];
    await parseRemoteCsv(url, fuel, month, totals, read, add); // stops if the month lacks a half hour
    files.push({ ...read[0], fuel });
    months[fuel].push(month);
  }
  for (const fuel of ["wind", "solar"] as const) checkPlants(files.filter((file) => file.fuel === fuel));
  return (["wind", "solar"] as const).flatMap((kind) => {
    const days = new Set(months[kind].flatMap((month) => Array.from({ length: 31 }, (_, i) => addDays(`${month}-01`, i)).filter((day) => day.startsWith(month))));
    const regions = [...hours.keys()].filter((id) => id.endsWith(`-${kind}`)).sort().map((id) => ({ id, country: "BRA", kind }));
    return wholeHours(year, { regions, timeZone: BRAZIL, hours, days });
  });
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
    const regions = group === "itaipu" ? [["brazil-itaipu-hydro", 0.5], ["paraguay", 0.5]] as const : [[group, 1]] as const;
    return regions.flatMap(([region, share]) => complete.sort(([a], [b]) => a - b).map(([hour, { mwh }]) => ({ region, hour, mwh: mwh * share })));
  });
}

async function main(): Promise<void> {
  const year = Number(process.argv[2]);
  if (!Number.isInteger(year)) throw new Error("usage: measured-hours.ts <year>");
  if (new Date().toISOString() < `${year + 1}-01-15`) throw new Error(`the files of ${year} are complete from 15 January ${year + 1}`);
  const operators = [greatBritain(year), spain(year), ...(year >= POLAND_SINCE ? [poland(year)] : []), australia(year)];
  const rows = [
    ...(await Promise.all(operators)).flatMap((operator) => wholeHours(year, operator)),
    ...(await brazilWindAndSolar(year)),
    ...(await brazilHydro(year)),
  ];
  mkdirSync(HOURS_DIR, { recursive: true });
  const path = join(HOURS_DIR, `${year}.csv`);
  const line = ({ region, hour, mwh }: HourRow) => `${region},${new Date(hour).toISOString().slice(0, 13)}:00Z,${Number(mwh.toFixed(3))}`;
  writeFileSync(path, ["region_id,hour_utc,curtailed_mwh", ...rows.map(line)].join("\n") + "\n");
  console.error(`wrote ${rows.length} hours to ${path}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
