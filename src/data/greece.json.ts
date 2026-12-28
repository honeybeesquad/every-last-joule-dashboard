/**
 * Wind and solar power that Greek plants were told not to make, mostly because
 * there was more of it than the country could use or sell.
 *
 * The grid operator IPTO (ADMIE) plans every day twice more after the market has
 * closed, and each plan (ISP) has a row "Energy Surplus" by the quarter-hour: what
 * plants have to leave out for the system to balance. The Green Tank, a think tank in
 * Athens, adds it up by the month, with the second plan for the first twelve hours of
 * a day and the third for the last twelve, the way the regulator does. So does this
 * loader, and for each month from December 2025 to October 2026 it gets the Green Tank's
 * volume to within rounding. The method:
 * https://thegreentank.gr/wp-content/uploads/2026/11/Methodology_Jan2026update_EN.pdf
 *
 * It is the operator's plan for the day, not a meter reading of it.
 */

import { pathToFileURL } from "node:url";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { fetchOutput, outputOf, withOutput, type EntsoeOutputSource, type Output } from "../lib/entsoe-output.js";
import { fetchBytes, fetchJSON } from "../lib/fetch.js";
import { notOlderThan, readLastGood } from "../lib/last-good.js";
import { MIN_WINDOW_HOURS } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { sunIsDown } from "../lib/solar-mask.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { regionFromSeries } from "../lib/waste-status.js";
import { readFirstSheet } from "../lib/xlsx.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";

/** Not "greece", which holds monthly volumes spread evenly. */
const CACHE_NAME = "greece-schedules";
const DOMAIN = "10YGR-HTSO-----Y";
const LIST_URL = "https://www.admie.gr/getOperationMarketFilewRange";

/** The market's clock, not the one in Athens: on the day in October with 25 hours the files have 02:00 twice. */
const TIME_ZONE = "Europe/Brussels";
const QUARTER_MS = 900_000;
const HALF_DAY_MS = 12 * 3_600_000;

const DAYS = 30;
/** Where a day has no plan, the 30 days reach back further, so their sum is still 30 days. */
const LIST_DAYS = 36;
const STALE_AFTER_DAYS = 4;
/** Two files each. */
const DAYS_AT_A_TIME = 3;

/**
 * GWh of wind and solar together by month, for the yearly figure. A new month takes the
 * place of the same month a year older. Up to October 2026 they are from the Green Tank's
 * bulletins, https://thegreentank.gr/en/trends_electricity_en/. November is from the same
 * files with this loader's sum (scripts/research/greece-lost-by-month.ts).
 */
export const LOST_GWH: Readonly<Record<string, number>> = {
  "2025-12": 4.2, "2026-01": 5.9, "2026-02": 208, "2026-03": 195.8, "2026-04": 475, "2026-05": 418.3,
  "2026-06": 298.3, "2026-07": 144.9, "2026-08": 158.6, "2026-09": 158.2, "2026-10": 250.4, "2026-11": 76.9,
};

/**
 * Nobody publishes the volumes by fuel. The consultancy Ricardo puts the loss of 2025 at
 * about 4% of what an average wind farm could have made and 10% for a solar plant. On
 * Ember's output for that year, 10.5 TWh of wind and 11.5 of solar, that is 0.44 and 1.28
 * TWh: a quarter and three quarters.
 */
const WIND_SHARE = 0.25;

/** GWh of the twelve months in LOST_GWH that fell in the dark, by the same script. */
const DARK_GWH = 43.6;

const YEAR_GWH = Object.values(LOST_GWH).reduce((sum, gwh) => sum + gwh, 0);

/** In the dark all of it is wind. By day wind has what makes up its quarter of the year: 24%. */
export const WIND_SHARE_BY_DAY = (WIND_SHARE * YEAR_GWH - DARK_GWH) / (YEAR_GWH - DARK_GWH);

