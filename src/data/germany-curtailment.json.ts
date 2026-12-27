/**
 * Renewable output that Germany's four transmission operators turned down, from
 * the redispatch measures they publish on netztransparenz.de.
 *
 * Source: https://ds.netztransparenz.de/api/v1/data/redispatch/{from}/{to}
 *   - OAuth2 client credentials, and at most two requests a second.
 *   - CSV with semicolons and German numbers ("1.234,5"). Times are UTC.
 *   - A cut of renewable output has PRIMAERENERGIEART "Erneuerbar" and RICHTUNG
 *     "Wirkleistungseinspeisung reduzieren".
 *   - When its servers are down it answers every request with 404.
 *
 * A row is one measure, with its start, its end and the energy it took out
 * (GESAMTE_ARBEIT_MWH). The energy is spread evenly from start to end. The
 * average power (MITTLERE_LEISTUNG_MW) is not used, because it leaves out the
 * pauses that a measure can have, and those are not listed.
 *
 * The window is the 30 days up to the day before yesterday. The operators
 * publish every day: a day after the end of September, October and November 2026
 * the month's total was within 0.02% of where it stood weeks later (see the
 * builds in data/historical/curtailment_history.parquet).
 *
 * The feed holds the measures for limits in the transmission grid. Those for
 * limits in the distribution grids, 35% of the total in 2025 by the regulator's
 * count, are not in it; germany-distribution.json.ts estimates them.
 *
 * Wind or solar: the feed does not say which was cut, so each hour's volume is
 * divided by what the two would have lost at last year's rates: their output in
 * that hour (SMARD) times LOSS_RATE. When SMARD cannot be read, the division is
 * that of the last build. The volumes are measured and the division is an
 * estimate, which is why the tier is T1b.
 *
 * The same output stands beside the losses. The division follows from it, so a
 * share of output lost would mostly return LOSS_RATE. Only where nearly all of
 * an operator's cuts are wind, as at TenneT and 50Hertz in winter, are they a
 * count of lost wind, and wind shows its share.
 */

import { pathToFileURL } from "url";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { abortInflightFetches, fetchJSON, fetchText } from "../lib/fetch.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { softStopMs } from "../lib/loader-deadline.js";
import { MIN_WINDOW_HOURS, thirtyDayWindow, timeOfDayAverageGW, totalTWh30d, zeroFilledPoints } from "../lib/profile.js";
import { withFallback, type LoaderBudget } from "../lib/resilient.js";
import { fetchSmardHourly, SMARD_SERIES, type SmardArea } from "../lib/smard.js";
import { solarProfile } from "../lib/typical-profiles.js";
import type { CurtailmentPoint, GenerationBasis, RegionData } from "../lib/types.js";
import { regionFromSeries } from "../lib/waste-status.js";

const CACHE_NAME = "germany-curtailment";
const TOKEN_URL = "https://identity.netztransparenz.de/users/connect/token";
const REDISPATCH_URL = "https://ds.netztransparenz.de/api/v1/data/redispatch";
const SCOPE = "ntpStatistic.read_all_public";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** An operator with no measure of any kind for this long may have stopped reporting. */
const QUIET_DAYS = 10;
/** The newest hour is one to two days old when the file is up to date. */
const STALE_AFTER_DAYS = 3;
/** Rows that cannot be read, and cuts under a fifth operator's name, are only logged up to this share of all. */
const NEGLIGIBLE_SHARE = 0.01;
/** From this part of an operator's cuts on, they pass for a count of lost wind. */
const NEARLY_ALL = 0.9;
/** Two tries for the token and two for the file, which holds 31 days, fit in the loader's 180 seconds. */
const TOKEN_TIMEOUT_MS = 20_000;
const FILE_TIMEOUT_MS = 60_000;
/** The most time to give SMARD, which normally sends all of it in a few seconds. */
const SMARD_LIMIT_MS = 60_000;

type Fuel = "wind" | "solar";
type Series = keyof typeof SMARD_SERIES;

interface Operator {
  /** Its regions are germany-<stem>-wind and germany-<stem>-solar. */
  stem: string;
  /** Its name in the feed (ANWEISENDER_UENB). */
  name: string;
  area: SmardArea;
  /** Output in its control area in 2025, TWh (SMARD). */
  output2025: Partial<Record<Series, number>>;
}

