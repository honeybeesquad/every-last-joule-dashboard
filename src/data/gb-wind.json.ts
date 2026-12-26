/**
 * Wind power cut in Great Britain on the system operator's instruction,
 * measured per wind farm and half hour.
 *
 * Source: NESO "Wind BOA Volumes", one CSV per April-to-March year, open:
 *   https://www.neso.energy/data-portal/wind-bmu-boa-volumes
 * A BOA is a bid or offer that NESO accepts to move a unit off its plan: how it
 * pays wind farms to switch down when the lines from Scotland are full.
 *
 * How the file reads:
 * - BOA_Volume is the average MW over the half hour, negative for a cut. At
 *   half an hour each the rows of 2025 come to 10.2 TWh, 98.3% of it in
 *   Scotland. Montel's count for that year is 10.2 TWh, over 98% in Scotland.
 * - A unit can have several rows for one half hour, each a part of the total,
 *   so they are added before a cut is told from an increase.
 * - Only half hours with an acceptance have a row. The rest of the window is
 *   zero, not missing.
 * - It is rewritten at about 09:00 UTC each day and includes the day in
 *   progress, so the window ends the day before the file's date.
 *
 * Not in it: wind farms outside the balancing mechanism (most small ones),
 * cuts by the local networks, and farms that stopped by themselves at negative
 * prices.
 *
 * Replaces Elexon wind generation × 6.9%, split 70/30 between Scotland and the
 * rest.
 */
import { pathToFileURL } from "node:url";
import { parseDelimitedRows } from "../lib/csv.js";
import { fetchJSON, fetchText } from "../lib/fetch.js";
import { zeroFilledPoints } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { endOfOverlongQuiet, measuredWasteRegion } from "../lib/waste-status.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";
import { ENGLAND_WALES_WIND_UNITS, SCOTLAND_WIND_UNITS } from "./gb-wind-units.js";

export const WIND_BOA_PACKAGE_URL = "https://api.neso.energy/api/3/action/package_show?id=wind-bmu-boa-volumes";
const UK = "Europe/London";
const WINDOW_DAYS = 30;
const HALF_HOUR_MS = 30 * 60_000;
/** A full year is 11 MB. The build allows 15 seconds by default. */
const DOWNLOAD_TIMEOUT_MS = 60_000;
/** The file is rewritten daily; one untouched for longer than this is not live. */
const STALE_AFTER_DAYS = 4;
/**
 * A calm spell leaves days without a row: four in a row is the most from April
 * 2024 to December 2026. With more, the file may have stopped filling.
 */
const LONGEST_QUIET_DAYS = 4;
/** A new farm can be cut a lot before its place is known. More than this means that the names have changed. */
const MAX_UNPLACED_SHARE = 0.5;

export interface NesoResource {
  name: string;
  url: string;
  /** UTC, without a zone: "2026-12-24T09:00:16.267289". */
  last_modified: string | null;
}

interface BoaYear {
  url: string;
  firstDay: string;
  lastDay: string;
  modifiedMs: number;
}

/**
 * The yearly files, oldest first. "Wind BOA Volumes 2026/27" covers 1 April 2026
 * to 31 March 2027. One that was last written before 2 April has no full day in
 * it yet, so it is left out, however early NESO lists it.
 */
export function boaYears(resources: NesoResource[]): BoaYear[] {
  return resources
    .flatMap((resource) => {
      const year = Number(/\b(20\d{2})\/\d{2}\b/.exec(resource.name)?.[1]);
      if (!year || !resource.last_modified) return [];
      const firstDay = `${year}-04-01`;
      const modifiedMs = Date.parse(`${resource.last_modified.slice(0, 19)}Z`);
      if (zonedDay(modifiedMs, UK) <= firstDay) return [];
      return [{ url: resource.url, firstDay, lastDay: `${year + 1}-03-31`, modifiedMs }];
    })
    .sort((a, b) => a.firstDay.localeCompare(b.firstDay));
}

export interface BoaRow {
  day: string;
  period: number;
  unit: string;
  /** Average MW over the half hour, negative for a cut. */
  mw: number;
}

const COLUMNS = ["Date", "Settlement_Period", "Generator_Name", "BOA_Volume"];

export function parseBoaCsv(csv: string): BoaRow[] {
  const rows = parseDelimitedRows(csv);
  if (rows.length > 0 && !COLUMNS.every((name) => name in rows[0])) {
    throw new Error(`NESO wind BOA volumes: unexpected columns ${Object.keys(rows[0]).join(", ").slice(0, 200)}`);
  }
  return rows.flatMap((row) => {
    const period = Number(row.Settlement_Period);
    const mw = Number(row.BOA_Volume);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.Date) || !(period >= 1 && period <= 50) || row.BOA_Volume === "" || !Number.isFinite(mw)) return [];
    return [{ day: row.Date, period, unit: row.Generator_Name, mw }];
  });
}

