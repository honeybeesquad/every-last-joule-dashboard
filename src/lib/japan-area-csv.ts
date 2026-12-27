import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchHttp1Bytes } from "./fetch.js";
import { readLastGood } from "./last-good.js";
import { thirtyDayWindow } from "./profile.js";
import type { CurtailmentPoint, RegionData } from "./types.js";
import { measuredWasteRegion } from "./waste-status.js";

/** Japan Standard Time offset from UTC, hours. */
const JST_OFFSET_HOURS = 9;
/** 30-minute interval expressed as a fraction of an hour, for totalTWh30d. */
const INTERVAL_HOURS = 0.5;
const THIRTY_DAYS_MS = 30 * 86_400_000;
/** Days without a new half hour before a region reads `degraded`. Nine of the ten areas publish within hours. */
const STALE_AFTER_DAYS = 3;

export type DateFormat = "slash" | "yyyymmdd";

/**
 * Per-area loader configuration. The OCCTO-standard monthly area
 * supply-demand CSV (`eria_jukyu_YYYYMM_NN.csv`) is published by every
 * Japanese TSO with direct measured 太陽光出力制御量 (solar curtailment) +
 * 風力出力制御量 (wind curtailment) columns. Layouts vary (20 vs 22 cols,
 * Shift-JIS vs UTF-8, slash vs yyyymmdd dates, quoted fields) so the parser
 * resolves columns by NAME and the per-area knobs live here.
 */
export interface JapanAreaConfig {
  regionId: string;
  /** Two-digit area code, e.g. "03" for TEPCO. */
  areaCode: string;
  /** Host + directory, NO trailing slash; the file is appended. */
  baseUrl: string;
  cadence: "monthly";
  dateFormat: DateFormat;
  /** For an area that publishes later than the others: see STALE_AFTER_DAYS. */
  staleAfterDays?: number;
}

/** A parsed 30-min sample carrying the solar/wind split for fuelShare. */
export interface AreaPoint extends CurtailmentPoint {
  solarMw: number;
  windMw: number;
  /**
   * Measured generation on the same row, MW. The OCCTO area CSV publishes
   * 太陽光発電実績 / 風力発電実績 (actual output) immediately before the
   * matching 出力制御量 (suppressed output) column, so curtailment and
   * generation are two separate measurements of the same interval — not one
   * derived from the other. That is what makes a share honest here.
   */
  solarGenMw: number;
  windGenMw: number;
}

export interface AreaParsed {
  points: AreaPoint[];
  solarCurtMwSum: number;
  windCurtMwSum: number;
  sampleCount: number;
}

const stripCell = (s: string): string => s.trim().replace(/^"|"$/g, "");

/**
 * Decode area-CSV bytes. All TSOs publish Shift-JIS except TEPCO (UTF-8).
 * Auto-detect: decode Shift-JIS first; if the curtailment header marker is
 * absent (mojibake or genuinely UTF-8), decode UTF-8.
 */
export function decodeAreaCsv(buf: Uint8Array): string {
  const sjis = new TextDecoder("shift-jis").decode(buf);
  if (sjis.includes("太陽光出力制御量")) return sjis;
  return new TextDecoder("utf-8").decode(buf);
}

