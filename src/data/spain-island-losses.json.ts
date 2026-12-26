/**
 * Spain's island systems: Red Eléctrica's (REE's) output by day, and the part of
 * it that the islands' grids could not take ("energía renovable no integrable").
 *
 * Output: REData, no token, one request per electric system:
 *   https://apidatos.ree.es/en/datos/generacion/estructura-generacion
 *     ?time_trunc=day&geo_trunc=electric_system&geo_limit=canarias&geo_ids=8742
 *     ?time_trunc=day&geo_trunc=electric_system&geo_limit=baleares&geo_ids=8743
 *   - Daily totals (MWh). `time_trunc=hour` returns HTTP 400 on this widget,
 *     for the peninsula as well as the islands (probed 2026-11-18). The hours
 *     are therefore not measured: solar is a typical clear-sky shape centred
 *     on local solar noon, wind is flat.
 *   - Only settled days count. Asked for a range that ends today, REData
 *     returns a full-day figure for the day still in progress (seen at 10:30
 *     UTC on 2026-11-18), which cannot be a measured total. The window
 *     therefore ends two days before the fetch date (by UTC date, which is
 *     never later than REE's Madrid date), and a day must also appear in the
 *     system's "Total generation" row. The window is the 30 calendar days up
 *     to that cutoff; days REE has not published are not replaced by older
 *     ones.
 *
 * Lost energy:
 *   - Balearic Islands: REE's count by grid node and month, a PDF. All of it was
 *     on Menorca in the months read. The last 30 days are taken at the rate of
 *     the newest month. The count has the cuts for limits in the grid. REE's
 *     charts for May 2024 to February 2026 show no other cause there.
 *   - Canary Islands: nearly all of the loss is for balance, which the count by
 *     node leaves out. REE publishes the share that is lost by month
 *     (`CANARY_SHARE`), and each day takes the share of its month in the latest
 *     year with a figure. The share is for wind, solar, biogas and renewable
 *     waste together, so wind and solar have the same one here.
 *   docs/data-source-log.md has the documents.
 *
 * Both hosts sit behind a firewall that refuses requests at random with a 403.
 * A 403 is asked for again a few times; any other failure, and a 403 that
 * persists, falls back to the last-good snapshot through withFallback.
 *
 * Regions: canary-islands-wind, canary-islands-solar, balearic-islands-solar.
 * The Balearics report no wind row in REData at day resolution (about
 * 1.3 GWh in all of 2023), so there is no Balearic wind region. Ceuta and
 * Melilla are left out: REData's 2025 year totals show 0.0 and 0.1 GWh of
 * solar and no wind. El Hierro's "Hydroeolian" row (wind-pumped hydro) is not
 * added to Canary wind.
 */

import { pathToFileURL } from "url";
import { fetchBytes, fetchJSON } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { pdfToText } from "../lib/pdf-text.js";
import { withFallback } from "../lib/resilient.js";
import { solarProfile } from "../lib/typical-profiles.js";
import type { GenerationBasis, RegionData } from "../lib/types.js";

const CACHE_NAME = "spain-island-losses";

export const REDATA_BASE = "https://apidatos.ree.es/en/datos/generacion/estructura-generacion";
/** REData series ids, the same in every language and electric system. */
export const REDATA_WIND_ID = "10291";
export const REDATA_SOLAR_PV_ID = "1458";
export const REDATA_TOTAL_ID = "10296";

const DAY_MS = 86_400_000;
export const WINDOW_DAYS = 30;
/** Fewer settled days than this and the run fails over to the snapshot. */
export const MIN_WINDOW_DAYS = 25;
/**
 * Days before the fetch date that count as unsettled and are left out: the day
 * in progress and the day before it.
 */
export const SETTLE_LAG_DAYS = 2;
/** Days requested: the window plus the settle lag and some slack. */
const FETCH_DAYS = 40;
/**
 * Newest settled day older than this reads `degraded`. A healthy run's newest
 * day is two to three days old, so this trips when REE falls two days behind.
 */
