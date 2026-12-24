/**
 * Wind and solar cut in Poland on the system operator's instruction, measured
 * per quarter hour.
 *
 * Source: PSE's report on non-market redispatch of wind farms and solar plants
 * (poze-redoze), open, no key:
 *   https://raporty.pse.pl/  ·  https://api.raporty.pse.pl/
 * Four series in MW, negative for a cut and null when there was none: wind and
 * solar, each cut to keep supply and demand in balance (*_red_balance) or
 * because of the network (*_red_network). dtime_utc is the END of the quarter
 * hour. The rows of 2025 come to 1,377 GWh, against 1,376 in Forum Energii's
 * count.
 *
 * Every quarter hour has a row, so one without a row is a gap in the data and
 * is left out. PSE makes a day's rows the day before, empty, and writes to them
 * only if it orders a cut. A quiet spell therefore looks the same as a report
 * that is no longer filled in. It is taken for a quiet one only if spells that
 * long are known at that time of year, and beside PSE's own count of wind and
 * solar output for the same quarter hours (his-wlk-cal).
 *
 * Not in it: cuts ordered by the distribution companies (27 of 749 GWh in 2024,
 * according to the regulator, URE) and plants that stop by themselves at
 * negative prices.
 *
 * Replaces ENTSO-E generation × 2% (wind) and × 1% (solar). The measured cuts
 * are far more seasonal: 351 GWh in April 2026 and 6 GWh in November.
 */
import { pathToFileURL } from "node:url";
import { fetchJSON } from "../lib/fetch.js";
import { timeOfDayAverageGW, totalTWh30d } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { measuredWasteRegion, tooQuiet } from "../lib/waste-status.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";

const API = "https://api.raporty.pse.pl/api";
const POLAND = "Europe/Warsaw";
const WINDOW_DAYS = 30;
const QUARTER_HOUR_MS = 15 * 60_000;
/** The window has 2,880 quarter hours, give or take a clock change. */
const MIN_ROWS = 2_700;
const STALE_AFTER_DAYS = 3;

/**
 * How many days in a row without a cut can be real. The most on record: 3 from
 * April to September of 2025 and 2026, 10 in October (2024) and 30 in winter
 * (to 18 December 2024).
 */
function longestQuietDays(day: string): number {
  const month = Number(day.slice(5, 7));
  if (month >= 4 && month <= 9) return 5;
  return month === 10 ? 14 : Infinity;
}

const SERIES = ["wi_red_balance", "wi_red_network", "pv_red_balance", "pv_red_network"] as const;

export type RedispatchRow = { dtime_utc: string } & Record<(typeof SERIES)[number], number | null>;
/** Wind and solar output, MW averaged over the quarter hour. */
export type OutputRow = { dtime_utc: string; wi: number | null; pv: number | null };