/** Convert a JST date+time to an ISO-8601 UTC string, or undefined if malformed. */
export function jstToIsoUtc(dateRaw: string, timeRaw: string, fmt: DateFormat): string | undefined {
  let yyyy: number, mm: number, dd: number;
  if (fmt === "slash") {
    const m = dateRaw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    if (!m) return undefined;
    [yyyy, mm, dd] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else {
    const m = dateRaw.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m) return undefined;
    [yyyy, mm, dd] = [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  const tm = timeRaw.match(/^(\d{1,2}):(\d{2})$/);
  if (!tm) return undefined;
  const utcMs = Date.UTC(yyyy, mm - 1, dd, Number(tm[1]) - JST_OFFSET_HOURS, Number(tm[2]), 0, 0);
  if (!Number.isFinite(utcMs)) return undefined;
  return new Date(utcMs).toISOString();
}

/**
 * Whether the area has filled a row in. Hokkaido, Hokuriku and Tohoku write the
 * rows of the coming half hours ahead, with empty cells, and Hokkaido fills them
 * about once a week. An area's demand is never zero, so a row without any number
 * is not a half hour without a loss.
 */
const isFilledIn = (cells: string[]): boolean => cells.slice(2).some((cell) => Number(cell));

/**
 * Parse a decoded area-CSV. Locates the header by the presence of
 * 太陽光出力制御量, resolves both curtailment columns by name (robust to
 * 20- vs 22-col layouts and quoted fields), and accumulates 30-min samples.
 * Non-data rows (banners, blanks, footers) are skipped because their first
 * cell does not parse as a date, and rows the area has not filled in yet
 * because they are not a measurement. Kansai's file of November 2026 ends its
 * lines with a bare carriage return.
 */
export function parseAreaCsv(decoded: string, cfg: { dateFormat: DateFormat }): AreaParsed {
  const lines = decoded.split(/\r\n?|\n/);
  let headerIdx = -1, solarCol = -1, windCol = -1, solarGenCol = -1, windGenCol = -1;
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes("太陽光出力制御量")) continue;
    headerIdx = i;
    const headers = lines[i].split(",").map(stripCell);
    for (let c = 0; c < headers.length; c++) {
      if (headers[c] === "太陽光出力制御量") solarCol = c;
      if (headers[c] === "風力出力制御量") windCol = c;
      if (headers[c] === "太陽光発電実績") solarGenCol = c;
      if (headers[c] === "風力発電実績") windGenCol = c;
    }
    break;
  }
  const empty: AreaParsed = { points: [], solarCurtMwSum: 0, windCurtMwSum: 0, sampleCount: 0 };
  if (headerIdx < 0 || solarCol < 0) return empty;

  const points: AreaPoint[] = [];
  let solarCurtMwSum = 0, windCurtMwSum = 0, sampleCount = 0;
  const minCols = Math.max(solarCol, windCol) + 1;
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const cells = lines[i].split(",").map(stripCell);
    if (cells.length < minCols) continue;
    const utcTimestamp = jstToIsoUtc(cells[0] ?? "", cells[1] ?? "", cfg.dateFormat);
    if (!utcTimestamp || !isFilledIn(cells)) continue;
    const solarMw = Math.max(0, Number(cells[solarCol]) || 0);
    const windMw = windCol >= 0 ? Math.max(0, Number(cells[windCol]) || 0) : 0;
    // Generation columns are resolved by name like the curtailment ones and are
    // optional: a layout without them yields 0, which buildAreaRegion reads as
    // "no output known" and leaves out.
    const solarGenMw = solarGenCol >= 0 ? Math.max(0, Number(cells[solarGenCol]) || 0) : 0;
    const windGenMw = windGenCol >= 0 ? Math.max(0, Number(cells[windGenCol]) || 0) : 0;
    solarCurtMwSum += solarMw;
    windCurtMwSum += windMw;
    sampleCount += 1;
    points.push({
      utcTimestamp,
      mw: solarMw + windMw,
      intervalHours: INTERVAL_HOURS,
      solarMw,
      windMw,
      solarGenMw,
      windGenMw,
    });
  }
  return { points, solarCurtMwSum, windCurtMwSum, sampleCount };
}

/**
 * The newest half hour in the last-good copy of an area, from its record. A copy
 * without a `wasteStatus` is from before 27 December 2026, when `lastUpdated`
 * could be that of a row that the area had not filled in.
 */
export function newestHalfHour(lastGood: Partial<RegionData> | undefined): string | undefined {
  return lastGood?.wasteStatus && lastGood.lastUpdated;
}

/**
 * The 30 days up to the newest half hour that the area has published, oldest
 * first. Nothing later than `now` is a measurement, whatever a file holds
 * there. Throws when too many half hours are missing for a 30-day total, and
 * when the window ends before the last-good copy does (`publishedTo`): a file
 * is out of reach or broken then, and withFallback serves the copy.
 */
export function windowedPoints(points: AreaPoint[], now: Date, name: string, publishedTo?: string): AreaPoint[] {
  const published = points.filter((p) => Date.parse(p.utcTimestamp) <= now.getTime());
  const window = thirtyDayWindow(published, name).sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
  const newest = window[window.length - 1].utcTimestamp;
  if (publishedTo && Date.parse(newest) < Date.parse(publishedTo)) {
    throw new Error(`${name}: half hours up to ${newest} only, and the last-good copy has them up to ${publishedTo}`);
  }
  return window;
}

export type AreaFuel = "solar" | "wind";
type Mw = Record<AreaFuel, (p: AreaPoint) => number>;
const LOSS: Mw = { solar: (p) => p.solarMw, wind: (p) => p.windMw };
const OUTPUT: Mw = { solar: (p) => p.solarGenMw, wind: (p) => p.windGenMw };