/** What each unit was cut in each half hour, as rows with a positive average MW. */
export function netCuts(rows: BoaRow[]): BoaRow[] {
  // One unit's rows for one half hour are parts of one total.
  const net = new Map<string, BoaRow>();
  for (const row of rows) {
    const key = `${row.day} ${row.period} ${row.unit}`;
    const total = net.get(key);
    if (total) total.mw -= row.mw;
    else net.set(key, { ...row, mw: -row.mw });
  }
  return [...net.values()].filter((row) => row.mw > 0);
}

/** Where a unit connects to the grid. Null if gb-wind-units.ts does not list its farm. */
export function placeOf(unit: string): "Scotland" | "England or Wales" | null {
  const farm = unit.split("-")[0];
  if (ENGLAND_WALES_WIND_UNITS.has(farm)) return "England or Wales";
  return SCOTLAND_WIND_UNITS.has(farm) ? "Scotland" : null;
}

export function buildGbWind(rows: BoaRow[], lastDay: string, now: Date): Record<string, RegionData> {
  const firstDay = addDays(lastDay, 1 - WINDOW_DAYS);
  const inWindow = rows.filter((row) => row.day >= firstDay && row.day <= lastDay);
  const window = Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(firstDay, i));
  const daysWithRows = new Set(inWindow.map((row) => row.day));
  const quietUntil = endOfOverlongQuiet(window, (day) => daysWithRows.has(day), () => LONGEST_QUIET_DAYS);
  if (quietUntil === lastDay) {
    throw new Error(`NESO wind BOA volumes: newest row is ${[...daysWithRows].sort().at(-1) ?? "missing"}, expected data to ${lastDay}`);
  }

  const scotland = new Map<number, number>();
  const englandWales = new Map<number, number>();
  const unplaced = new Set<string>();
  let totalMw = 0;
  let unplacedMw = 0;
  const dayStart = new Map<string, number>();
  for (const { day, period, unit, mw } of netCuts(inWindow)) {
    const start = dayStart.get(day) ?? zonedDayStartMs(day, UK);
    dayStart.set(day, start);
    const t = start + (period - 1) * HALF_HOUR_MS;
    const place = placeOf(unit);
    if (!place) {
      unplaced.add(unit);
      unplacedMw += mw;
    }
    // A farm whose place is not known yet counts as Scotland, where 98% of the cuts are.
    const area = place === "England or Wales" ? englandWales : scotland;
    totalMw += mw;
    area.set(t, (area.get(t) ?? 0) + mw);
  }
  if (unplacedMw > MAX_UNPLACED_SHARE * totalMw) {
    throw new Error(
      `NESO wind BOA volumes: ${Math.round((100 * unplacedMw) / totalMw)}% of the cuts are at units that gb-wind-units.ts ` +
        `does not list, so their names may have changed (${[...unplaced].sort().join(", ").slice(0, 80)})`,
    );
  }
  if (unplaced.size > 0) {
    console.warn(`gb-wind: counted in Scotland, add to gb-wind-units.ts: ${[...unplaced].sort().join(", ")}`);
  }

  const startMs = zonedDayStartMs(firstDay, UK);
  const endMs = zonedDayStartMs(addDays(lastDay, 1), UK);
  const region = (id: string, where: string, cuts: Map<number, number>, extra = "") =>
    measuredWasteRegion(
      id,
      zeroFilledPoints(cuts, startMs, endMs, 0.5),
      `NESO Wind BOA Volumes: wind farms in ${where} switched down on the system operator's instruction, ` +
        `per half hour, ${firstDay} to ${lastDay}.${extra} Farms outside the balancing mechanism are not in the file.`,
      { now, staleAfterDays: STALE_AFTER_DAYS, mayHaveGaps: quietUntil !== null },
    );
  return {
    "gb-scotland-wind": region(
      "gb-scotland-wind",
      "Scotland",
      scotland,
      unplaced.size > 0 ? ` Includes units whose place is not known yet: ${[...unplaced].sort().join(", ").slice(0, 80)}.` : "",
    ),
    "gb-england-wales-wind": region("gb-england-wales-wind", "England and Wales", englandWales),
  };
}

export async function loadGbWind(now = new Date()): Promise<Record<string, RegionData>> {
  const listing = await fetchJSON<{ result?: { resources?: NesoResource[] } }>(WIND_BOA_PACKAGE_URL);
  const years = boaYears(listing.result?.resources ?? []);
  const newest = years.at(-1);
  if (!newest) throw new Error("NESO wind BOA volumes: no yearly file listed");
  const dayBeforeFile = addDays(zonedDay(newest.modifiedMs, UK), -1);
  const lastDay = dayBeforeFile < newest.lastDay ? dayBeforeFile : newest.lastDay;
  const firstDay = addDays(lastDay, 1 - WINDOW_DAYS);
  let rows: BoaRow[] = [];
  for (const year of years) {
    if (year.lastDay >= firstDay && year.firstDay <= lastDay) rows = rows.concat(parseBoaCsv(await fetchText(year.url, { timeoutMs: DOWNLOAD_TIMEOUT_MS })));
  }
  return buildGbWind(rows, lastDay, now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("gb-wind", () => loadGbWind(), { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("gb-wind loader failed", err);
      process.exit(1);
    });
}
