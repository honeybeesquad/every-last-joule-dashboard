import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "url";
import { parseDelimitedRows } from "../lib/csv.js";
import { fetchEiaOutput, keepStoppedFuels, type FuelPoints } from "../lib/eia-iso.js";
import { fetchErcotHours, mergeHours, readKeptHours, type Hours } from "../lib/ercot-hours.js";
import { latestCompleteUtcDayProfileGW, MIN_WINDOW_HOURS, peakGW, timeOfDayAverageGW, trailingDays } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";

/**
 * Texas: what its wind and solar farms could have made and were told not to.
 *
 * ERCOT publishes by the hour what the farms could have made and what they made,
 * for the grid as one (src/lib/ercot-hours.ts). Its files go back a week, and
 * `scripts/capture/ercot.ts` has kept the hours since 19 December 2026. The
 * difference holds a little that nobody ordered, because a farm often gives slightly
 * less than it could. That part, a share of the output, comes off. For solar the
 * published limit also runs some minutes late (`differences`).
 *
 * An hour without a file has the EIA's output times the share that was lost at that
 * hour of the day in the same month, in the twelve months of the table.
 *
 * The table comes from ERCOT's record of every plant, which has the orders and opens
 * after 60 days (scripts/research/ercot_loss_by_plant.py). It also has where the
 * plants stand, so it divides each hour between the rows for the West and the East.
 */
const TABLE = join("data", "historical", "ercot-loss-by-month-hour.csv");
const CACHE_NAME = "ercot";
const FUELS = ["wind", "solar"] as const;
const PARTS = ["west", "east"] as const;
type Fuel = (typeof FUELS)[number];
type Part = (typeof PARTS)[number];

const HOUR_MS = 3_600_000;
/** A fuel whose newest hour is older than this has stopped, and keeps its last good rows. */
const MAX_AGE_MS = 4 * 24 * HOUR_MS;
/** How long to wait for ERCOT's files. The loader as a whole has 180 seconds. */
const ERCOT_WAIT_MS = 60_000;

/** Mean MW made and lost in the West and in the East, and short without an order in both, at one hour of the day (UTC) in one month. */
type Cell = Record<Part, { made: number; lost: number }> & { short: number };
export type LossTable = Map<string, Cell>;

const cellKey = (fuel: string, month: number, hour: number) => `${fuel}|${month}|${hour}`;

export function parseLossTable(text: string): LossTable {
  const table: LossTable = new Map();
  for (const row of parseDelimitedRows(text)) {
    const cell = {
      west: { made: Number(row.west_made_mw), lost: Number(row.west_lost_mw) },
      east: { made: Number(row.east_made_mw), lost: Number(row.east_lost_mw) },
      short: Number(row.short_mw),
    };
    table.set(cellKey(row.fuel, Number(row.month), Number(row.utc_hour)), cell);
  }
  if (table.size !== FUELS.length * 12 * 24) throw new Error(`ercot: ${table.size} lines in the table of shares`);
  return table;
}

/**
 * How far ERCOT's hourly limit for solar is behind, in hours: 11 minutes, fitted
 * on 20, 24 and 27 December 2026, days with hardly any cuts.
 */
const SOLAR_LIMIT_DELAY = 0.18;

/** Values that cannot be: a real output with a limit far below it, or a high limit with next to no output from the whole fleet. */
const isFault = (made: number, limit: number) => (made > 1000 && limit < made / 4) || (limit > 5000 && made < limit / 20);

/**
 * What was made in each counted hour, and the limit less that.
 *
 * With its delay the limit of solar is too low while the sun comes up, below the
 * output even, and as much too high while it goes down: 4.8 GWh each way on 27
 * December 2026. So each hour gets the delay times the change of the limit from its
 * start to its end. The limit at a full hour is worked out from the means of the
 * two hours before and the two after. An hour of solar without one beside it, such
 * as the newest, is left out.
 */
