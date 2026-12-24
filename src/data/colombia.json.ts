import { pathToFileURL, fileURLToPath } from "url";
import { dirname, join } from "path";
import { readFileSync } from "fs";
import { fetchJSON } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import { relayFreshness, RELAY_STALENESS_THRESHOLD_DAYS } from "../lib/freshness.js";
import type { RegionData } from "../lib/types.js";

const REGION_ID = "colombia";
const XM_API_URL = "https://servapibi.xm.com.co/daily";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CSV_PATH = join(__dirname, "../../data/historical/colombia-vertimientos-daily.csv");

/** The served figure is the spill of the 30 days up to the newest day on record. */
const WINDOW_DAYS = 30;
/** How far back XM is asked, in two requests of the 31 days it allows. */
const LIVE_DAYS = 61;
/** With fewer days on record than this, there is no figure for the month. */
const MIN_WINDOW_DAYS = 20;
/**
 * XM can publish a day's spill late: since May 2026, 3 of the 23 days between
 * two days of heavy spill were not out by the next afternoon. So a day without
 * spill counts as dry only once it is this old.
 */
const DRY_AFTER_DAYS = 3;
/**
 * 28 December 2020 to 5 February 2021, the longest dry spell since mid-2020. Two
 * before that ran for 80 and 109 days, so a longer one can be real, but it can
 * also be a series that has stopped.
 */
const LONGEST_DRY_SPELL_DAYS = 40;
const DAY_MS = 86_400_000;

interface CsvRow { date: string; gwh: number; }

// XM SinerGox API response shape for Entity=Sistema daily metrics. The
// /daily endpoint returns each day's value(s) as a `DailyEntities` array
// of {Id, Value} pairs. `Value` is a string-encoded number in **kWh**;
// the loader converts to GWh on the way through. (The earlier shape
// `Values: Record<string, number>` documented here was wrong against
// the live API — confirmed empirically via Britta-relay fetch on
// 2026-05-08, see PR notes.)
interface XmDailyEntity { Id: string; Value: string | number; }
interface XmDailyItem { Date: string; DailyEntities?: XmDailyEntity[] }
interface XmResponse { Items?: XmDailyItem[]; }

function parseCSV(text: string): CsvRow[] {
  const lines = text.trim().split("\n");
  if (lines.length < 2) return [];
  const header = lines[0].split(",");
  const dateIdx = header.indexOf("date");
  const gwhIdx  = header.indexOf("gwh");
  if (dateIdx < 0 || gwhIdx < 0) throw new Error("Colombia CSV missing date/gwh columns");
  return lines.slice(1)
    .map(line => {
      const cols = line.split(",");
      return { date: cols[dateIdx].trim(), gwh: parseFloat(cols[gwhIdx]) };
    })
    .filter(r => !isNaN(r.gwh) && r.gwh >= 0);
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** A day's GWh, or NaN when XM lists the day without a usable value. XM gives kWh as a string. */
function gwhOf(item: XmDailyItem): number {
  const kwh = Number.parseFloat(String(item.DailyEntities?.find((e) => e.Id === "Sistema")?.Value));
  return kwh >= 0 ? kwh / 1_000_000 : NaN;
}

/** The days XM lists for a metric, at most 31 in one request, and their GWh. */
async function fetchXm(metricId: string, start: string, end: string): Promise<Map<string, number>> {
  const resp = await fetchJSON<XmResponse>(XM_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ MetricId: metricId, StartDate: start, EndDate: end, Entity: "Sistema" }),
    timeoutMs: 15000,
    retries: 1,
  });
  if (!resp?.Items) throw new Error(`no list of days for ${metricId}`);
  return new Map(resp.Items.map((item) => [item.Date.slice(0, 10), gwhOf(item)]));
}

/**
 * The last two months as XM gives them now. XM lists spill only for the days
 * that had some, but the inflow of the rivers for every day it has published.
 * So a day with inflow and no spill was dry, unless it is too new to tell.
 *
 * XM's answer can be an old one: on 1 August 2026 its spill ended on 3 April,
 * when the relay had some up to 28 July. So it throws if XM leaves out spill
 * that the relay has read.
 */
async function fetchLive(now: Date, relay: CsvRow[]): Promise<CsvRow[]> {
  const daysAgo = (n: number) => isoDate(new Date(now.getTime() - n * DAY_MS));
  const twoMonths = async (metricId: string) => {
    const halves = await Promise.all([
      fetchXm(metricId, daysAgo(LIVE_DAYS), daysAgo(31)),
      fetchXm(metricId, daysAgo(30), daysAgo(0)),
    ]);
    return new Map(halves.flatMap((half) => [...half]));
  };
  const [spill, inflow] = await Promise.all([twoMonths("VertEner"), twoMonths("AporEner")]);
  const leftOut = relay.find((row) => isWet(row) && row.date >= daysAgo(LIVE_DAYS) && !(spill.get(row.date)! > 0));
  if (leftOut) throw new Error(`no spill listed for ${leftOut.date}, when the relay read ${leftOut.gwh} GWh`);
  const rows = [...new Set([...inflow.keys(), ...spill.keys()])]
    .filter((date) => spill.has(date) || (inflow.get(date)! > 0 && date <= daysAgo(DRY_AFTER_DAYS)))
    .map((date) => ({ date, gwh: spill.get(date) ?? 0 }))
    .filter((row) => !Number.isNaN(row.gwh))
    .sort((a, b) => a.date.localeCompare(b.date));
  console.error(`[colombia] XM live: ${rows.length} days to ${newestDate(rows)}, ${rows.filter(isWet).length} with spill`);
  return rows;
}

