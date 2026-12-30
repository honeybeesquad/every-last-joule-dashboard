/**
 * Wind and solar that India's grid operators tell plants to hold back.
 *
 * Grid-India's daily report counts these cuts in two tables: one for the limits of the
 * grid in real time, mostly at plants on the states' own grids, and one for emergencies
 * (TRAS Down), at the pooling stations of the interstate grid. A third kind is in
 * neither: cuts at plants with only temporary access to the interstate grid.
 *
 * - Eight states have their own daily count, both tables together. A station counts for
 *   the state that it stands in.
 * - `india-grid-india` has what the published national totals hold beyond those counts.
 * - The other rows have no figure for the waste, only the output, from the daily sheets
 *   of the Central Electricity Authority (CEA).
 *
 * The relay reads the reports (docs/ops/bangalore-nldc-relay.md), and
 * docs/data-source-log.md, "India", has the sources.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseDelimitedRows } from "../lib/csv.js";
import { relayFreshness } from "../lib/freshness.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { withFallback } from "../lib/resilient.js";
import { hydroProfile, solarProfile } from "../lib/typical-profiles.js";
import type { RegionData } from "../lib/types.js";
import { unpublishedEmptyRegion } from "../lib/waste-status.js";
import { addDays } from "../lib/zoned-days.js";
import { buildPublishedRegion } from "./published-volumes.json.js";

const CACHE_NAME = "india";
const HISTORY = join(dirname(fileURLToPath(import.meta.url)), "../../data/historical");
const GRID_LIMITS = "india-nldc-remc-vre-daily.csv";
const EMERGENCIES = "india-nldc-tras-down-daily.csv";
const NATIONAL_ID = "india-grid-india";

/** The states with a count of their own. */
export const COUNTED_IDS = [
  "india-andhra-pradesh", "india-gujarat", "india-karnataka", "india-madhya-pradesh", "india-maharashtra",
  "india-rajasthan", "india-tamil-nadu", "india-telangana",
] as const;

/** The states, and groups of small ones, with an output sheet and no count. */
export const OUTPUT_ONLY_IDS = [
  "india-assam", "india-chhattisgarh", "india-east", "india-haryana", "india-himachal-pradesh", "india-kerala",
  "india-odisha", "india-punjab", "india-rest", "india-uttar-pradesh", "india-uttarakhand",
] as const;

/**
 * GWh of solar cut in all of India for any reason: the government's answer to the Rajya
 * Sabha of 28 July 2026.
 */
const ALL_SOLAR_CUTS_GWH: Readonly<Record<string, number>> = { "2026-04": 2417, "2026-05": 3235, "2026-06": 2481 };

/** GWh of wind and solar cut at plants on the interstate grid in January to March 2026, after Ember. */
const INTERSTATE_GWH = 470;
const INTERSTATE_MONTHS = ["2026-01", "2026-02", "2026-03"];