export function differences(fuel: Fuel, counted: Hours): { hour: string; made: number; over: number }[] {
  const hours = [...counted].flatMap(([hour, values]) => {
    const [gen, hsl] = [values[`${fuel}_gen`], values[`${fuel}_hsl`]];
    const [made, limit] = [Math.max(0, Number(gen)), Number(hsl)];
    return gen === "" || hsl === "" || isFault(made, limit) ? [] : [{ hour, start: Date.parse(`${hour}:00:00Z`), made, limit }];
  });
  if (fuel === "wind") return hours.map(({ hour, made, limit }) => ({ hour, made, over: limit - made }));

  const limits = new Map(hours.map(({ start, limit }) => [start, limit]));
  // One hour of night in the middle of a day is a fault too.
  const beside = (start: number) => Math.min(limits.get(start - HOUR_MS) ?? 0, limits.get(start + HOUR_MS) ?? 0);
  for (const { start, limit } of hours) if (beside(start) > 5000 && limit < beside(start) / 20) limits.delete(start);
  /** The limit at the full hour `at`, or undefined beside a gap. */
  const limitAt = (at: number): number | undefined => {
    const [a, b, c, d] = [-2, -1, 0, 1].map((n) => limits.get(at + n * HOUR_MS));
    if (b === undefined || c === undefined) return undefined;
    return a === undefined || d === undefined ? (b + c) / 2 : Math.max(0, (7 * (b + c) - (a + d)) / 12);
  };
  return hours.flatMap(({ hour, start, made, limit }) => {
    const [from, to] = [limitAt(start), limitAt(start + HOUR_MS)];
    if (from === undefined || to === undefined || !limits.has(start)) return [];
    return [{ hour, made, over: limit + SOLAR_LIMIT_DELAY * (to - from) - made }];
  });
}

interface Hour {
  utcTimestamp: string;
  made: number;
  lost: number;
  counted: boolean;
  cell: Cell;
}

const total = (cell: Cell, what: "made" | "lost") => cell.west[what] + cell.east[what];
/** MW as a share of what was made in the same hours of the table. */
const shareOfOutput = (cell: Cell, mw: number) => (total(cell, "made") > 0 ? mw / total(cell, "made") : 0);

/** Every hour of one fuel that has an output, in order: ERCOT's own where there is one, or else the EIA's. */
function hoursOf(fuel: Fuel, output: CurtailmentPoint[], counted: Hours, table: LossTable): Hour[] {
  const hours = new Map<string, Hour>();
  const cellAt = (utcTimestamp: string): Cell => {
    const at = new Date(utcTimestamp);
    return table.get(cellKey(fuel, at.getUTCMonth() + 1, at.getUTCHours()))!;
  };
  for (const { utcTimestamp, mw } of output) {
    const cell = cellAt(utcTimestamp);
    hours.set(utcTimestamp, { utcTimestamp, made: mw, lost: mw * shareOfOutput(cell, total(cell, "lost")), counted: false, cell });
  }
  for (const { hour, made, over } of differences(fuel, counted)) {
    const utcTimestamp = new Date(`${hour}:00:00Z`).toISOString();
    const cell = cellAt(utcTimestamp);
    const lost = Math.max(0, over - made * shareOfOutput(cell, cell.short));
    hours.set(utcTimestamp, { utcTimestamp, made, lost, counted: true, cell });
  }
  return [...hours.values()].sort((a, b) => (a.utcTimestamp < b.utcTimestamp ? -1 : 1));
}

/** 30 times the mean day, in TWh, so that an hour that is missing makes it no smaller. */
const thirtyDays = (profile: number[]): number => (profile.reduce((sum, gw) => sum + gw, 0) * 30) / 1000;

const PLACES: Record<Part, string> = { west: "ERCOT's load zone West (West Texas and the Panhandle)", east: "ERCOT's other load zones" };