export const OPERATORS: readonly Operator[] = [
  { stem: "50hertz", name: "50Hertz", area: "50Hertz", output2025: { offshoreWind: 5.41, onshoreWind: 33.73, solar: 19.87 } },
  { stem: "amprion", name: "Amprion", area: "Amprion", output2025: { onshoreWind: 22.66, solar: 16.53 } },
  { stem: "tennet-de", name: "TenneT DE", area: "TenneT", output2025: { offshoreWind: 20.78, onshoreWind: 47.33, solar: 27.42 } },
  { stem: "transnetbw", name: "TransnetBW", area: "TransnetBW", output2025: { onshoreWind: 2.94, solar: 9.99 } },
];

/**
 * Energy cut in 2025 for limits in the transmission grid, per unit of output:
 * the regulator's volumes for all grids (SMARD, 30 March 2026) less the part for
 * the distribution grids, divided as in germany-distribution.json.ts. That
 * leaves 3,351 GWh of offshore wind, 1,602 of 3,225 of onshore wind and 1,043 of
 * 2,704 of solar. Output was 26.1, 106.5 and 74.1 TWh.
 */
export const LOSS_RATE: Record<Series, number> = { offshoreWind: 0.128, onshoreWind: 0.015, solar: 0.014 };

const FUEL: Record<Series, Fuel> = { offshoreWind: "wind", onshoreWind: "wind", solar: "solar" };

export interface Measure {
  operator: string;
  /** True for a cut of renewable output; false for every other redispatch measure. */
  renewableCut: boolean;
  startMs: number;
  endMs: number;
  mwh: number;
}

/** "1.234,56" is 1234.56. */
export function parseGermanDecimal(s: string): number {
  const n = Number(s.trim().replace(/\./g, "").replace(",", ".") || NaN);
  if (Number.isNaN(n)) throw new Error(`Cannot parse German decimal: "${s}"`);
  return n;
}

/** "31.12.2026" and "23:45", both UTC. */
export function parseGermanDateTime(date: string, time: string): number {
  const [day, month, year] = date.split(".").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const ms = Date.UTC(year, month - 1, day, hour, minute);
  if (Number.isNaN(ms)) throw new Error(`Cannot parse the time "${date} ${time}"`);
  return ms;
}

const COLUMNS = [
  "BEGINN_DATUM", "BEGINN_UHRZEIT", "ZEITZONE_VON", "ENDE_DATUM", "ENDE_UHRZEIT", "ZEITZONE_BIS",
  "RICHTUNG", "GESAMTE_ARBEIT_MWH", "ANWEISENDER_UENB", "PRIMAERENERGIEART",
] as const;

function readMeasure(line: string, names: readonly string[]): Measure {
  const cells = line.split(";");
  // A stray semicolon in a plant's name moves the columns after it.
  if (cells.length !== names.length) throw new Error(`it has ${cells.length} cells, not ${names.length}`);
  const cell = (name: (typeof COLUMNS)[number]) => cells[names.indexOf(name)].trim();
  for (const zone of [cell("ZEITZONE_VON"), cell("ZEITZONE_BIS")]) {
    if (zone !== "UTC") throw new Error(`its times are in "${zone}", not UTC`);
  }
  const renewableCut =
    cell("PRIMAERENERGIEART") === "Erneuerbar" && cell("RICHTUNG").startsWith("Wirkleistungseinspeisung reduzieren");
  return {
    operator: cell("ANWEISENDER_UENB"),
    renewableCut,
    startMs: parseGermanDateTime(cell("BEGINN_DATUM"), cell("BEGINN_UHRZEIT")),
    endMs: parseGermanDateTime(cell("ENDE_DATUM"), cell("ENDE_UHRZEIT")),
    mwh: renewableCut ? parseGermanDecimal(cell("GESAMTE_ARBEIT_MWH")) : 0,
  };
}

/** The file's measures without the odd row that cannot be read. Throws when more than a few cannot. */
export function parseMeasures(csv: string): Measure[] {
  const [header = "", ...lines] = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim() !== "");
  const names = header.split(";").map((name) => name.trim());
  const missing = COLUMNS.filter((name) => !names.includes(name));
  if (missing.length > 0) throw new Error(`redispatch CSV has no column ${missing.join(", ")}`);

  const measures: Measure[] = [];
  const problems: string[] = [];
  for (const line of lines) {
    try {
      measures.push(readMeasure(line, names));
    } catch (err) {
      problems.push((err as Error).message);
    }
  }
  if (problems.length > 0) {
    const summary = `${problems.length} of ${lines.length} rows cannot be read; the first: ${problems[0]}`;
    if (problems.length > NEGLIGIBLE_SHARE * lines.length) throw new Error(`redispatch CSV: ${summary}`);
    console.warn(`[${CACHE_NAME}] ${summary}`);
  }
  return measures;
}