/** Months for which nothing is published beyond the two tables. They add nothing to the year. */
const NOTHING_PUBLISHED = ["2025-12", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

const WINDOW_DAYS = 30;
/** The report of a day comes out two to four days later, and some days have none. */
const REPORT_STALE_AFTER_DAYS = 10;
/** The sheets reach the repo a day or two late. A week without a new one means that they have stopped. */
const SHEET_STALE_AFTER_DAYS = 7;
/** More than any state makes in a day. Some sheets had a date's Excel number, 45944, in place of the energy. */
const MOST_GWH_A_DAY = 400;
/** 12:00 on the meridian of India's clock, 82.5° east. */
const SOLAR_NOON_UTC = 6.5;

type Row = Record<string, string>;
type Fuel = "wind" | "solar";
type ByFuel<T> = Record<Fuel, T>;
/** GWh of a day, by fuel. */
type Day = ByFuel<number> & { day: string };
/** GWh of a run of days up to `day`, by fuel, and how many of them had a figure. */
type Volume = Day & { days: number };

/** The days of a table with both amounts, oldest first. */
function daysOf(rows: readonly Row[], wind: string, solar: string): Day[] {
  return rows
    .map((row) => ({ day: row.date, wind: Number.parseFloat(row[wind]), solar: Number.parseFloat(row[solar]) }))
    .filter((day) => [day.wind, day.solar].every((gwh) => gwh >= 0 && gwh <= MOST_GWH_A_DAY))
    .sort((a, b) => a.day.localeCompare(b.day));
}

const POWER = ["wind_max_mw", "solar_max_mw"];
const POWER_AND_ENERGY = [...POWER, "wind_curtailed_gwh", "solar_curtailed_gwh"];

/**
 * Groups of lines of the report, oldest first, without those that are the same as an
 * earlier one to the last digit in all of `columns`. A group without any cut stays.
 */
function withoutRepeats(groups: readonly Row[][], columns: readonly string[]): Row[][] {
  const seen = new Set<string>();
  return groups.filter((rows) => {
    const text = rows.map((row) => [row.entity_name, ...columns.map((column) => row[column])].join()).sort().join("\n");
    const repeated = seen.has(text);
    if (rows.some((row) => Number(row.wind_curtailed_gwh) + Number(row.solar_curtailed_gwh) > 0)) seen.add(text);
    return !repeated;
  });
}

/** The report's lines of each day, oldest day first. */
function byDay(report: readonly Row[]): Row[][] {
  const groups = new Map<string, Row[]>();
  for (const row of report) {
    const group = groups.get(row.date);
    if (group) group.push(row);
    else groups.set(row.date, [row]);
  }
  return [...groups.values()].sort(([a], [b]) => a.date.localeCompare(b.date));
}

/**
 * A state's cuts for the limits of the grid, for each day that has a count. The report
 * sometimes repeats an earlier day, either in a single line or in the whole table. A
 * repeated line is no count, and nor are the zeros of a repeated table.
 */
export function gridLimitCounts(report: readonly Row[], id: string): Day[] {
  const lines = withoutRepeats(byDay(report), POWER_AND_ENERGY)
    .flat()
    .filter((row) => row.entity_kind === "re_state" && row.region_id === id);
  return daysOf(withoutRepeats(lines.map((line) => [line]), POWER_AND_ENERGY).flat(), "wind_curtailed_gwh", "solar_curtailed_gwh");
}

/**
 * A state's emergency cuts, for each day that has a count: the sum of its stations. The
 * three regional grids fill in their parts of the table apart, and any of them can repeat
 * an earlier day. The energy of a repeat can differ, where the relay's parser has shared
 * out what rounding took. An empty field is a figure that cannot be right, and adds nothing.
 * The parser leaves a state's lines out of a day when too much of them is wrong.
 */
export function emergencyCounts(report: readonly Row[], id: string): Day[] {
  const grid = report.find((row) => row.region_id === id)?.grid;
  const parts = byDay(report.filter((row) => row.grid === grid));
  return withoutRepeats(parts, POWER).flatMap((lines) => {
    const stations = lines.filter((row) => row.region_id === id);
    if (stations.length === 0) return [];
    const gwh = (column: string) => stations.reduce((sum, row) => sum + Number(row[column]), 0);
    return [{ day: lines[0].date, wind: gwh("wind_curtailed_gwh"), solar: gwh("solar_curtailed_gwh") }];
  });
}

/**
 * The volume of `length` days up to `last`. A day without a figure is taken to be like
 * the others, and at least half of the days must have one. In every 30 days from July
 * 2025 to December 2026, 19 or more had a count in either table.
 */
function volumeUpTo(last: string, length: number, days: readonly Day[]): Volume {
  const known = days.filter(({ day }) => day > addDays(last, -length) && day <= last);
  if (known.length < length / 2) {
    throw new Error(`${known.length} of the ${length} days to ${last} have a figure, and it takes half of them`);
  }
  const gwh = (fuel: Fuel) => (known.reduce((sum, day) => sum + day[fuel], 0) * length) / known.length;
  return { day: last, days: known.length, wind: gwh("wind"), solar: gwh("solar") };
}

function lastDay(days: readonly Day[]): string {
  if (days.length === 0) throw new Error("no day has a figure");
  return days[days.length - 1].day;
}

const lastThirtyDays = (days: readonly Day[]) => volumeUpTo(lastDay(days), WINDOW_DAYS, days);

/** `month` is "2026-11". */
function volumeOfMonth(month: string, days: readonly Day[]): Volume {
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return volumeUpTo(`${month}-${length}`, length, days);
}

/** GW by UTC hour from TWh a year. No source has hours: solar follows a typical solar day, and wind is even. */
function typicalHours({ wind, solar }: ByFuel<number>): ByFuel<number[]> {
  return { wind: hydroProfile(wind), solar: solarProfile(SOLAR_NOON_UTC, solar) };
}

const together = ({ wind, solar }: ByFuel<number[]>) => wind.map((gw, hour) => gw + solar[hour]);

/** An amount without any energy counts as solar, by far the larger fuel. */
function shares({ wind, solar }: ByFuel<number>): ByFuel<number> {
  const windShare = wind + solar > 0 ? wind / (wind + solar) : 0;
  return { solar: 1 - windShare, wind: windShare };
}

/** When a record's data ends, and whether that is too long ago. */
function upTo(day: string, staleAfterDays: number, now: Date) {
  const last = `${day}T00:00:00.000Z`;
  return { lastUpdated: last, lastSuccessAt: last, sourceStatus: relayFreshness(last, now, staleAfterDays) };
}

/** Thirty days of output, as a record has it. */
function output({ wind, solar }: ByFuel<number>) {
  const perYear = 365 / WINDOW_DAYS / 1000;
  return {
    generationProfile: together(typicalHours({ wind: wind * perYear, solar: solar * perYear })),
    generationTotalTWh: (wind + solar) / 1000,
  };
}

const amount = (gwh: number) => `${gwh.toLocaleString("en", { maximumFractionDigits: gwh < 100 ? 1 : 0 })} GWh`;

/** A state's days with a count, in each table. */
interface Counts {
  gridLimits: Day[];
  emergencies: Day[];
}

function countedState(id: string, { gridLimits, emergencies }: Counts, now: Date): RegionData {
  // Both tables are in one report, so the days that only one of them has are not read yet.
  const last = [lastDay(gridLimits), lastDay(emergencies)].sort()[0];
  const parts = [gridLimits, emergencies].map((days) => volumeUpTo(last, WINDOW_DAYS, days));
  const [limits, emergency] = parts.map(({ wind, solar }) => wind + solar);
  const cuts = { wind: parts[0].wind + parts[1].wind, solar: parts[0].solar + parts[1].solar };
  const gw = (limits + emergency) / (WINDOW_DAYS * 24);
  return {
    regionId: id,
    profile: Array(24).fill(gw),
    latestProfile: null,
    totalTWh: (limits + emergency) / 1000,
    peakGW: gw,
    ...upTo(last, REPORT_STALE_AFTER_DAYS, now),
    sourceNote:
      `Grid-India's daily report: ${amount(limits + emergency)} of wind and solar cut in the 30 days to ${last}, ` +
      `${amount(limits)} for the limits of the grid and ${amount(emergency)} in emergencies (TRAS Down). ` +
      `${Math.min(...parts.map(({ days }) => days))} of these days have a count, and the others are taken to be like them. ` +
      "Emergency cuts are counted by grid station, in the state where the station stands. The report has no hours, so " +
      "they are all the same. Cuts at plants with temporary access to the interstate grid are not in it.",
    wasteStatus: limits + emergency > 0 ? "measured" : "measured-zero",
    fuelShare: shares(cuts),
  };
}

function outputOnlyState(id: string, sheet: Volume, now: Date): RegionData {
  const fuels = sheet.wind > 0 ? "wind and solar" : "solar";
  const note =
    `Central Electricity Authority (CEA), daily sheets: ${amount(sheet.wind + sheet.solar)} of ${fuels} output in the ` +
    `30 days to ${sheet.day}, on typical hours. Grid-India's daily report has next to no cuts here, and says nothing of ` +
    "plants with temporary access to the interstate grid.";
  return {
    ...unpublishedEmptyRegion(id, note),
    ...upTo(sheet.day, SHEET_STALE_AFTER_DAYS, now),
    ...output(sheet),
    fuelShare: shares(sheet),
  };
}

/**
 * The time whose last 30 days stand for those of `now` in the row of the other cuts. Figures
 * are published for January to June. When half of the 30 days or more are in these months,
 * the others are taken to be like them, and with fewer there is no figure.
 */
function publishedWindow(now: Date): Date | undefined {
  const today = now.toISOString().slice(0, 10);
  const isPublished = (day: string) => Number(day.slice(5, 7)) <= 6;
  const window = Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(today, i - WINDOW_DAYS));
  const known = window.filter(isPublished).length;
  if (known === WINDOW_DAYS) return now;
  if (known < WINDOW_DAYS / 2) return undefined;
  const year = today.slice(0, 4);
  return new Date(isPublished(window[0]) ? `${year}-07-01T00:00:00Z` : `${year}-01-31T00:00:00Z`);
}

