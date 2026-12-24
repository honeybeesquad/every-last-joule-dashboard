import { inflateRawSync } from "zlib";
import { fetchText } from "../lib/fetch.js";
import { thirtyDayWindow, totalTWh30d } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { sunIsDown } from "../lib/solar-mask.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";
import { pathToFileURL } from "url";

const EIRGRID_PAGE_URL = "https://www.eirgrid.ie/grid/system-and-renewable-data-reports";
const FALLBACK_DD_HH_URL = "https://cms.eirgrid.ie/sites/default/files/publications/DD-HH-2026-V4.xlsx";
const HALF_HOUR = 0.5;
/** EirGrid adds a month to the workbook two to three weeks after it ends. */
const STALE_AFTER_DAYS = 62;

const AREAS: Array<{ area: string; name: string; code: RegExp }> = [
  { area: "ireland-republic", name: "Ireland", code: /^(IE|ROI|Ireland|Republic of Ireland)$/i },
  { area: "northern-ireland", name: "Northern Ireland", code: /^(NI|Northern Ireland)$/i },
];
const FUELS: Array<{ fuel: "wind" | "solar"; type: RegExp }> = [
  { fuel: "wind", type: /wind/i },
  { fuel: "solar", type: /solar|pv/i },
];

/** Malin Head, the Ards peninsula, Rosslare and Mizen Head: the island's corners. */
const CORNERS = [
  { lat: 55.4, lon: -7.4 },
  { lat: 54.5, lon: -5.4 },
  { lat: 52.2, lon: -6.4 },
  { lat: 51.5, lon: -9.8 },
];

export interface IrelandPageMeta {
  title: string;
  dispatchDownWorkbookUrl: string;
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'");
}

function columnIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function excelSerialToUtc(serial: number, gmtOffsetHours: number): string {
  const ms = (serial - 25569 - gmtOffsetHours / 24) * 86400 * 1000;
  return new Date(Math.round(ms)).toISOString();
}

function unzipXml(buffer: ArrayBuffer, filename: string): string {
  const data = Buffer.from(buffer);
  const eocd = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("xlsx missing end-of-central-directory");
  const centralDirectoryOffset = data.readUInt32LE(eocd + 16);

  for (let pos = centralDirectoryOffset; pos < eocd;) {
    if (data.readUInt32LE(pos) !== 0x02014b50) break;
    const method = data.readUInt16LE(pos + 10);
    const compressedSize = data.readUInt32LE(pos + 20);
    const nameLength = data.readUInt16LE(pos + 28);
    const extraLength = data.readUInt16LE(pos + 30);
    const commentLength = data.readUInt16LE(pos + 32);
    const localHeaderOffset = data.readUInt32LE(pos + 42);
    const name = data.subarray(pos + 46, pos + 46 + nameLength).toString("utf8");

    if (name === filename) {
      const localNameLength = data.readUInt16LE(localHeaderOffset + 26);
      const localExtraLength = data.readUInt16LE(localHeaderOffset + 28);
      const start = localHeaderOffset + 30 + localNameLength + localExtraLength;
      const compressed = data.subarray(start, start + compressedSize);
      if (method === 0) return compressed.toString("utf8");
      if (method === 8) return inflateRawSync(compressed).toString("utf8");
      throw new Error(`xlsx entry ${filename} uses unsupported compression method ${method}`);
    }

    pos += 46 + nameLength + extraLength + commentLength;
  }

  throw new Error(`xlsx missing ${filename}`);
}

function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  for (const match of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    out.push(
      Array.from(match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g))
        .map((part) => decodeXml(part[1]))
        .join(""),
    );
  }
  return out;
}

