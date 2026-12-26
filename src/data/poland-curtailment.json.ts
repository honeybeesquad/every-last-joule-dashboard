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
 * that is no longer filled in. So the loader reads the cuts of the last 90 days,
 * and throws once wind or solar has gone much longer without one than it ever
 * has at that time of year. A shorter spell counts as zero, beside PSE's own
 * count of output for the same quarter hours (his-wlk-cal).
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
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { endOfOverlongQuiet, measuredWasteRegion } from "../lib/waste-status.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";

const API = "https://api.raporty.pse.pl/api";
const POLAND = "Europe/Warsaw";
const WINDOW_DAYS = 30;
/** Days of cuts to read, to see when a quiet spell began: more than any spell that is taken for real. */
const LOOKBACK_DAYS = 90;
const QUARTER_HOUR_MS = 15 * 60_000;
/** The window has 2,880 quarter hours, give or take a clock change. */
const MIN_ROWS = 2_700;
const STALE_AFTER_DAYS = 3;

type Fuel = "wind" | "solar";

/**
 * The most days in a row without a cut that are taken for real: about half as
 * many again as the longest spell since October 2024. That was, from April to
 * September, in October and in winter, 13, 10 and 30 days for wind and 5, 14 and
 * 52 for solar.
 */
function longestQuietDays(fuel: Fuel, day: string): number {
  const month = Number(day.slice(5, 7));
  const winter = month <= 3 || month >= 11;
  if (fuel === "wind") return winter ? 45 : 20;
  return winter ? 75 : month === 10 ? 21 : 8;
}

const CUT_SERIES = {
  wind: ["wi_red_balance", "wi_red_network"],
  solar: ["pv_red_balance", "pv_red_network"],
} as const;
const OUTPUT_SERIES = { wind: "wi", solar: "pv" } as const;
const SERIES = [...CUT_SERIES.wind, ...CUT_SERIES.solar];

export type RedispatchRow = { dtime_utc: string } & Record<(typeof SERIES)[number], number | null>;
/** Wind and solar output, MW averaged over the quarter hour. */
export type OutputRow = { dtime_utc: string; wi: number | null; pv: number | null };

export const quarterStart = (row: { dtime_utc: string }) => Date.parse(`${row.dtime_utc.replace(" ", "T")}Z`) - QUARTER_HOUR_MS;
/** What was cut in a quarter hour, for balance and the network together. */
export const cutMw = (row: RedispatchRow, fuel: Fuel) => CUT_SERIES[fuel].reduce((mw, name) => mw - (row[name] ?? 0), 0);

/** `redispatch` covers the 90 days to `lastDay` and `output` the last 30, which are the window. */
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
      const t = quarterStart(row);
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
  const lookback = Array.from({ length: LOOKBACK_DAYS }, (_, i) => addDays(lastDay, i + 1 - LOOKBACK_DAYS));

  const region = (fuel: Fuel): RegionData => {
    const daysWithCut = new Set(redispatch.filter((row) => cutMw(row, fuel) > 0).map((row) => zonedDay(quarterStart(row), POLAND)));
    const quietUntil = endOfOverlongQuiet(lookback, (day) => daysWithCut.has(day), (day) => longestQuietDays(fuel, day));
    if (quietUntil === lastDay) {
      const lastCut = [...daysWithCut].sort().at(-1) ?? `before ${lookback[0]}`;
      throw new Error(`PSE poze-redoze: the last cut to ${fuel} was ${lastCut}, too long before ${lastDay} for the time of year`);
    }
    return measuredWasteRegion(
      `poland-${fuel}`,
      series(orders, (row) => cutMw(row, fuel)),
      `PSE non-market redispatch (poze-redoze): ${fuel} cut on the system operator's instruction, ` +
        `for balance or the network, per quarter hour, ${firstDay} to ${lastDay}. ` +
        `Generation is PSE's own count for the same days (his-wlk-cal).`,
      {
        now,
        staleAfterDays: STALE_AFTER_DAYS,
        mayHaveGaps: quietUntil !== null && quietUntil >= firstDay,
        generation: series(measured, (row) => row[OUTPUT_SERIES[fuel]] ?? 0),
      },
    );
  };
  return { "poland-wind": region("wind"), "poland-solar": region("solar") };
}

/** Every row of one PSE report for the days given, both included. */
async function fetchReport<Row>(report: string, columns: string, firstDay: string, lastDay: string): Promise<Row[]> {
  const query = new URLSearchParams({
    $select: columns,
    $filter: `business_date ge '${firstDay}' and business_date le '${lastDay}'`,
    $first: "10000", // 90 days have 8,640 rows
  });
  const page = await fetchJSON<{ value?: Row[] }>(`${API}/${report}?${query}`);
  return page.value ?? [];
}

export const fetchRedispatch = (firstDay: string, lastDay: string) =>
  fetchReport<RedispatchRow>("poze-redoze", ["dtime_utc", ...SERIES].join(","), firstDay, lastDay);

export async function loadPoland(now = new Date()): Promise<Record<string, RegionData>> {
  // Yesterday: the rows of today and tomorrow are there too, but still empty.
  const lastDay = addDays(zonedDay(now.getTime(), POLAND), -1);
  const [redispatch, output] = await Promise.all([
    fetchRedispatch(addDays(lastDay, 1 - LOOKBACK_DAYS), lastDay),
    fetchReport<OutputRow>("his-wlk-cal", "dtime_utc,wi,pv", addDays(lastDay, 1 - WINDOW_DAYS), lastDay),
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