export const ROWS: Readonly<Record<string, { wind: boolean; entsoe: EntsoeOutputSource }>> = {
  "greece-wind": { wind: true, entsoe: { domain: DOMAIN, psrTypes: ["B19"] } },
  "greece-solar": { wind: false, entsoe: { domain: DOMAIN, psrTypes: ["B16"] } },
};

/** Corfu, Thrace, Rhodes and the Peloponnese. It is dark when the sun is down at all four. */
const CORNERS = [{ lat: 39.6, lon: 19.8 }, { lat: 41.5, lon: 26.5 }, { lat: 36.2, lon: 28 }, { lat: 36.8, lon: 21.7 }];

export type Plan = "ISP2" | "ISP3";

interface ListedFile {
  file_path: string;
  file_fromdate: string;
  file_published: string;
}

/** "28.12.2026 12:30" in an order that sorts. */
const sortable = (date: string): string => date.replace(/^(\d\d)\.(\d\d)\.(\d{4})/, "$3-$2-$1");

/** The newest file for each day (YYYY-MM-DD) of a list. */
export function newestByDay(files: readonly ListedFile[]): Map<string, string> {
  const oldestFirst = [...files].sort((a, b) => sortable(a.file_published).localeCompare(sortable(b.file_published)));
  return new Map(oldestFirst.map((file) => [sortable(file.file_fromdate), file.file_path]));
}

/**
 * MW that plants have to leave out in each quarter-hour that this plan counts for. The second
 * plan covers the whole day and the third the last twelve hours. Then comes the day's total.
 */
export function surplusPoints(rows: Map<number, Map<number, string>>, plan: Plan, day: string): CurtailmentPoint[] {
  const noonMs = zonedDayStartMs(addDays(day, 1), TIME_ZONE) - HALF_DAY_MS;
  const startMs = plan === "ISP2" ? zonedDayStartMs(day, TIME_ZONE) : noonMs;
  const count = plan === "ISP2" ? (noonMs - startMs) / QUARTER_MS : HALF_DAY_MS / QUARTER_MS;
  // The name is a heading further down as well, without numbers.
  const row = [...rows.values()].find((cells) => cells.get(0)?.trim() === "Energy Surplus" && Number.isFinite(Number.parseFloat(cells.get(1) ?? "")));
  if (!row) throw new Error(`Greece ${plan} ${day}: no row for the energy surplus`);
  // The clock's changes are before noon, so the number of quarter-hours in the file proves the day's length.
  const quarters = plan === "ISP2" ? count + HALF_DAY_MS / QUARTER_MS : count;
  const total = Math.max(...row.keys());
  if (total !== quarters + 1) throw new Error(`Greece ${plan} ${day}: ${total - 1} quarter-hours, not ${quarters}`);
  return Array.from({ length: count }, (_, i) => {
    const mw = Number(row.get(i + 1));
    if (!row.get(i + 1) || !Number.isFinite(mw)) throw new Error(`Greece ${plan} ${day}: no number for quarter-hour ${i + 1}`);
    // A surplus is below zero. Above it the system is short, and no plant is told to stop.
    return { utcTimestamp: new Date(startMs + i * QUARTER_MS).toISOString(), mw: Math.max(0, -mw), intervalHours: 0.25 };
  });
}

/**
 * The quarter-hours of a day from both its plans, for the newest `most` days that have them, oldest first.
 * A day with a plan that cannot be read is left out, and an older one takes its place.
 */
export async function newestDays(
  days: readonly string[],
  most: number,
  readDay: (day: string) => Promise<CurtailmentPoint[]>,
): Promise<CurtailmentPoint[]> {
  const waiting = [...days].sort().reverse();
  const read: Array<{ day: string; points: CurtailmentPoint[] }> = [];
  while (read.length < most && waiting.length > 0) {
    const batch = await mapWithConcurrency(waiting.splice(0, most - read.length), DAYS_AT_A_TIME, async (day) => {
      try {
        return [{ day, points: await readDay(day) }];
      } catch (err) {
        console.warn(`greece: ${day} left out, ${(err as Error).message}`);
        return [];
      }
    });
    read.push(...batch.flat());
  }
  return read.sort((a, b) => a.day.localeCompare(b.day)).flatMap(({ points }) => points);
}

