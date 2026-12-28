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
import { readLastGood } from "../lib/last-good.js";
import { thirtyDayWindow } from "../lib/profile.js";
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
/** Where a day has no plan, the 30 days reach back further. */
const LIST_DAYS = 36;
const STALE_AFTER_DAYS = 4;
const REQUESTS_AT_A_TIME = 6;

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

/** The days from `first` to `last` that have both plans, with their quarter-hours in order. Only the newest `most` are read. */
export async function fetchSurplus(first: string, last: string, most = Infinity): Promise<CurtailmentPoint[]> {
  const plans: Plan[] = ["ISP2", "ISP3"];
  const lists = await Promise.all(plans.map(async (plan) =>
    newestByDay(await fetchJSON<ListedFile[]>(`${LIST_URL}?dateStart=${first}&dateEnd=${last}&FileCategory=${plan}ISPResults`))));
  const days = [...lists[0].keys()].filter((day) => lists[1].has(day)).sort().slice(-most);
  const files = days.flatMap((day) => plans.map((plan, i) => ({ day, plan, url: lists[i].get(day)! })));
  const points = await mapWithConcurrency(files, REQUESTS_AT_A_TIME, async ({ day, plan, url }) =>
    surplusPoints(readFirstSheet(await fetchBytes(url)), plan, day));
  return points.flat();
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
  const points = fuelPoints(surplus, wind);
  const share = (part: number) => `${Math.round((wind ? part : 1 - part) * 100)}%`;
  const record: RegionData = {
    ...regionFromSeries(
      id,
      thirtyDayWindow(points, id),
      "The grid operator IPTO's plans for each day: wind and solar output that plants have to leave out, by the quarter-hour, added up " +
        `as the Green Tank does. This row has ${share(WIND_SHARE_BY_DAY)} of it by day${wind ? " and all of it in the dark" : ""}, which makes ${share(WIND_SHARE)} of a year, a consultancy's estimate for 2025.`,
      { now, staleAfterDays: STALE_AFTER_DAYS },
    ),
    annualWasteTWh: (YEAR_GWH * (wind ? WIND_SHARE : 1 - WIND_SHARE)) / 1000,
  };
  return withOutput(record, output);
}

export async function loadGreece(now = new Date()): Promise<Record<string, RegionData>> {
  const lastGood = readLastGood(CACHE_NAME);
  const today = zonedDay(now.getTime(), TIME_ZONE);
  const surplus = await fetchSurplus(addDays(today, 1 - LIST_DAYS), today, DAYS);
  return Object.fromEntries(await Promise.all(Object.entries(ROWS).map(async ([id, { entsoe }]) => [
    id,
    buildGreekRow(id, surplus, await fetchOutput(id, entsoe, outputOf(lastGood[id])), now),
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
