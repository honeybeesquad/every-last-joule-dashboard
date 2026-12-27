import { pathToFileURL } from "node:url";
import { fetchHttp1Bytes } from "../lib/fetch.js";
import { readLastGood } from "../lib/last-good.js";
import {
  type AreaParsed,
  type AreaPoint,
  buildAreaRegion,
  decodeAreaCsv,
  fetchAreaMonth,
  isNotFoundError,
  type JapanAreaConfig,
  jstDay,
  parseAreaCsv,
  newestHalfHour,
  windowedPoints,
} from "../lib/japan-area-csv.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";

/**
 * Japan — Tohoku Electric Power Network (東北電力ネットワーク), area code 02.
 *
 * Direct measured curtailment, in the columns that all ten areas share
 * (src/lib/japan-area-csv.ts): 30-minute intervals, MW, Shift-JIS. Tohoku has
 * two kinds of file, and the window needs both:
 *
 *   .../common/demand/realtime_jukyu/realtime_jukyu_YYYYMMDD_02.csv
 *     One day, filled in through the day. The half hours to come are empty.
 *   .../common/demand/eria_jukyu_YYYYMM_02.csv
 *     One month, posted late in the next one. The daily files of that month then
 *     go: on 25 December 2026 those of November were gone, and without this file
 *     the window began on 1 December.
 *
 * Emits two RegionData (2026-06-17), because the wind that is lost is material:
 *   japan-tohoku-solar — 太陽光出力制御量 column only
 *   japan-tohoku-wind  — 風力出力制御量 column only
 *
 * HTTP/1.1-forced HTTPS gets past the WAF, as for the other areas.
 */
const CONFIG: JapanAreaConfig = {
  regionId: "japan-tohoku",
  areaCode: "02",
  baseUrl: "https://setsuden.nw.tohoku-epco.co.jp/common/demand",
  cadence: "monthly",
  dateFormat: "slash",
};

const SOURCE = "Tohoku Electric area supply/demand CSV (realtime_jukyu_YYYYMMDD_02.csv, and eria_jukyu_YYYYMM_02.csv for days that have gone)";

/**
 * True when the host does not resolve. On 2026-11-21 the setsuden host's A
 * record was gone (its own name servers answer NOERROR with no address);
 * Tohoku had suspended でんき予報 on 2026-10-22 after a PHP vulnerability.
 * Each of the 30 days then cost three attempts and ~75 s of build time before
 * the loader fell back anyway, so a DNS failure now ends the run at once.
 */
export function isDnsFailure(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e && depth < 4; e = (e as { cause?: unknown }).cause, depth++) {
    const { code, message } = e as { code?: unknown; message?: unknown };
    // ENOTFOUND only: EAI_AGAIN is a resolver's temporary failure, worth the normal retry.
    if (code === "ENOTFOUND") return true;
    if (typeof message === "string" && /^getaddrinfo ENOTFOUND\b/.test(message)) return true;
  }
  return false;
}

const HALF_HOURS_A_DAY = 48;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One day's file, after up to `retries` more attempts. A file that is not there is not asked for again. */
async function fetchTohokuDay(
  yyyymmdd: string,
  timeoutMs = 30000,
  retries = 2,
  backoffMs = 750,
): Promise<AreaParsed> {
  const url = `${CONFIG.baseUrl}/realtime_jukyu/realtime_jukyu_${yyyymmdd}_02.csv`;
  let lastErr: unknown;
  await pause(200); // between the days
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return parseAreaCsv(decodeAreaCsv(await fetchHttp1Bytes(url, timeoutMs)), CONFIG);
    } catch (err) {
      lastErr = err;
      if (isDnsFailure(err) || isNotFoundError(err)) break;
      if (attempt < retries) await pause(backoffMs * (attempt + 1));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * The half hours of the window: today's file and those of the 30 days before.
 * For a past day without a file, or with one that is not complete, their
 * month's file is asked too. A half hour that neither has is left out, and
 * `windowedPoints` throws when too many are. A file that is there but fails to
 * load ends the run, so that a shorter window does not take the place of the
 * last-good copy.
 */
export async function fetchTohokuWindow(
  now: Date,
  publishedTo?: string,
  fetchDay: (yyyymmdd: string) => Promise<AreaParsed> = fetchTohokuDay,
  fetchMonth: (yyyymm: string) => Promise<AreaParsed> = (yyyymm) => fetchAreaMonth(CONFIG, yyyymm),
): Promise<AreaPoint[]> {
  const points = new Map<string, AreaPoint>();
  const incomplete = new Set<string>();
  for (let daysAgo = 0; daysAgo <= 30; daysAgo++) {
    const day = jstDay(now.getTime() - daysAgo * 86_400_000);
    try {
      const inDay = (await fetchDay(day)).points;
      for (const p of inDay) points.set(p.utcTimestamp, p);
      if (daysAgo > 0 && inDay.length < HALF_HOURS_A_DAY) {
        console.warn(`tohoku: the file for ${day} has ${inDay.length} of ${HALF_HOURS_A_DAY} half hours`);
        incomplete.add(day);
      }
    } catch (err) {
      if (isDnsFailure(err)) throw new Error(`Tohoku Electric host does not resolve (${(err as Error).message})`);
      if (!isNotFoundError(err)) throw err;
      console.warn(`tohoku: no file for ${day}`);
      incomplete.add(day);
    }
  }
  for (const month of new Set([...incomplete].map((day) => day.slice(0, 6)))) {
    try {
      for (const p of (await fetchMonth(month)).points) {
        if (incomplete.has(jstDay(Date.parse(p.utcTimestamp)))) points.set(p.utcTimestamp, p);
      }
    } catch (err) {
      if (!isNotFoundError(err)) throw err;
      console.warn(`tohoku: no file for ${month}`);
    }
  }
  return windowedPoints([...points.values()], now, CONFIG.regionId, publishedTo);
}

const run = async (): Promise<Record<string, RegionData>> => {
  const now = new Date();
  const points = await fetchTohokuWindow(now, newestHalfHour(readLastGood("japan-tohoku")["japan-tohoku-solar"]));
  return {
    "japan-tohoku-solar": buildAreaRegion(points, {
      regionId: "japan-tohoku-solar",
      sourceNote: `${SOURCE} — 太陽光出力制御量 column (MW, 30-min, Shift-JIS). Solar share of measured curtailment.`,
      fuels: ["solar"],
    }, { now }),
    "japan-tohoku-wind": buildAreaRegion(points, {
      regionId: "japan-tohoku-wind",
      sourceNote: `${SOURCE} — 風力出力制御量 column (MW, 30-min, Shift-JIS). Wind share of measured curtailment.`,
      fuels: ["wind"],
    }, { now }),
  };
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>("japan-tohoku", run, {
    regionTier: "live" as const,
    tagLive: (r) => r,
    tagCached: (c) => {
      const tagged: Record<string, RegionData> = {};
      for (const [k, v] of Object.entries(c as Record<string, RegionData>)) tagged[k] = { ...v, sourceStatus: "cached" as const };
      return tagged;
    },
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("japan-tohoku loader failed", err);
      process.exit(1);
    });
}