/** The national totals less the volumes of the eight states, with the country's output beside them. */
function otherCuts(counts: readonly Counts[], sheets: readonly Volume[], now: Date): RegionData {
  const gwh: Record<string, number> = Object.fromEntries(NOTHING_PUBLISHED.map((month) => [month, 0]));
  for (const [month, total] of Object.entries(ALL_SOLAR_CUTS_GWH)) {
    const counted = counts.flatMap(({ gridLimits, emergencies }) => [gridLimits, emergencies]);
    gwh[month] = Math.max(0, total - counted.reduce((sum, days) => sum + volumeOfMonth(month, days).solar, 0));
  }
  // Ember leaves out the plants on the states' own grids, where the first table has its cuts.
  const emergencies = INTERSTATE_MONTHS.flatMap((month) => counts.map((state) => volumeOfMonth(month, state.emergencies)));
  gwh["2026-Q1"] = Math.max(0, INTERSTATE_GWH - emergencies.reduce((sum, { wind, solar }) => sum + wind + solar, 0));
  const cuts = (annualTWh: number) => solarProfile(SOLAR_NOON_UTC, annualTWh);

  const sum = (fuel: Fuel) => sheets.reduce((total, sheet) => total + sheet[fuel], 0);
  const country = { wind: sum("wind"), solar: sum("solar") };
  // The sum is as old as its oldest part, and the record reads as stale with it.
  const oldest = sheets.map(({ day }) => day).sort()[0];
  const { lastSuccessAt, sourceStatus } = upTo(oldest, SHEET_STALE_AFTER_DAYS, now);
  const note =
    "Cuts in India beyond the daily counts of eight states, for the most part at solar plants with temporary access to the " +
    "interstate grid: the government's answer to parliament for solar in April to June 2026, and Ember's figure for January to " +
    "March. Nothing is published for July to December, so the year's total has only the other months.";
  const at = publishedWindow(now);
  const region = buildPublishedRegion(NATIONAL_ID, { gwh, shape: cuts, note }, at ?? now);
  const unpublished = unpublishedEmptyRegion(NATIONAL_ID, `${note} So there is no figure for the last 30 days.`);
  const { sourceNote } = at ? region : unpublished;
  return {
    ...(at ? region : { ...unpublished, ...upTo(oldest, SHEET_STALE_AFTER_DAYS, now), annualWasteTWh: region.annualWasteTWh }),
    lastSuccessAt,
    sourceStatus,
    sourceNote:
      `${sourceNote} The output is the whole country's, from the daily sheets of the Central Electricity Authority (CEA): ` +
      `${amount(country.wind + country.solar)} in the 30 days to ${oldest}.`,
    fuelShare: { solar: 1, wind: 0 },
    ...output(country),
    ...(at && { generationBasis: "anchor-implied" }),
  };
}