export const STALE_AFTER_DAYS = 4;
/** Extra attempts after a bot-wall 403, and the wait before each (× attempt number). */
export const BOT_WALL_RETRIES = 5;
const BOT_WALL_WAIT_MS = 2000;

/** REE puts each new month at this address, and gives the one before it an address of its own. */
export const NODE_COUNT_URL = "https://api.esios.ree.es/documents/3387/download?locale=es";
/** 1 MB. The build allows 15 seconds by default. */
const DOWNLOAD_TIMEOUT_MS = 60_000;
/** A month is out within weeks of its end. If the newest one ended longer ago than this, the row reads `degraded`. */
export const STALE_COUNT_DAYS = 62;
/** Every month's Balearic table has had 30 nodes. Fewer means that it was not read in full. */
const MIN_NODES = 30;

/**
 * What the Canary Islands' grids could not take, in per cent of the renewable
 * output that was possible: the latest figure for each month. REE publishes them
 * as charts (https://api.esios.ree.es/documents/3916/download?locale=es), and
 * scripts/calibration/ree-island-shares.py measures the bars. The rows read
 * `degraded` once a month's figure is more than a year old.
 */
export const CANARY_SHARE: Readonly<Record<string, number>> = {
  "2025-03": 13.3, "2025-04": 19.35, "2025-05": 18.27, "2025-06": 19.01, "2025-07": 17.74, "2025-08": 13.7,
  "2025-09": 15.83, "2025-10": 14.33, "2025-11": 11.35, "2025-12": 9.8, "2026-01": 13.05, "2026-02": 17.88,
};

interface IslandFuel {
  regionId: string;
  redataId: string;
  kind: "wind" | "solar";
  /** What was lost in a year, in TWh. The loss changes with the month, so 30 days cannot be multiplied up. */
  annualWasteTWh: number;
}

export interface IslandSystem {
  label: string;
  geoLimit: string;
  geoId: number;
  /** UTC hour of local solar noon: 12 − longitude / 15. */
  solarNoonUtc: number;
  /** How the lost energy is found: from the share of each month, or from the newest monthly count. */
  lost: "share" | "count";
  fuels: IslandFuel[];
}

export const ISLAND_SYSTEMS: IslandSystem[] = [
  {
    label: "Canary Islands",
    geoLimit: "canarias",
    geoId: 8742,
    solarNoonUtc: 13.0,
    lost: "share",
    // The year 2025: REE's output of each month (REData) with the share of that month.
    fuels: [
      { regionId: "canary-islands-wind", redataId: REDATA_WIND_ID, kind: "wind", annualWasteTWh: 0.244 },
      { regionId: "canary-islands-solar", redataId: REDATA_SOLAR_PV_ID, kind: "solar", annualWasteTWh: 0.081 },
    ],
  },
  {
    label: "Balearic Islands",
    geoLimit: "baleares",
    geoId: 8743,
    solarNoonUtc: 11.8,
    lost: "count",
    // December 2025 to November 2026: twice the 15.5 GWh of the six months that were found.
    fuels: [{ regionId: "balearic-islands-solar", redataId: REDATA_SOLAR_PV_ID, kind: "solar", annualWasteTWh: 0.031 }],
  },
];

interface RedataValue {
  value?: number | null;
  datetime?: string;
}
interface RedataSeries {
  id?: string;
  type?: string;
  attributes?: { values?: RedataValue[] };
}
export interface RedataResponse {
  included?: RedataSeries[];
  errors?: { detail?: string }[];
}

/** Daily MWh keyed by REE's local calendar date (YYYY-MM-DD) for one series id. */
export function dailyMWh(body: RedataResponse, seriesId: string): Map<string, number> {
  const out = new Map<string, number>();
  const series = body.included?.find((s) => String(s.id) === seriesId);
  for (const v of series?.attributes?.values ?? []) {
    const day = typeof v.datetime === "string" ? v.datetime.slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    if (typeof v.value !== "number" || !Number.isFinite(v.value) || v.value < 0) continue;
    out.set(day, v.value);
  }
  return out;
}

