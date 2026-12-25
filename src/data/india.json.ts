/**
 * Wind and solar that India's grid operators tell plants to hold back.
 *
 * Grid-India's daily report counts these cuts by state, in two tables: one for the
 * limits of the grid in real time and one for emergencies. Cuts at plants with only
 * temporary access to the interstate grid are in neither. The relay reads the first
 * table (docs/ops/bangalore-nldc-relay.md). All cuts together are published as
 * national totals of a month or a quarter, so the volumes are on four rows:
 *
 * - Gujarat, Maharashtra and Rajasthan have their own daily count, from the first
 *   table.
 * - `india-grid-india` has what the national totals hold beyond those counts, so that
 *   the rows add up to the published totals.
 *
 * The first table has next to no cuts in the other states, but the second has, and it is
 * not published by state for most months. So these rows have no figure for the waste, only
 * the output, from the daily sheets of the Central Electricity Authority (CEA).
 *
 * docs/data-source-log.md, "India", has the reports.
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
const DAILY_REPORT = "india-nldc-remc-vre-daily.csv";
const NATIONAL_ID = "india-grid-india";

/** The states with a count of their own. */
export const COUNTED_IDS = ["india-gujarat", "india-maharashtra", "india-rajasthan"] as const;

/** The states, and groups of small ones, with an output sheet and no count. */
export const OUTPUT_ONLY_IDS = [
  "india-andhra-pradesh", "india-assam", "india-chhattisgarh", "india-east", "india-haryana", "india-himachal-pradesh",
  "india-karnataka", "india-kerala", "india-madhya-pradesh", "india-odisha", "india-punjab", "india-rest",
  "india-tamil-nadu", "india-telangana", "india-uttar-pradesh", "india-uttarakhand",
] as const;

/**
 * GWh cut in all of India by month, the latest for each month of the year.
 *
 * - April to June 2026: the government's answer to the Rajya Sabha of 28 July 2026 for
 *   solar, and CREA's count for wind, 323 GWh in the quarter, by the days of the month.
 *   These have every kind of cut.
 * - From July 2026 on: JMK Research's count of both tables, without the plants with
 *   temporary access.
 * - December 2025: JMK Research says "below 50" for each month of that winter, and the row
 *   takes the 50.
 */
const ALL_INDIA_GWH: Readonly<Record<string, number>> = {
  "2025-12": 50,
  "2026-04": 2417 + 106.5,
  "2026-05": 3235 + 110,
  "2026-06": 2481 + 106.5,
  "2026-07": 1166.52,
  "2026-08": 667.76,
  "2026-09": 378.52,
  "2026-10": 189.17,
  "2026-11": 824.74,
};

/**
 * GWh cut at plants on the interstate grid, after Ember. The counts of the three
 * states are for plants on the states' own grids, so none of it is theirs.
 */
const INTERSTATE_GWH: Readonly<Record<string, number>> = { "2026-Q1": 470 };

/** Wind was 478 of the 9,517 GWh beyond the three states from April to October 2026. */
const WIND_SHARE = 0.05;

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

/**
 * Groups of lines of the report, oldest first, without those that are the same as an
 * earlier one to the last digit, power and energy alike. A group without any cut stays.
 */
function withoutRepeats(groups: readonly Row[][]): Row[][] {
  const seen = new Set<string>();
  return groups.filter((rows) => {
    const cuts = rows.map((row) =>
      [row.entity_name, row.wind_max_mw, row.wind_curtailed_gwh, row.solar_max_mw, row.solar_curtailed_gwh].join(),
    );
    const text = cuts.sort().join("\n");
    const repeated = seen.has(text);
    if (rows.some((row) => Number(row.wind_curtailed_gwh) + Number(row.solar_curtailed_gwh) > 0)) seen.add(text);
    return !repeated;
  });
}

/**
 * A state's count for each day that has one. The report sometimes repeats an earlier day,
 * either in a single line or in the whole table. A repeated line is no count, and nor
 * are the zeros of a repeated table.
 */
export function dailyCounts(report: readonly Row[], id: string): Day[] {
  const tables = new Map<string, Row[]>();
  for (const row of report) tables.set(row.date, [...(tables.get(row.date) ?? []), row]);
  const lines = withoutRepeats([...tables.values()].sort(([a], [b]) => a.date.localeCompare(b.date)))
    .flat()
    .filter((row) => row.entity_kind === "re_state" && row.region_id === id);
  return daysOf(withoutRepeats(lines.map((line) => [line])).flat(), "wind_curtailed_gwh", "solar_curtailed_gwh");
}

/**
 * The volume of `length` days up to `last`. A day without a figure is taken to be like
 * the others, and at least half of the days must have one. In every 30 days from July
 * 2025 to December 2026, 19 or more had a count.
 */