/**
 * One region's record from the window: the loss and the output of its fuels.
 * The 出力制御量 (curtailment) and 発電実績 (generation) columns are two separate
 * measurements that the area publishes on the same row, and nothing here
 * multiplies one by the other, so the share between them is an observation. A
 * layout without the output columns gets no output, not a zero one.
 *
 * `confidenceTier` is left unset, so that withFallback stamps the tier from
 * REGIONS.
 */
export function buildAreaRegion(
  points: AreaPoint[],
  { regionId, sourceNote, fuels = ["solar", "wind"] }: { regionId: string; sourceNote: string; fuels?: AreaFuel[] },
  { now, staleAfterDays = STALE_AFTER_DAYS }: { now: Date; staleAfterDays?: number },
): RegionData {
  const series = (mw: Mw): CurtailmentPoint[] =>
    points.map((p) => ({
      utcTimestamp: p.utcTimestamp,
      mw: fuels.reduce((sum, fuel) => sum + mw[fuel](p), 0),
      intervalHours: p.intervalHours,
    }));
  const generation = series(OUTPUT);
  const lost = fuels.map((fuel) => points.reduce((sum, p) => sum + LOSS[fuel](p), 0));
  const total = lost.reduce((sum, mw) => sum + mw, 0);
  return {
    ...measuredWasteRegion(regionId, series(LOSS), sourceNote, {
      now,
      staleAfterDays,
      ...(generation.some((p) => p.mw > 0) && { generation }),
    }),
    // Without a loss there is no split: the pillar takes the colour of the first fuel.
    fuelShare: Object.fromEntries(fuels.map((fuel, i) => [fuel, total > 0 ? lost[i] / total : i === 0 ? 1 : 0])),
  };
}

/** True for the "HTTP 404 for <url>" shape thrown by fetchHttp1Bytes on a 404 response. */
export function isNotFoundError(err: unknown): boolean {
  return err instanceof Error && /^HTTP 404 /.test(err.message);
}

/**
 * Extract one member's raw bytes from a ZIP archive via the system `unzip`
 * CLI, as the chile-cen-reductions loader does. Returns undefined
 * if the archive doesn't contain the member (rather than throwing).
 */