export interface IslandWindow {
  /** Settled days in the window, oldest first. */
  days: string[];
  /** Output on each of `days`. */
  mwh: number[];
  sumMWh: number;
  /** `sumMWh` scaled to 30 days when the window holds fewer. */
  totalTWh30d: number;
}

/** The newest calendar day that counts as settled for a fetch made at `now`. */
export function lastSettledDay(now: Date): string {
  return ymd(new Date(now.getTime() - SETTLE_LAG_DAYS * DAY_MS));
}

/**
 * One technology's settled days in the `WINDOW_DAYS` calendar days ending on
 * `lastSettledDay(now)`: days in that span that both its own row and the
 * system's Total generation row carry. Fewer than `MIN_WINDOW_DAYS` throws.
 */
export function selectWindow(
  body: RedataResponse,
  seriesId: string,
  label: string,
  now: Date,
): IslandWindow {
  const total = dailyMWh(body, REDATA_TOTAL_ID);
  if (total.size === 0) {
    throw new Error(`REData ${label}: no Total generation series (id ${REDATA_TOTAL_ID})`);
  }
  const cutoff = lastSettledDay(now);
  const windowStart = ymd(
    new Date(now.getTime() - (SETTLE_LAG_DAYS + WINDOW_DAYS - 1) * DAY_MS),
  );
  const fuel = dailyMWh(body, seriesId);
  const days = Array.from(fuel.keys())
    .filter((day) => day >= windowStart && day <= cutoff && total.has(day))
    .sort();
  if (days.length < MIN_WINDOW_DAYS) {
    throw new Error(
      `REData ${label}: series ${seriesId} has ${days.length} settled days ` +
        `between ${windowStart} and ${cutoff}, need ${MIN_WINDOW_DAYS}`,
    );
  }
  const mwh = days.map((day) => fuel.get(day)!);
  const sumMWh = sum(mwh);
  return { days, mwh, sumMWh, totalTWh30d: ((sumMWh / days.length) * WINDOW_DAYS) / 1_000_000 };
}

/** A month of REE's count of the renewable output that the grid could not take. */
export interface MonthlyCount {
  /** "2026-11" */
  month: string;
  lostMWh: number;
}

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "2.054,74" */
const spanishNumber = (text: string) => Number(text.replaceAll(".", "").replace(",", "."));

/**
 * The Balearic total of REE's monthly document, which has a chart and then a
 * table for each island system. Each row of the table has a grid node, the
 * renewable output in the closing schedule, the lost energy, and the lost energy
 * in per cent of the node's and of the whole system's schedule.
 */
export function parseBalearicCount(text: string): MonthlyCount {
  const heading = new RegExp(`^\\s*(${MONTHS.join("|")}) de (20\\d\\d)\\s*$`, "m").exec(text);
  if (!heading) throw new Error("REE's count by grid node: no month found");
  const month = `${heading[2]}-${String(MONTHS.indexOf(heading[1]) + 1).padStart(2, "0")}`;

  const figure = "([\\d.]+,\\d\\d)";
  const node = new RegExp(`^(.+?)\\s+${figure}\\s+${figure}\\s+${figure} %\\s+${figure} %$`);
  const lost: number[] = [];
  let system = "";
  let inTable = false;
  for (const line of text.split("\n")) {
    const title = /por restricciones de red:\s*(\S.*)$/.exec(line);
    if (title) {
      system = title[1].trim();
      inTable = false;
    }
    inTable ||= line.includes("Programa de cierre");
    if (system !== "Baleares" || !inTable || !/\d,\d/.test(line)) continue;
    const row = node.exec(line.trim());
    if (!row) throw new Error(`REE's count by grid node: cannot read the row "${line.trim()}"`);
    const [scheduled, cut, share] = row.slice(2, 5).map(spanishNumber);
    if (scheduled > 0 && Math.abs((100 * cut) / scheduled - share) > 0.1) {
      throw new Error(`REE's count by grid node: ${row[1]} has ${cut} of ${scheduled} MWh and ${share}%, so the columns have changed`);
    }
    lost.push(cut);
  }
  if (lost.length < MIN_NODES) {
    throw new Error(`REE's count by grid node: ${lost.length} Balearic nodes in ${month}, need ${MIN_NODES}`);
  }
  return { month, lostMWh: sum(lost) };
}