/** MWh taken out in each hour, by the hour's start, with each measure's energy spread evenly over its length. */
export function hourlyMwh(measures: readonly Measure[]): Map<number, number> {
  const hourly = new Map<number, number>();
  const add = (hour: number, mwh: number) => hourly.set(hour, (hourly.get(hour) ?? 0) + mwh);
  for (const { startMs, endMs, mwh } of measures) {
    const firstHour = Math.floor(startMs / HOUR_MS) * HOUR_MS;
    if (endMs <= startMs) {
      add(firstHour, mwh);
      continue;
    }
    for (let hour = firstHour; hour < endMs; hour += HOUR_MS) {
      const overlap = Math.min(endMs, hour + HOUR_MS) - Math.max(startMs, hour);
      add(hour, (mwh * overlap) / (endMs - startMs));
    }
  }
  return hourly;
}

/** One operator's hourly output for each of its series, in MWh by the hour's start. */
export type HourlyOutput = Partial<Record<Series, ReadonlyMap<number, number>>>;

const TYPICAL_SOLAR_DAY = (() => {
  // Solar noon at 10 degrees east is at 11:20 UTC.
  const profile = solarProfile(11.33, 1);
  const sum = profile.reduce((a, b) => a + b, 0);
  return profile.map((gw) => gw / sum);
})();

function windShareOf(loss: (series: Series) => number | undefined, series: readonly Series[]): number | undefined {
  let wind = 0;
  let all = 0;
  for (const s of series) {
    const mwh = loss(s);
    if (mwh === undefined) return undefined;
    all += mwh;
    if (FUEL[s] === "wind") wind += mwh;
  }
  return all > 0 ? wind / all : undefined;
}

/** Wind's part of an operator's cuts by UTC hour, in its last good records. Undefined for an hour without a cut. */
function windSharesOf(wind?: RegionData, solar?: RegionData): (number | undefined)[] {
  return Array.from({ length: 24 }, (_, hour) => {
    const [w, s] = [wind?.profile[hour] ?? 0, solar?.profile[hour] ?? 0];
    return w + s > 0 ? w / (w + s) : undefined;
  });
}

/**
 * Wind's part of what an operator cut in one hour, from 0 to 1. An hour that
 * SMARD has no output for gets the share of that hour in the last build
 * (`lastShares`), or else the shares of 2025: even wind and a typical solar day.
 */
export function windShare(
  operator: Operator,
  output: HourlyOutput | undefined,
  hourMs: number,
  lastShares: readonly (number | undefined)[] = [],
): number {
  const series = Object.keys(operator.output2025) as Series[];
  const inThatHour = windShareOf((s) => {
    const mwh = output?.[s]?.get(hourMs);
    return mwh === undefined ? undefined : mwh * LOSS_RATE[s];
  }, series);
  const hour = new Date(hourMs).getUTCHours();
  const known = inThatHour ?? lastShares[hour];
  if (known !== undefined) return known;
  return windShareOf((s) =>
    (operator.output2025[s] ?? 0) * LOSS_RATE[s] * (FUEL[s] === "solar" ? TYPICAL_SOLAR_DAY[hour] : 1 / 24), series) ?? 1;
}

/**
 * What the operator's wind or solar plants made in the hours of the window. SMARD
 * can lack some of them: the total is brought up to the whole window, and with
 * under MIN_WINDOW_HOURS hours the loss stands alone.
 */
function outputBeside(
  window: readonly CurtailmentPoint[],
  operator: Operator,
  output: HourlyOutput | undefined,
  fuel: Fuel,
  generationBasis: GenerationBasis,
): Partial<RegionData> {
  const series = (Object.keys(operator.output2025) as Series[]).filter((s) => FUEL[s] === fuel);
  const made = window.flatMap(({ utcTimestamp }) => {
    let mw = 0;
    for (const s of series) {
      const mwh = output?.[s]?.get(Date.parse(utcTimestamp));
      if (mwh === undefined) return [];
      mw += mwh;
    }
    return [{ utcTimestamp, mw }];
  });
  if (made.length < MIN_WINDOW_HOURS) return {};
  return {
    generationProfile: timeOfDayAverageGW(made),
    generationTotalTWh: totalTWh30d(made) * (window.length / made.length),
    generationBasis,
  };
}