export function parseEirgridRenewablesPage(html: string): IrelandPageMeta {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (!titleMatch) throw new Error("EirGrid renewables page missing <title>");
  const workbookMatch = html.match(/https:\/\/cms\.eirgrid\.ie\/sites\/default\/files\/publications\/DD-HH-[^"'\\< ]+\.xlsx/i);
  return {
    title: titleMatch[1].trim(),
    dispatchDownWorkbookUrl: workbookMatch ? workbookMatch[0] : FALLBACK_DD_HH_URL,
  };
}

/** Dispatch-down by region id, one point per half hour, oldest first. */
export function parseEirgridDispatchDownSheet(
  sheetXml: string,
  sharedStrings: string[],
): Record<string, CurtailmentPoint[]> {
  const rows: string[][] = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const value = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      if (!ref || value == null) continue;
      const i = columnIndex(ref);
      row[i] = /\bt="s"/.test(attrs) ? (sharedStrings[Number(value)] ?? "") : value;
    }
    rows.push(row);
  }

  const headers = rows[0] ?? [];
  const column = (name: string): number => {
    const i = headers.indexOf(name);
    if (i < 0) throw new Error(`EirGrid DD workbook: no ${name} column in ${headers.join(", ")}`);
    return i;
  };
  const typeCol = column("UT_TYPE");
  const jurisdictionCol = column("JURISDICTION");
  const timestampCol = column("HH_TIMESTAMP");
  const offsetCol = column("GMT_OFFSET");
  const ddCol = column("Sum of DD_MWH");

  const mwh: Record<string, Map<string, number>> = {};
  for (const row of rows.slice(1)) {
    const serial = Number(row[timestampCol]);
    const offset = Number(row[offsetCol] ?? 0);
    const ddMwh = Number(row[ddCol] ?? 0);
    if (!Number.isFinite(serial) || !Number.isFinite(ddMwh)) continue;
    const { area } = AREAS.find(({ code }) => code.test(row[jurisdictionCol])) ?? unknownValue("JURISDICTION", row[jurisdictionCol]);
    const { fuel } = FUELS.find(({ type }) => type.test(row[typeCol])) ?? unknownValue("UT_TYPE", row[typeCol]);
    const utcTimestamp = excelSerialToUtc(serial, Number.isFinite(offset) ? offset : 0);
    const halfHours = (mwh[`${area}-${fuel}`] ??= new Map());
    halfHours.set(utcTimestamp, (halfHours.get(utcTimestamp) ?? 0) + Math.max(0, ddMwh));
  }

  return Object.fromEntries(Object.entries(mwh).map(([regionId, halfHours]) => [
    regionId,
    [...halfHours]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([utcTimestamp, dd]) => ({ utcTimestamp, mw: dd / HALF_HOUR, intervalHours: HALF_HOUR })),
  ]));
}

function unknownValue(columnName: string, value: string | undefined): never {
  throw new Error(`EirGrid DD workbook: unknown ${columnName} "${value ?? ""}"`);
}

export function parseEirgridDispatchDownWorkbook(buffer: ArrayBuffer): Record<string, CurtailmentPoint[]> {
  const sharedStrings = parseSharedStrings(unzipXml(buffer, "xl/sharedStrings.xml"));
  return parseEirgridDispatchDownSheet(unzipXml(buffer, "xl/worksheets/sheet1.xml"), sharedStrings);
}

/**
 * The solar series with its nights at zero. The workbook has small solar
 * volumes after dark while wind is being cut, up to 2 MW in Northern Ireland,
 * and no panel can lose output then.
 */
function withoutNights(points: CurtailmentPoint[]): { points: CurtailmentPoint[]; darkShare: number } {
  const daylight = points.map((p) => (sunIsDown(new Date(p.utcTimestamp), CORNERS) ? { ...p, mw: 0 } : p));
  const all = totalTWh30d(points);
  return { points: daylight, darkShare: all > 0 ? 1 - totalTWh30d(daylight) / all : 0 };
}

export function buildIrelandRegions(
  series: Record<string, CurtailmentPoint[]>,
  workbookUrl: string,
  now: Date,
): Record<string, RegionData> {
  const workbook = workbookUrl.split("/").pop();
  return Object.fromEntries(AREAS.flatMap(({ area, name }) => FUELS.map(({ fuel }) => {
    const regionId = `${area}-${fuel}`;
    const window = thirtyDayWindow(series[regionId] ?? [], `EirGrid DD ${regionId}`);
    const { points, darkShare } = fuel === "solar" ? withoutNights(window) : { points: window, darkShare: 0 };
    const note =
      `Dispatch-down (curtailment and constraints) of ${fuel} in ${name}, half hour by half hour, from EirGrid and SONI's workbook ${workbook}` +
      (darkShare >= 0.005 ? `. The ${Math.round(100 * darkShare)}% that the workbook has after dark is left out` : "");
    return [regionId, measuredWasteRegion(regionId, points, note, { now, staleAfterDays: STALE_AFTER_DAYS })];
  })));
}

const run = async (): Promise<Record<string, RegionData>> => {
  const html = await fetchText(EIRGRID_PAGE_URL, { timeoutMs: 45000, retries: 1 });
  const meta = parseEirgridRenewablesPage(html);
  const response = await fetch(meta.dispatchDownWorkbookUrl);
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${meta.dispatchDownWorkbookUrl}`);
  return buildIrelandRegions(
    parseEirgridDispatchDownWorkbook(await response.arrayBuffer()),
    meta.dispatchDownWorkbookUrl,
    new Date(),
  );
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>("ireland", run, { regionTier: "live" as const })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("ireland loader failed", err);
      process.exit(1);
    });
}