function readCsvRelay(csvPath = CSV_PATH): CsvRow[] {
  return parseCSV(readFileSync(csvPath, "utf-8")).sort((a, b) => a.date.localeCompare(b.date));
}

function isWet(row: CsvRow): boolean {
  return row.gwh > 0;
}

/** The newest day of rows sorted by date. */
function newestDate(rows: CsvRow[]): string {
  return rows.at(-1)?.date ?? "unknown";
}

interface Month {
  newest: string;
  /** The mean over the days on record in the WINDOW_DAYS up to the newest one. */
  dailyGwh: number;
  /** The last day with spill, in the month or before it. */
  lastWet: string;
}

function monthOf(rows: CsvRow[]): Month {
  const newest = newestDate(rows);
  const window = rows.filter((r) => Date.parse(r.date) > Date.parse(newest) - WINDOW_DAYS * DAY_MS);
  if (window.length < MIN_WINDOW_DAYS) {
    throw new Error(`only ${window.length} of the ${WINDOW_DAYS} days to ${newest} are on record`);
  }
  return {
    newest,
    dailyGwh: window.reduce((sum, r) => sum + r.gwh, 0) / window.length,
    lastWet: newestDate(rows.filter(isWet)),
  };
}

/**
 * The month from XM's live answer. A spill series that has stopped looks like a
 * dry month, so a month with no spill counts only while the last wet day is in
 * the answer, and no longer ago than a dry spell usually lasts.
 */
async function liveMonth(now: Date, relay: CsvRow[]): Promise<Month> {
  const month = monthOf(await fetchLive(now, relay));
  const dryDays = (Date.parse(month.newest) - Date.parse(month.lastWet)) / DAY_MS;
  if (!(dryDays <= LONGEST_DRY_SPELL_DAYS)) {
    throw new Error(`last day with spill: ${month.lastWet}. No dry spell since mid-2020 has lasted that long`);
  }
  return month;
}

async function run({
  probe = true,
  now = new Date(),
  csvPath = CSV_PATH,
}: { probe?: boolean; now?: Date; csvPath?: string } = {}): Promise<RegionData> {
  // The relay asks for each day once, on the next afternoon, and stores a day
  // XM has not published yet as dry. So it is read only when XM, which answers
  // some build machines and not others, gives this one no usable answer.
  const relay = readCsvRelay(csvPath);
  const live = probe
    ? await liveMonth(now, relay).catch((err: Error) => {
        console.error(`[colombia] XM live failed (${err.message}); using the relay's copy`);
        return null;
      })
    : null;
  const { newest, dailyGwh, lastWet } = live ?? monthOf(relay);
  const stale = relayFreshness(newest, now, RELAY_STALENESS_THRESHOLD_DAYS) === "degraded";

  // XM publishes daily energy only, so the day is flat. Until 2026-12-24 this
  // served a twelve-month mean times an assumed season: 527 GWh for 30 days in
  // which XM measured 84.
  const flatGW = dailyGwh / 24;
  const base: RegionData = {
    regionId: REGION_ID,
    profile: Array(24).fill(flatGW),
    latestProfile: null,
    totalTWh: (dailyGwh * WINDOW_DAYS) / 1000,
    peakGW: flatGW,
    lastUpdated: newest,
    lastSuccessAt: new Date(newest).toISOString(),
    sourceNote:
      `XM SinerGox API (servapibi.xm.com.co/daily, MetricId=VertEner, Entity=Sistema), ` +
      `${live ? "read live" : "from the relay's daily copy, where a day XM published late reads as dry"}. ` +
      `Measured spill of the 30 days to ${newest}: ${(dailyGwh * WINDOW_DAYS).toFixed(0)} GWh, ` +
      `or ${dailyGwh.toFixed(1)} GWh a day. The last day with spill was ${lastWet}. ` +
      `The day is flat, because XM gives daily energy only. T1b, ±50% envelope.`,
    ...(live && !stale && dailyGwh === 0 ? { wasteStatus: "measured-zero" as const } : {}),
  };
  // Override T3-modelled → T1b: this loader is set up as a direct live source
  // (XM API primary, CSV relay fallback) rather than a purely static model.
  const result = applyUncertainty(base, { regionTier: "live-domestic-anchored" });

  // stampLive() in withFallback keeps a status set here. The relay's copy is not
  // a live reading, and a dry month in it can be a feed that died.
  if (stale || (!live && dailyGwh === 0)) result.sourceStatus = "degraded";
  else if (!live) result.sourceStatus = "cached";

  return result;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback(REGION_ID, () => run(), { regionTier: "live-domestic-anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("colombia loader failed", err);
      process.exit(1);
    });
}

/** Test seam: run the Colombia loader with deterministic now and/or a fixture CSV path. */
export const runColombia = (opts: { probe?: boolean; now?: Date; csvPath?: string } = {}) =>
  run(opts);