/** The surplus from `first` to `last`, on the newest `most` days with both plans. */
export async function fetchSurplus(first: string, last: string, most = 366): Promise<CurtailmentPoint[]> {
  const [second, third] = await Promise.all((["ISP2", "ISP3"] as const).map(async (plan) =>
    newestByDay(await fetchJSON<ListedFile[]>(`${LIST_URL}?dateStart=${first}&dateEnd=${last}&FileCategory=${plan}ISPResults`))));
  const read = async (url: string, plan: Plan, day: string) => surplusPoints(readFirstSheet(await fetchBytes(url)), plan, day);
  return newestDays([...second.keys()].filter((day) => third.has(day)), most, async (day) =>
    (await Promise.all([read(second.get(day)!, "ISP2", day), read(third.get(day)!, "ISP3", day)])).flat());
}

/** Whether the sun is down all over Greece halfway through the quarter-hour. */
export function isDark(point: CurtailmentPoint): boolean {
  return sunIsDown(new Date(Date.parse(point.utcTimestamp) + QUARTER_MS / 2), CORNERS);
}

/** A row's part of the surplus: about a quarter for wind by day, and all of it in the dark. */
export function fuelPoints(points: readonly CurtailmentPoint[], wind: boolean): CurtailmentPoint[] {
  return points.map((point) => {
    const windShare = isDark(point) ? 1 : WIND_SHARE_BY_DAY;
    return { ...point, mw: point.mw * (wind ? windShare : 1 - windShare) };
  });
}

export function buildGreekRow(id: string, surplus: readonly CurtailmentPoint[], output: Output | undefined, now: Date): RegionData {
  const { wind } = ROWS[id];
  const hours = surplus.reduce((sum, point) => sum + point.intervalHours!, 0);
  if (hours < MIN_WINDOW_HOURS) throw new Error(`${id}: ${hours} hours of plans, and a 30-day total needs ${MIN_WINDOW_HOURS}`);
  const share = (part: number) => `${Math.round((wind ? part : 1 - part) * 100)}%`;
  const record: RegionData = {
    ...regionFromSeries(
      id,
      fuelPoints(surplus, wind),
      "The grid operator IPTO's plans for each day: wind and solar output that plants have to leave out, by the quarter-hour, added up " +
        `as the Green Tank does. This row has ${share(WIND_SHARE_BY_DAY)} of it by day${wind ? " and all of it in the dark" : ""}, which makes ${share(WIND_SHARE)} of a year, a consultancy's estimate for 2025.`,
      { now, staleAfterDays: STALE_AFTER_DAYS },
    ),
    annualWasteTWh: (YEAR_GWH * (wind ? WIND_SHARE : 1 - WIND_SHARE)) / 1000,
  };
  return withOutput(record, output);
}

export async function loadGreece(now = new Date(), fetchDays = fetchSurplus): Promise<Record<string, RegionData>> {
  const lastGood = readLastGood(CACHE_NAME);
  const today = zonedDay(now.getTime(), TIME_ZONE);
  const surplus = await fetchDays(addDays(today, 1 - LIST_DAYS), today, DAYS);
  return Object.fromEntries(await Promise.all(Object.entries(ROWS).map(async ([id, { entsoe }]) => [
    id,
    // Without this, a newest day that one build cannot read would take back what an earlier build had.
    notOlderThan(lastGood[id], buildGreekRow(id, surplus, await fetchOutput(id, entsoe, outputOf(lastGood[id])), now)),
  ])));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(CACHE_NAME, () => loadGreece(), { regionTier: "live-domestic-anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error(`${CACHE_NAME} loader failed`, err);
      process.exit(1);
    });
}