interface LostEnergy {
  totalTWh30d: number;
  basis: GenerationBasis;
  note: string;
  /** The figure is older than it should be. */
  late: boolean;
}

/** Each day's output with the share that was lost in its month, in the latest year with a figure. */
function lostByShare({ days, mwh }: IslandWindow): LostEnergy {
  const months = days.map((day) =>
    Object.keys(CANARY_SHARE).filter((month) => month.slice(5) === day.slice(5, 7)).sort().at(-1)!);
  const yearOf = (date: string) => Number(date.slice(0, 4));
  const lostMWh = sum(months.map((month, i) => (mwh[i] * CANARY_SHARE[month]) / (100 - CANARY_SHARE[month])));
  const shares = [...new Set(months)].map((month) => `${CANARY_SHARE[month].toFixed(1)}% in ${monthName(month)}`).join(" and ");
  return {
    totalTWh30d: ((lostMWh / days.length) * WINDOW_DAYS) / 1_000_000,
    basis: "derived-from-generation",
    note:
      `REE's monthly share of possible renewable output that the islands' grids could not take: ${shares}, ` +
      "the latest found for this time of year. An estimate: wind and solar are given the same share",
    late: days.some((day, i) => yearOf(day) - yearOf(months[i]) > 1),
  };
}

/** The newest month's daily average, held for the whole window. */
function lostByCount({ month, lostMWh }: MonthlyCount, now: Date): LostEnergy {
  const [year, number] = month.split("-").map(Number);
  const startMs = Date.UTC(year, number - 1, 1);
  const endMs = Date.UTC(year, number, 1);
  return {
    totalTWh30d: (lostMWh * WINDOW_DAYS) / ((endMs - startMs) / DAY_MS) / 1_000_000,
    basis: "anchor-implied",
    note:
      `REE's monthly count of renewable output that the islands' grid could not take: ${(lostMWh / 1000).toFixed(1)} GWh ` +
      `in ${monthName(month)}, the newest month. The last 30 days are taken at the same rate`,
    late: now.getTime() - endMs > STALE_COUNT_DAYS * DAY_MS,
  };
}

function islandRegion(
  system: IslandSystem,
  fuel: IslandFuel,
  window: IslandWindow,
  lost: LostEnergy,
  now: Date,
): RegionData {
  const first = window.days[0];
  const last = window.days[window.days.length - 1];
  // Both shapes integrate to the 30-day total: sum(GW) × 30 / 1000 = TWh.
  const byHour = (totalTWh30d: number) =>
    fuel.kind === "solar"
      ? solarProfile(system.solarNoonUtc, (totalTWh30d * 365) / WINDOW_DAYS)
      : Array<number>(24).fill((totalTWh30d * 1000) / (WINDOW_DAYS * 24));
  const profile = byHour(lost.totalTWh30d);
  const shape =
    fuel.kind === "solar"
      ? "The 24-hour shape is a typical solar curve centred on local solar noon, not measured"
      : "The 24-hour shape is flat at the daily mean, not measured";
  const scaled =
    window.days.length < WINDOW_DAYS ? `, scaled to ${WINDOW_DAYS} days` : "";
  const fuelName = fuel.kind === "solar" ? "solar PV" : "wind";
  const lastDay = `${last}T00:00:00.000Z`;
  return {
    regionId: fuel.regionId,
    profile,
    latestProfile: null,
    totalTWh: lost.totalTWh30d,
    annualWasteTWh: fuel.annualWasteTWh,
    peakGW: Math.max(...profile),
    lastUpdated: lastDay,
    lastSuccessAt: now.toISOString(),
    sourceNote:
      `Red Eléctrica (REE), ${system.label}. ${lost.note}. Output (REData): ` +
      `${(window.sumMWh / 1000).toFixed(1)} GWh of ${fuelName} over ${window.days.length} settled days ` +
      `(${first} to ${last})${scaled}. ${shape}.`,
    sourceStatus: lost.late ? "degraded" : relayFreshness(lastDay, now, STALE_AFTER_DAYS),
    generationProfile: byHour(window.totalTWh30d),
    generationTotalTWh: window.totalTWh30d,
    generationBasis: lost.basis,
  };
}