function volumeUpTo(last: string, length: number, days: readonly Day[]): Volume {
  const known = days.filter(({ day }) => day > addDays(last, -length) && day <= last);
  if (known.length < length / 2) {
    throw new Error(`${known.length} of the ${length} days to ${last} have a figure, and it takes half of them`);
  }
  const gwh = (fuel: Fuel) => (known.reduce((sum, day) => sum + day[fuel], 0) * length) / known.length;
  return { day: last, days: known.length, wind: gwh("wind"), solar: gwh("solar") };
}

function lastThirtyDays(days: readonly Day[]): Volume {
  if (days.length === 0) throw new Error("no day has a figure");
  return volumeUpTo(days[days.length - 1].day, WINDOW_DAYS, days);
}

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

function countedState(id: string, month: Volume, now: Date): RegionData {
  const gwh = month.wind + month.solar;
  const gw = gwh / (WINDOW_DAYS * 24);
  return {
    regionId: id,
    profile: Array(24).fill(gw),
    latestProfile: null,
    totalTWh: gwh / 1000,
    peakGW: gw,
    ...upTo(month.day, REPORT_STALE_AFTER_DAYS, now),
    sourceNote:
      `Grid-India's daily report: ${amount(gwh)} of wind and solar cut for the limits of the grid in the 30 days to ${month.day}. ` +
      `${month.days} of these days have a count, and the others are taken to be like them. The report has no hours, so they are ` +
      "all the same. Emergency cuts, and cuts at plants with temporary access to the interstate grid, are on the row " +
      '"India, other cuts".',
    wasteStatus: gwh > 0 ? "measured" : "measured-zero",
    fuelShare: shares(month),
  };
}

function outputOnlyState(id: string, sheet: Volume, now: Date): RegionData {
  const fuels = sheet.wind > 0 ? "wind and solar" : "solar";
  const note =
    `Central Electricity Authority (CEA), daily sheets: ${amount(sheet.wind + sheet.solar)} of ${fuels} output in the ` +
    `30 days to ${sheet.day}, on typical hours. Cuts are published by state for a few months only. Any cuts here are in the ` +
    'national total on the row "India, other cuts".';
  return {
    ...unpublishedEmptyRegion(id, note),
    ...upTo(sheet.day, SHEET_STALE_AFTER_DAYS, now),
    ...output(sheet),
    fuelShare: shares(sheet),
  };
}

/** The national totals less the volumes of the three states, with the country's output beside them. */
function otherCuts(counts: readonly Day[][], sheets: readonly Volume[], now: Date): RegionData {
  const gwh = { ...INTERSTATE_GWH };
  for (const [month, total] of Object.entries(ALL_INDIA_GWH)) {
    const ofTheStates = counts.map((days) => volumeOfMonth(month, days));
    gwh[month] = Math.max(0, total - ofTheStates.reduce((sum, { wind, solar }) => sum + wind + solar, 0));
  }
  const cuts = (annualTWh: number) =>
    typicalHours({ wind: annualTWh * WIND_SHARE, solar: annualTWh * (1 - WIND_SHARE) });

  const sum = (fuel: Fuel) => sheets.reduce((total, sheet) => total + sheet[fuel], 0);
  const country = { wind: sum("wind"), solar: sum("solar") };
  // The sum is as old as its oldest part, and the record reads as stale with it.
  const oldest = sheets.map(({ day }) => day).sort()[0];
  const { lastSuccessAt, sourceStatus } = upTo(oldest, SHEET_STALE_AFTER_DAYS, now);
  const note =
    "Wind and solar cut in India beyond the daily counts of Gujarat, Maharashtra and Rajasthan: the government's answer to " +
    "parliament for April to June 2026, and counts of Grid-India's reports by CREA, Ember and JMK Research for the other months. " +
    "From July on, cuts at plants with temporary access to the interstate grid are missing, so it is a lower bound. " +
    "December 2025 is only known to be below 50 GWh, and is taken as 50.";
  const region = buildPublishedRegion(NATIONAL_ID, { gwh, shape: (annualTWh) => together(cuts(annualTWh)), note }, now);
  return {
    ...region,
    lastSuccessAt,
    sourceStatus,
    sourceNote:
      `${region.sourceNote} The output is the whole country's, from the daily sheets of the Central Electricity Authority (CEA): ` +
      `${amount(country.wind + country.solar)} in the 30 days to ${oldest}.`,
    annualWasteTWh: Object.values(gwh).reduce((total, part) => total + part, 0) / 1000,
    fuelShare: { solar: 1 - WIND_SHARE, wind: WIND_SHARE },
    fuelProfiles: cuts(region.totalTWh * (365 / WINDOW_DAYS)),
    ...output(country),
    generationBasis: "anchor-implied",
  };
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
  const report = parseDelimitedRows(read(DAILY_REPORT));
  const counts = COUNTED_IDS.map((id) => dailyCounts(report, id));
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
    ...COUNTED_IDS.map((id, state) => row(id, () => countedState(id, lastThirtyDays(counts[state]), now))),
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