export function buildPoland(
  redispatch: RedispatchRow[],
  output: OutputRow[],
  lastDay: string,
  now: Date,
): Record<string, RegionData> {
  const firstDay = addDays(lastDay, 1 - WINDOW_DAYS);
  const startMs = zonedDayStartMs(firstDay, POLAND);
  const endMs = zonedDayStartMs(addDays(lastDay, 1), POLAND);

  /** One report's rows in the window, by the start of their quarter hour, oldest first. */
  const inWindow = <Row extends { dtime_utc: string }>(report: string, rows: Row[]): Array<[number, Row]> => {
    const byStart = new Map<number, Row>();
    for (const row of rows) {
      const t = Date.parse(`${row.dtime_utc.replace(" ", "T")}Z`) - QUARTER_HOUR_MS;
      if (t >= startMs && t < endMs) byStart.set(t, row);
    }
    if (byStart.size < MIN_ROWS) {
      throw new Error(`PSE ${report}: ${byStart.size} quarter hours from ${firstDay} to ${lastDay}, need ${MIN_ROWS}`);
    }
    return [...byStart].sort(([a], [b]) => a - b);
  };
  const series = <Row>(rows: Array<[number, Row]>, mw: (row: Row) => number): CurtailmentPoint[] =>
    rows.map(([t, row]) => ({ utcTimestamp: new Date(t).toISOString(), mw: mw(row), intervalHours: 0.25 }));

  // null is no cut. A series that is not there, or above zero, is a change of format.
  const changed = SERIES.find((name) => redispatch.some((row) => row[name] === undefined || Number(row[name]) > 0));
  if (changed) throw new Error(`PSE poze-redoze: ${changed} is missing or above zero`);

  const orders = inWindow("poze-redoze", redispatch);
  const measured = inWindow("his-wlk-cal", output.filter((row) => Number.isFinite(row.wi) && Number.isFinite(row.pv)));
  const wind = series(orders, (row) => Math.max(0, -((row.wi_red_balance ?? 0) + (row.wi_red_network ?? 0))));
  const solar = series(orders, (row) => Math.max(0, -((row.pv_red_balance ?? 0) + (row.pv_red_network ?? 0))));

  const window = Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(firstDay, i));
  const daysWithCut = new Set(
    [...wind, ...solar].filter(({ mw }) => mw > 0).map(({ utcTimestamp }) => zonedDay(Date.parse(utcTimestamp), POLAND)),
  );
  const quiet = tooQuiet(window, (day) => daysWithCut.has(day), longestQuietDays);
  if (quiet === "open") {
    const lastCut = [...daysWithCut].sort().at(-1) ?? `before ${firstDay}`;
    throw new Error(`PSE poze-redoze: the last cut was ${lastCut}, too long before ${lastDay} for the time of year`);
  }

  const region = (id: string, kind: string, cuts: CurtailmentPoint[], generation: CurtailmentPoint[]): RegionData => ({
    ...measuredWasteRegion(
      id,
      cuts,
      `PSE non-market redispatch (poze-redoze): ${kind} cut on the system operator's instruction, ` +
        `for balance or the network, per quarter hour, ${firstDay} to ${lastDay}. ` +
        `Generation is PSE's own count for the same days (his-wlk-cal).`,
      { now, staleAfterDays: STALE_AFTER_DAYS, mayHaveGaps: quiet === "closed" },
    ),
    generationProfile: timeOfDayAverageGW(generation),
    generationTotalTWh: totalTWh30d(generation),
    generationBasis: "measured-independent",
  });
  return {
    "poland-wind": region("poland-wind", "wind", wind, series(measured, (row) => row.wi ?? 0)),
    "poland-solar": region("poland-solar", "solar", solar, series(measured, (row) => row.pv ?? 0)),
  };
}

/** Every row of one PSE report for the days given, both included. */
async function fetchReport<Row>(report: string, columns: string, firstDay: string, lastDay: string): Promise<Row[]> {
  const query = new URLSearchParams({
    $select: columns,
    $filter: `business_date ge '${firstDay}' and business_date le '${lastDay}'`,
    $first: "5000",
  });
  const page = await fetchJSON<{ value?: Row[] }>(`${API}/${report}?${query}`);
  return page.value ?? [];
}

export async function loadPoland(now = new Date()): Promise<Record<string, RegionData>> {
  // Yesterday: the rows of today and tomorrow are there too, but still empty.
  const lastDay = addDays(zonedDay(now.getTime(), POLAND), -1);
  const firstDay = addDays(lastDay, 1 - WINDOW_DAYS);
  const [redispatch, output] = await Promise.all([
    fetchReport<RedispatchRow>("poze-redoze", ["dtime_utc", ...SERIES].join(","), firstDay, lastDay),
    fetchReport<OutputRow>("his-wlk-cal", "dtime_utc,wi,pv", firstDay, lastDay),
  ]);
  return buildPoland(redispatch, output, lastDay, now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("poland-curtailment", () => loadPoland(), { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("poland-curtailment loader failed", err);
      process.exit(1);
    });
}