function buildRow(fuel: Fuel, part: Part, window: Hour[]): RegionData {
  const share = (what: "made" | "lost") => ({ utcTimestamp, cell, ...hour }: Hour): CurtailmentPoint =>
    ({ utcTimestamp, mw: total(cell, what) > 0 ? (hour[what] * cell[part][what]) / total(cell, what) : 0 });
  const [lost, made] = [window.map(share("lost")), window.map(share("made"))];
  const [profile, generationProfile] = [timeOfDayAverageGW(lost), timeOfDayAverageGW(made)];
  const counted = window.filter((hour) => hour.counted).length;
  const last = window.at(-1)!.utcTimestamp;
  const estimate = counted === window.length ? "" :
    ` The other hours are the EIA's output (Form EIA-930, ERCO) × the share that farms were told to hold back at that hour in the same month a year before, in ERCOT's record of every plant.`;
  return {
    regionId: `ercot-${part}-${fuel}`,
    profile,
    latestProfile: latestCompleteUtcDayProfileGW(lost),
    totalTWh: thirtyDays(profile),
    peakGW: peakGW(lost),
    lastUpdated: last,
    lastSuccessAt: last,
    sourceNote:
      `${counted} of the ${window.length} hours are from ERCOT's own files: what its ${fuel} farms could have made, less what they made and the little that they fall short by without an order.${estimate} ` +
      `This row is ${PLACES[part]}: its part of each hour is that of the record of every plant.`,
    generationProfile,
    generationTotalTWh: thirtyDays(generationProfile),
    // Both are divided by the record of the year before, so their ratio is no finding about this part of the state.
    generationBasis: "derived-from-generation",
  };
}

/** The four rows. A fuel with too few hours for a 30-day total, or none of the last four days, has zeros, for which keepStoppedFuels has the last good row. */
export function buildErcotRows(output: FuelPoints, counted: Hours, table: LossTable, now = new Date()): Record<string, RegionData> {
  const windows = FUELS.map((fuel) => {
    const window = trailingDays(hoursOf(fuel, output[fuel], counted, table));
    return now.getTime() - Date.parse(window.at(-1)?.utcTimestamp ?? "") <= MAX_AGE_MS ? window : [];
  });
  const longest = windows.reduce((a, b) => (b.length > a.length ? b : a));
  if (longest.length < MIN_WINDOW_HOURS) throw new Error("ercot: too few recent hours of both fuels");
  const rows = FUELS.flatMap((fuel, i) => {
    const enough = windows[i].length >= MIN_WINDOW_HOURS;
    if (!enough) console.warn(`ercot: ${fuel} has output for ${windows[i].length} recent hours only`);
    return PARTS.map((part) => buildRow(fuel, part, enough ? windows[i] : longest.map((hour) => ({ ...hour, made: 0, lost: 0 }))));
  });
  return Object.fromEntries(rows.map((row) => [row.regionId, row]));
}

/** What ERCOT has now, over what is kept. Without an answer the kept hours do. */
async function countedHours(): Promise<Hours> {
  const kept = readKeptHours();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer in ${ERCOT_WAIT_MS / 1000} seconds`)), ERCOT_WAIT_MS);
  });
  try {
    return mergeHours(kept, await Promise.race([fetchErcotHours(), late]));
  } catch (err) {
    console.warn(`ercot: no new hours from ERCOT, ${kept.size} kept ones instead: ${(err as Error).message}`);
    return kept;
  } finally {
    clearTimeout(timer);
  }
}

/** The EIA's output, or none when it gives no answer: ERCOT's own hours can be enough. */
async function eiaOutput(): Promise<FuelPoints> {
  try {
    return await fetchEiaOutput("ERCO", true);
  } catch (err) {
    console.warn(`ercot: no output from the EIA: ${(err as Error).message}`);
    return { wind: [], solar: [] };
  }
}

export const run = async (): Promise<Record<string, RegionData>> => {
  const [output, counted] = await Promise.all([eiaOutput(), countedHours()]);
  return keepStoppedFuels(CACHE_NAME, buildErcotRows(output, counted, parseLossTable(readFileSync(TABLE, "utf8"))));
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, run, { regionTier: "live-domestic-anchored" })
    .then((data) => {
      process.stdout.write(JSON.stringify(data));
    })
    .catch((err) => {
      console.error("ercot loader failed", err);
      process.exit(1);
    });
}