/** TWh cut in each counted state in the 365 days up to the newest report. The cuts of 30 days say little of a year. */
export function countedYears(read = (file: string) => readFileSync(join(HISTORY, file), "utf8")): Map<string, number> {
  const [gridLimits, emergencies] = [GRID_LIMITS, EMERGENCIES].map((file) => parseDelimitedRows(read(file)));
  const years = new Map<string, number>();
  for (const id of COUNTED_IDS) {
    const tables = [gridLimitCounts(gridLimits, id), emergencyCounts(emergencies, id)];
    try {
      const last = tables.map(lastDay).sort()[0];
      const volumes = tables.map((days) => volumeUpTo(last, 365, days));
      years.set(id, volumes.reduce((sum, { wind, solar }) => sum + wind + solar, 0) / 1000);
    } catch (err) {
      console.error(`${id} has no year: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return years;
}

/**
 * All of India's wind and solar rows. `read` gives the text of a file of
 * data/historical/. A row whose data are missing or too thin keeps its record in
 * `lastGood` and does not hold the others back.
 */
export function buildIndia(
  read = (file: string) => readFileSync(join(HISTORY, file), "utf8"),
  now = new Date(),
  lastGood: Readonly<Record<string, RegionData>> = {},
): Record<string, RegionData> {
  const [gridLimits, emergencies] = [GRID_LIMITS, EMERGENCIES].map((file) => parseDelimitedRows(read(file)));
  const counts = COUNTED_IDS.map((id) => ({
    gridLimits: gridLimitCounts(gridLimits, id),
    emergencies: emergencyCounts(emergencies, id),
  }));
  const sheet = (id: string) => {
    const days = daysOf(parseDelimitedRows(read(`${id}-gen-daily.csv`)), "wind_gwh", "solar_gwh");
    return lastThirtyDays(days);
  };
  const row = (id: string, build: () => RegionData) => {
    try {
      return build();
    } catch (err) {
      return keepLastGood(CACHE_NAME, id, lastGood, `failed (${err instanceof Error ? err.message : String(err)})`, now);
    }
  };
  const rows = [
    ...COUNTED_IDS.map((id, state) => row(id, () => countedState(id, counts[state], now))),
    ...OUTPUT_ONLY_IDS.map((id) => row(id, () => outputOnlyState(id, sheet(id), now))),
    row(NATIONAL_ID, () => otherCuts(counts, [...COUNTED_IDS, ...OUTPUT_ONLY_IDS].map(sheet), now)),
  ];
  return Object.fromEntries(rows.map((region) => [region.regionId, region]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(CACHE_NAME, async () => buildIndia(undefined, undefined, readLastGood(CACHE_NAME)), { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("india loader failed", err);
      process.exit(1);
    });
}