/** Every region, keyed by its id. Without a count, the Balearic row keeps its last good record. */
export function buildSpainIslandLosses(
  bodies: Record<string, RedataResponse>,
  count: MonthlyCount | Error,
  now = new Date(),
): Record<string, RegionData> {
  const out: Record<string, RegionData> = {};
  for (const system of ISLAND_SYSTEMS) {
    const body = bodies[system.geoLimit];
    if (!body) throw new Error(`REData ${system.label}: no response body`);
    for (const fuel of system.fuels) {
      const window = selectWindow(body, fuel.redataId, `${system.label} ${fuel.kind}`, now);
      const lost =
        system.lost === "share" ? lostByShare(window) : count instanceof Error ? count : lostByCount(count, now);
      out[fuel.regionId] = lost instanceof Error
        ? keepLastGood(CACHE_NAME, fuel.regionId, readLastGood(CACHE_NAME), `has no monthly count (${lost.message})`, now)
        : islandRegion(system, fuel, window, lost, now);
    }
  }
  return out;
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** "2026-11" as "November 2026". */
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function redataUrl(system: IslandSystem, now = new Date()): string {
  const start = new Date(now.getTime() - FETCH_DAYS * DAY_MS);
  const params = new URLSearchParams({
    start_date: `${ymd(start)}T00:00`,
    end_date: `${ymd(now)}T23:59`,
    time_trunc: "day",
    geo_trunc: "electric_system",
    geo_limit: system.geoLimit,
    geo_ids: String(system.geoId),
  });
  return `${REDATA_BASE}?${params.toString()}`;
}

/**
 * Asks again when a bot wall refuses. Its 403 comes back at once, so
 * `BOT_WALL_RETRIES` more attempts cost seconds. A timeout or any other failure
 * is not retried here, so a dead upstream costs one request timeout before
 * withFallback serves the snapshot.
 */
export async function throughBotWall<T>(request: () => Promise<T>, waitMs = BOT_WALL_WAIT_MS): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (err) {
      const blocked = err instanceof Error && err.message.startsWith("HTTP 403");
      if (!blocked || attempt >= BOT_WALL_RETRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, waitMs * (attempt + 1)));
    }
  }
}

/** One system's output. A 200 that carries an `errors` array (REData's "data unavailable") throws. */
async function fetchRedata(system: IslandSystem, now: Date): Promise<RedataResponse> {
  const body = await throughBotWall(() =>
    fetchJSON<RedataResponse>(redataUrl(system, now), { headers: { accept: "application/json" }, retries: 0 }));
  if (body.errors?.length) {
    throw new Error(`REData ${system.label}: ${body.errors[0]?.detail ?? "error response"}`);
  }
  return body;
}

async function fetchBalearicCount(): Promise<MonthlyCount> {
  const pdf = await throughBotWall(() => fetchBytes(NODE_COUNT_URL, { retries: 0, timeoutMs: DOWNLOAD_TIMEOUT_MS }));
  return parseBalearicCount(await pdfToText(pdf));
}

/** Each system's output, one after the other: two requests at once draw the bot wall sooner. */
async function fetchOutput(now: Date): Promise<Record<string, RedataResponse>> {
  const bodies: Record<string, RedataResponse> = {};
  for (const system of ISLAND_SYSTEMS) {
    bodies[system.geoLimit] = await fetchRedata(system, now);
  }
  return bodies;
}

export async function loadSpainIslandLosses(now = new Date()): Promise<Record<string, RegionData>> {
  const [bodies, count] = await Promise.all([
    fetchOutput(now),
    fetchBalearicCount().catch((err) => (err instanceof Error ? err : new Error(String(err)))),
  ]);
  return buildSpainIslandLosses(bodies, count, now);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  withFallback(CACHE_NAME, () => loadSpainIslandLosses(), { regionTier: "live-domestic-anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("spain-island-losses loader failed", err);
      process.exit(1);
    });
}