export interface Period {
  startMs: number;
  endMs: number;
}

/**
 * The days to ask for: the 30 of the window, which ends with the day before
 * yesterday, and one more in front for the measures that run into the first.
 */
export function requestedPeriod(now: Date): Period {
  const endMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS - DAY_MS;
  return { startMs: endMs - 31 * DAY_MS, endMs };
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const sumMwh = (points: readonly CurtailmentPoint[]) => points.reduce((sum, p) => sum + p.mw, 0);

/**
 * The 30 days of every operator's two regions.
 *
 * An operator without a row of any kind keeps its last good records: the file
 * may have lost it, or give it another name. A total that may be short, because
 * the operator has gone quiet or the file has more than a few cuts under some
 * fifth name, is published as `degraded` with a note that says why. Without
 * either problem a zero is measured, also when only one fuel has it: solar,
 * when every cut fell at night.
 */
export function buildGermanyRegions(
  measures: readonly Measure[],
  output: Readonly<Record<string, HourlyOutput>>,
  { startMs, endMs }: Period,
  now: Date,
  lastGood: Readonly<Record<string, RegionData>> = {},
): Record<string, RegionData> {
  // One of the four orders something nearly every day, so days without any row
  // at the end of the file are days that are not published yet.
  const newestMs = measures.reduce((newest, m) => Math.max(newest, m.startMs), -Infinity);
  const publishedMs = Math.min(endMs, (Math.floor(newestMs / DAY_MS) + 1) * DAY_MS);

  const names = new Set(OPERATORS.map((o) => o.name));
  const cuts = measures.filter((m) => m.renewableCut && m.endMs > publishedMs - 30 * DAY_MS);
  const strays = cuts.filter((m) => !names.has(m.operator));
  const energyMwh = (list: readonly Measure[]) => list.reduce((sum, m) => sum + m.mwh, 0);
  if (strays.length > 0) {
    const others = [...new Set(strays.map((m) => m.operator || "nobody"))].join(", ");
    console.warn(`[${CACHE_NAME}] ${energyMwh(strays)} MWh of cuts left out, ordered by ${others}`);
  }
  const tooManyStrays = energyMwh(strays) > NEGLIGIBLE_SHARE * energyMwh(cuts);

  const regions: Record<string, RegionData> = {};
  for (const operator of OPERATORS) {
    const ids = { wind: `germany-${operator.stem}-wind`, solar: `germany-${operator.stem}-solar` };
    const own = measures.filter((m) => m.operator === operator.name);
    if (own.length === 0) {
      for (const id of Object.values(ids)) {
        regions[id] = keepLastGood(CACHE_NAME, id, lastGood, `has no measure under the name ${operator.name}`, now);
      }
      continue;
    }

    const cut = hourlyMwh(own.filter((m) => m.renewableCut));
    const points = thirtyDayWindow(zeroFilledPoints(cut, startMs, publishedMs, 1), `Germany, ${operator.name}`);
    const doubts: string[] = [];
    if (!own.some((m) => m.startMs >= publishedMs - QUIET_DAYS * DAY_MS)) {
      doubts.push(`It has published no measure of any kind for ${QUIET_DAYS} days, so some may be missing.`);
    }
    if (tooManyStrays) {
      const gwh = (energyMwh(strays) / 1000).toFixed(1);
      doubts.push(`The file also has ${gwh} GWh of cuts under a name that is none of the four, and some may belong here.`);
    }

    const itsOutput = output[operator.stem];
    const lastShares = windSharesOf(lastGood[ids.wind], lastGood[ids.solar]);
    const wind = points.map((p) => ({
      ...p,
      mw: p.mw * windShare(operator, itsOutput, Date.parse(p.utcTimestamp), lastShares),
    }));
    const solar = points.map((p, i) => ({ ...p, mw: p.mw - wind[i].mw }));
    const total = sumMwh(points);
    const division = itsOutput
      ? "by their output in that hour (SMARD) and their loss rates in 2025"
      : lastShares.some((share) => share !== undefined)
        ? "as in the last build, because this month's output (SMARD) could not be read"
        : "by their output and loss rates in 2025, because this month's output (SMARD) could not be read";

    const note = [
      `netztransparenz.de redispatch measures: renewable output that ${operator.name} turned down for limits in the ` +
        `transmission grid, ${day(Date.parse(points[0].utcTimestamp))} to ${day(publishedMs - 1)}.`,
      total === 0
        ? "The file lists none."
        : `The operator does not say which fuel was cut. Each hour is divided between wind and solar ${division}, ` +
          `so the split is an estimate: ${Math.round((100 * sumMwh(wind)) / total)}% wind.`,
      ...doubts,
    ].join(" ");

    const countsWind = doubts.length === 0 && sumMwh(wind) >= NEARLY_ALL * total;
    for (const [fuel, series] of [["wind", wind], ["solar", solar]] as const) {
      const id = ids[fuel];
      regions[id] = {
        ...regionFromSeries(id, series, note, { now, staleAfterDays: STALE_AFTER_DAYS }),
        ...outputBeside(points, operator, itsOutput, fuel,
          fuel === "wind" && countsWind ? "measured-independent" : "split-by-output"),
        ...(doubts.length > 0 && { sourceStatus: "degraded" as const }),
        ...(doubts.length === 0 && sumMwh(series) === 0 && { wasteStatus: "measured-zero" as const }),
      };
    }
  }
  return regions;
}

async function fetchMeasures({ startMs, endMs }: Period): Promise<Measure[]> {
  const clientId = process.env.NETZTRANSPARENZ_CLIENT_ID;
  const clientSecret = process.env.NETZTRANSPARENZ_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("NETZTRANSPARENZ_CLIENT_ID and NETZTRANSPARENZ_CLIENT_SECRET must be set");
  }
  const { access_token: token } = await fetchJSON<{ access_token?: string }>(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
      scope: SCOPE,
    }).toString(),
    timeoutMs: TOKEN_TIMEOUT_MS,
  });
  if (!token) throw new Error("netztransparenz.de sent no access_token");

  const at = (ms: number) => new Date(ms).toISOString().slice(0, 19);
  const csv = await fetchText(`${REDISPATCH_URL}/${at(startMs)}/${at(endMs - 1000)}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeoutMs: FILE_TIMEOUT_MS,
  });
  return parseMeasures(csv);
}

/**
 * Every operator's hourly output. One whose files cannot be read, or not within
 * `limitMs`, is left out and is divided as in the last build. At the limit every open
 * request of this process is stopped, so nothing else may be fetching.
 */
async function fetchOutput({ startMs, endMs }: Period, limitMs: number): Promise<Record<string, HourlyOutput>> {
  const output: Record<string, HourlyOutput> = {};
  const timer = setTimeout(() => abortInflightFetches(`SMARD took over ${Math.round(limitMs / 1000)} s`), limitMs);
  try {
    await mapWithConcurrency(OPERATORS, 2, async (operator) => {
      try {
        const own: HourlyOutput = {};
        for (const s of Object.keys(operator.output2025) as Series[]) {
          own[s] = await fetchSmardHourly(SMARD_SERIES[s], operator.area, startMs, endMs);
        }
        output[operator.stem] = own;
      } catch (err) {
        console.warn(`[${CACHE_NAME}] no output for ${operator.name} from SMARD: ${(err as Error).message}`);
      }
    });
  } finally {
    clearTimeout(timer);
  }
  console.warn(`[${CACHE_NAME}] SMARD gave the output of ${Object.keys(output).length} of ${OPERATORS.length} operators`);
  return output;
}

/** The measures first: they are the figures, and SMARD only divides them. */
export async function run(
  now = new Date(),
  budget: LoaderBudget = { deadlineMs: 0, startedAt: Date.now() },
): Promise<Record<string, RegionData>> {
  const period = requestedPeriod(now);
  const measures = await fetchMeasures(period);
  const softStop = softStopMs(budget.deadlineMs);
  const leftMs = softStop > 0 ? budget.startedAt + softStop - Date.now() : Infinity;
  const output = await fetchOutput(period, Math.max(0, Math.min(SMARD_LIMIT_MS, leftMs)));
  return buildGermanyRegions(measures, output, period, now, readLastGood(CACHE_NAME));
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, (budget) => run(new Date(), budget), {
    regionTier: "live-domestic-anchored",
    tagCached: (cached) =>
      Object.fromEntries(Object.entries(cached).map(([id, region]) => [id, { ...region, sourceStatus: "cached" as const }])),
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("germany-curtailment loader failed", err);
      process.exit(1);
    });
}