export function extractZipMember(zipBytes: Uint8Array, member: string): Uint8Array | undefined {
  const dir = mkdtempSync(join(tmpdir(), "japan-area-zip-"));
  const zipPath = join(dir, "archive.zip");
  try {
    writeFileSync(zipPath, zipBytes);
    const out = execFileSync("unzip", ["-p", zipPath, member], {
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out.length > 0 ? new Uint8Array(out.buffer, out.byteOffset, out.byteLength) : undefined;
  } catch {
    return undefined;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Fallback for TSOs that roll a month's standalone CSV into a yearly ZIP
 * archive (`eria_jukyu_{year}.zip`, same OCCTO-standard filename inside)
 * sooner than our trailing-30d window needs it — confirmed for Chubu
 * 2026-08: the portal now retains only the CURRENT month standalone and
 * rolls the previous month straight into the yearly zip, instead of
 * keeping two months standalone as it used to. Only tried when the
 * standalone fetch 404s, so it costs nothing for TSOs that still publish
 * two months standalone — any other fetch error there still propagates.
 * Undefined when there is no archive for the year, or no such month in it.
 */
async function fetchAreaMonthFromZip(
  cfg: JapanAreaConfig,
  yyyymm: string,
  timeoutMs: number,
): Promise<AreaParsed | undefined> {
  let zipBytes: Uint8Array;
  try {
    zipBytes = await fetchHttp1Bytes(`${cfg.baseUrl}/eria_jukyu_${yyyymm.slice(0, 4)}.zip`, timeoutMs);
  } catch (err) {
    if (isNotFoundError(err)) return undefined;
    throw err;
  }
  const memberBytes = extractZipMember(zipBytes, `eria_jukyu_${yyyymm}_${cfg.areaCode}.csv`);
  return memberBytes && parseAreaCsv(decodeAreaCsv(memberBytes), cfg);
}

/** One month's file. Its error satisfies `isNotFoundError` when the area has none for that month. */
export async function fetchAreaMonth(cfg: JapanAreaConfig, yyyymm: string, timeoutMs = 30000): Promise<AreaParsed> {
  const url = `${cfg.baseUrl}/eria_jukyu_${yyyymm}_${cfg.areaCode}.csv`;
  try {
    const buf = await fetchHttp1Bytes(url, timeoutMs);
    return parseAreaCsv(decodeAreaCsv(buf), cfg);
  } catch (err) {
    if (!isNotFoundError(err)) throw err;
    const archived = await fetchAreaMonthFromZip(cfg, yyyymm, timeoutMs);
    if (!archived) throw new Error(`HTTP 404 for ${url}, and no such month in the year's archive`);
    return archived;
  }
}

/** `YYYYMMDD` of the Japanese day that an instant falls in. */
export function jstDay(ms: number): string {
  return new Date(ms + JST_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10).replaceAll("-", "");
}

/** The Japanese month `monthsBack` before the one `now` falls in: its `YYYYMM` and its first instant. */
function jstMonth(now: Date, monthsBack: number): { yyyymm: string; startMs: number } {
  const today = jstDay(now.getTime());
  const month = Number(today.slice(4, 6)) - 1 - monthsBack;
  const startMs = Date.UTC(Number(today.slice(0, 4)), month, 1, -JST_OFFSET_HOURS);
  return { yyyymm: jstDay(startMs).slice(0, 6), startMs };
}

/**
 * The half hours of the window, from as many monthly files as it spans: mostly
 * two, but three on 1 March or when the newest half hour is from the month
 * before. A file that fails to load ends the run, so that a shorter window does
 * not take the place of the last-good copy.
 *
 * Two files may be missing, or without a half hour. The current month may have
 * none yet, because Hokkaido's comes with the first weekly update of the month.
 * And an area may have taken the third file away. `windowedPoints` decides
 * whether the others are enough.
 */
export async function fetchAreaWindow(
  cfg: JapanAreaConfig,
  now: Date,
  publishedTo?: string,
  fetchMonth: (cfg: JapanAreaConfig, yyyymm: string) => Promise<AreaParsed> = fetchAreaMonth,
): Promise<AreaPoint[]> {
  const points: AreaPoint[] = [];
  for (let monthsBack = 0; monthsBack < 3; monthsBack++) {
    const { yyyymm, startMs } = jstMonth(now, monthsBack);
    const inMonth = await fetchMonth(cfg, yyyymm).then((file) => file.points, (err) => {
      if (isNotFoundError(err)) return [];
      throw err;
    });
    if (inMonth.length === 0) {
      if (monthsBack === 1) throw new Error(`${cfg.regionId}: no half hours for ${yyyymm}`);
      console.warn(`${cfg.regionId}: no half hours for ${yyyymm}`);
    }
    points.push(...inMonth);
    const newestMs = Math.max(...points.map((p) => Date.parse(p.utcTimestamp)));
    if (startMs <= newestMs - THIRTY_DAYS_MS) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return windowedPoints(points, now, cfg.regionId, publishedTo);
}

/** One region for an area, with its solar and its wind together. */
export async function runJapanAreaLoader(cfg: JapanAreaConfig, sourceNote: string): Promise<RegionData> {
  const now = new Date();
  // The snapshot of a loader with one region is that region's record.
  const lastGood = readLastGood(cfg.regionId) as unknown as Partial<RegionData>;
  const points = await fetchAreaWindow(cfg, now, newestHalfHour(lastGood));
  return buildAreaRegion(points, { regionId: cfg.regionId, sourceNote }, { now, staleAfterDays: cfg.staleAfterDays });
}

/**
 * A region for each fuel, for an area that loses a material amount of wind.
 * Both region ids must be in `src/lib/regions.ts`.
 */
export async function runJapanAreaLoaderSplit(
  cfg: JapanAreaConfig,
  solarRegionId: string,
  windRegionId: string,
  solarSourceNote: string,
  windSourceNote: string,
): Promise<{ solar: RegionData; wind: RegionData }> {
  const now = new Date();
  const points = await fetchAreaWindow(cfg, now, newestHalfHour(readLastGood(cfg.regionId)[solarRegionId]));
  const freshness = { now, staleAfterDays: cfg.staleAfterDays };
  return {
    solar: buildAreaRegion(points, { regionId: solarRegionId, sourceNote: solarSourceNote, fuels: ["solar"] }, freshness),
    wind: buildAreaRegion(points, { regionId: windRegionId, sourceNote: windSourceNote, fuels: ["wind"] }, freshness),
  };
}
