import { pathToFileURL } from "url";
import { fetchBytes as fetchBytesWithAbort, fetchText } from "../lib/fetch.js";
import { softStopMs } from "../lib/loader-deadline.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback, type LoaderBudget } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unzipFiles } from "../lib/unzip.js";
import { measuredWasteRegion } from "../lib/waste-status.js";

// Not "uruguay": the live site's copy of that name is one record of wind and solar together.
const CACHE_NAME = "uruguay-wind-and-solar";
const CONTROL_PANEL_URL = "https://adme.com.uy/controlpanel.php";
const INFO_CONSIGNAS_URL = "https://www.adme.com.uy/info_consignas.php";
const RESTRICTIONS_URL = "https://www.adme.com.uy/panelControl/ro_excel.php";
/** ADME fills in a month about six weeks after its end, so the newest hour is up to 75 days old. */
const STALE_AFTER_DAYS = 90;

/**
 * Fallback list of ADME renewable plants for cases where `info_consignas.php`
 * is unreachable. STALENESS RISK: this list will silently drop any new
 * wind/solar plants ADME adds after 2026-04-29 until the file is refreshed.
 * The primary path through `info_consignas.php` parses live and is preferred;
 * this set only kicks in on parse failure. Refresh by:
 *   curl https://www.adme.com.uy/info_consignas.php | grep -oE 'consignas_[a-z0-9_-]+' | sort -u
 * and reconciling against this set. Last refreshed: 2026-04-29; Juan Pablo Terra and
 * El Naranjal added 2026-11-21, and five more solar farms 2026-12-27, from the 2026-09
 * workbook's header.
 */
export const FALLBACK_RENEWABLE_PLANTS = new Set([
  "18 de julio",
  "abril",
  "albisu",
  "alto cielo",
  "arapey solar",
  "artilleros",
  "asahi",
  "caracoles i",
  "caracoles ii",
  "carape i",
  "carape ii",
  "casalko",
  "cerro grande",
  "colonia arias",
  "cuchilla del peralta i",
  "del litoral",
  "dicano",
  "el naranjal", // solar, Salto; in the 2026-09 workbook, missing from the 2026-04-29 list
  "engraw export & import co",
  "fenima",
  "florida i",
  "florida ii",
  "juan pablo terra", // UTE wind, Artigas; second-largest restricted plant in 2026-09, missing from the 2026-04-29 list
  "julieta",
  "kahiros",
  "kiyu",
  "la jacinta",
  "libertad",
  "luz de loma",
  "luz de mar",
  "luz de rio",
  "maldonado",
  "maldonado ii",
  "maria luz",
  "melowind",
  "menafra solar",
  "minas i",
  "natelu",
  "nuevo manantial central 1",
  "nuevo manantial central 2 (ms)",
  "nuevo pastorale i",
  "palomas",
  "pampa",
  "peralta i gcee",
  "peralta ii gcee",
  "petilcoran",
  "raditon",
  "rosario",
  "solis de mataojo",
  "talas de maciel ii",
  "talas del maciel i",
  "ts",
  "ute pta fv",
  "valentines",
  "ventus i",
  "villa rodriguez",
  "vingano",
  "yarnel",
]);

/**
 * The solar farms by name, as in the workbook's header. ADME's other renewable
 * plants are wind farms. From its forecast of what each plant would make in 2025
 * (https://adme.com.uy/db-docs/Docs_secciones/nid_1594/Complemento_informe_PES_nov24_2025_.pdf,
 * tables 1 and 2), and Kahirós, whose "PF" is short for parque fotovoltaico. In
 * September 2026 these lost energy by day only, and every wind farm that lost any
 * also lost some at night.
 */
const SOLAR_PLANTS = new Set([
  "Abril",
  "Albisu",
  "Alto Cielo",
  "Arapey Solar",
  "Asahi",
  "Casalko",
  "Del Litoral",
  "DICANO",
  "El Naranjal",
  "FENIMA",
  "La Jacinta",
  "Menafra Solar",
  "Natelu",
  "PETILCORAN",
  "PF KAHIROS",
  "Raditon",
  "TS",
  "UTE PTA FV",
  "VINGANO",
  "Yarnel",
].map(normalizePlantName));

/** The list, or a name that says so, as a new plant's may. */
function isSolarPlant(name: string): boolean {
  return SOLAR_PLANTS.has(normalizePlantName(name)) || /\b(solar|fv|p\.?\s*f)\b/i.test(name);
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&ntilde;/g, "ñ")
    .replace(/&Ntilde;/g, "Ñ")
    .replace(/&oacute;/g, "ó")
    .replace(/&Oacute;/g, "Ó")
    .replace(/&iacute;/g, "í")
    .replace(/&Iacute;/g, "Í")
    .replace(/&uacute;/g, "ú")
    .replace(/&Uacute;/g, "Ú")
    .replace(/&eacute;/g, "é")
    .replace(/&Eacute;/g, "É")
    .replace(/&aacute;/g, "á")
    .replace(/&Aacute;/g, "Á")
    .replace(/&lowbar;/g, "_")
    .replace(/&colon;/g, ":")
    .replace(/&percnt;/g, "%")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

export function normalizePlantName(value: string): string {
  return decodeHtml(value)
    .replace(/<[^>]*>/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    // "P.E." / "P. E." / "PE" (parque eólico) and "P.F." (parque fotovoltaico) as
    // whole words only: until 2026-11-21 these also ate the "Pe" of "Peralta"
    // and "Petilcoran", so fallback names never matched those columns.
    .replace(/\bp\s*\.\s*[ef]\b\s*\.?/gi, "")
    .replace(/\bp[ef](?![a-z])/gi, "")
    .replace(/\beolico\b/gi, "")
    .replace(/\bsolar\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function parseNumber(value: string | undefined): number {
  if (value == null) return 0;
  const clean = decodeHtml(value).trim().replace(/\s+/g, "");
  if (!clean || /^nc$/i.test(clean)) return 0;
  if (clean.includes(",") && clean.includes(".")) {
    return Number(clean.lastIndexOf(",") > clean.lastIndexOf(".")
      ? clean.replace(/\./g, "").replace(",", ".")
      : clean.replace(/,/g, ""));
  }
  return Number(clean.replace(",", "."));
}

export function parseAdmeConsignaPlantNames(html: string): Set<string> {
  const names = new Set<string>();
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const firstCell = row[1].match(/<td\b[^>]*>([\s\S]*?)<\/td>/i)?.[1];
    if (!firstCell) continue;
    const name = normalizePlantName(firstCell);
    if (!name || name === "central" || name === "mw" || name === "-") continue;
    if (/^\d+(\.\d+)?$/.test(name)) continue;
    names.add(name);
  }
  return names;
}

/** The cells of the workbook's one sheet, by row number and then by column. */
function readWorkbook(zipBytes: Uint8Array): Map<number, Map<number, string>> {
  const files = unzipFiles(zipBytes, (name) => name === "xl/sharedStrings.xml" || name === "xl/worksheets/sheet1.xml");
  const strings = files.get("xl/sharedStrings.xml");
  const sheet = files.get("xl/worksheets/sheet1.xml");
  if (!strings || !sheet) throw new Error("ADME restrictions workbook without its sheet or its strings");
  return parseWorksheet(sheet.toString("utf8"), parseSharedStrings(strings.toString("utf8")));
}

function parseSharedStrings(xml: string): string[] {
  return Array.from(xml.matchAll(/<si>([\s\S]*?)<\/si>/g)).map((match) =>
    Array.from(match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g))
      .map((part) => decodeHtml(part[1]))
      .join(""),
  );
}

function columnIndex(ref: string): number {
  const letters = ref.match(/[A-Z]+/)?.[0] ?? "";
  let out = 0;
  for (const letter of letters) out = out * 26 + letter.charCodeAt(0) - 64;
  return out - 1;
}

function parseWorksheet(xml: string, sharedStrings: string[]): Map<number, Map<number, string>> {
  const rows = new Map<number, Map<number, string>>();
  for (const match of xml.matchAll(/<c\s+([^>]*?[^/])>([\s\S]*?)<\/c>/g)) {
    const attrs = match[1];
    const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1];
    if (!ref) continue;
    const row = Number(ref.match(/\d+/)?.[0]);
    const col = columnIndex(ref);
    const type = attrs.match(/t="([^"]+)"/)?.[1];
    let value = match[2].match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
    if (type === "s") value = sharedStrings[Number(value)] ?? value;
    if (!rows.has(row)) rows.set(row, new Map());
    rows.get(row)?.set(col, value);
  }
  return rows;
}

/** Start of the hour that a row names by its end: September's rows run from "01-09-2026 01:00" to "01-10-2026 00:00". */
function parseUruguayLocalHour(value: string): string | null {
  const match = value.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, dd, mm, yyyy, hh, min] = match;
  // Uruguay has no daylight saving time at present; local time is UTC-3.
  return new Date(Date.UTC(
    Number(yyyy),
    Number(mm) - 1,
    Number(dd),
    Number(hh) - 1 + 3,
    Number(min),
  )).toISOString();
}

const ZIP_LOCAL_HEADER = [0x50, 0x4b, 0x03, 0x04]; // "PK\x03\x04"

/**
 * ADME's `ro_excel.php` runs with PHP `display_errors` on: every response is
 * `text/html`, 6–12 MB of PHP warnings, then the xlsx bytes. Probed from a NZ
 * residential network on 2026-11-21 (GET is the only method it accepts; no
 * header or parameter turns the warnings off). Returns the xlsx from the first
 * zip local-file header, and the warning text before it.
 */
export function splitAdmeWorkbookResponse(body: Uint8Array): { xlsx: Uint8Array; prefix: string } {
  for (let i = 0; i + 3 < body.length; i++) {
    if (body[i] === ZIP_LOCAL_HEADER[0] && body[i + 1] === ZIP_LOCAL_HEADER[1]
      && body[i + 2] === ZIP_LOCAL_HEADER[2] && body[i + 3] === ZIP_LOCAL_HEADER[3]) {
      // The whole prefix: the `$valores` warning can come after megabytes of others.
      return { xlsx: body.subarray(i), prefix: new TextDecoder("latin1").decode(body.subarray(0, i)) };
    }
  }
  throw new Error("ADME restrictions response held no xlsx (no zip signature)");
}

/**
 * A month ADME has not yet filled in still gets a workbook, with every plant
 * column at zero, and the warnings in front of it name `$valores` (2026-10 and
 * 2026-11 on 2026-11-21, while 2026-09 and earlier warned only of missing
 * array keys). The control panel's `ultimo_mes` names such a month, so it is
 * not a reliable latest-published month.
 */
export function isUnpublishedAdmeMonth(prefix: string): boolean {
  return /Undefined variable \$valores/.test(prefix);
}

/**
 * True when every plant cell in the workbook is zero or blank: the shape of a
 * month ADME has not filled in (all 127 columns, all 744 hours, for 2026-10).
 * A published month has non-zero cells somewhere (1,219 in 2026-09), so this
 * backs up the `$valores` signal should ADME turn its warnings off.
 */
export function isEmptyAdmeWorkbook(zipBytes: Uint8Array): boolean {
  for (const [rowNumber, row] of readWorkbook(zipBytes)) {
    if (rowNumber === 1) continue;
    for (const [col, value] of row) if (col > 0 && parseNumber(value) !== 0) return false;
  }
  return true;
}

/** The energy that the wind farms and the solar farms among `renewablePlants` were kept from making, by the hour. */
export function parseAdmeRestrictionsXlsx(
  zipBytes: Uint8Array,
  renewablePlants: Set<string>,
): { wind: CurtailmentPoint[]; solar: CurtailmentPoint[] } {
  const rows = readWorkbook(zipBytes);
  const header = rows.get(1);
  if (!header) throw new Error("ADME restrictions workbook missing header row");

  const plants = Array.from(header.entries())
    .filter(([col, name]) => col > 0 && renewablePlants.has(normalizePlantName(name)));
  const solarColumns = plants.filter(([, name]) => isSolarPlant(name)).map(([col]) => col);
  const windColumns = plants.filter(([, name]) => !isSolarPlant(name)).map(([col]) => col);

  if (solarColumns.length === 0 || windColumns.length === 0) {
    throw new Error(
      `ADME restrictions workbook: ${windColumns.length} wind and ${solarColumns.length} solar columns after name matching`,
    );
  }

  const wind: CurtailmentPoint[] = [];
  const solar: CurtailmentPoint[] = [];
  for (const rowNumber of Array.from(rows.keys()).sort((a, b) => a - b)) {
    if (rowNumber === 1) continue;
    const row = rows.get(rowNumber);
    const timestamp = parseUruguayLocalHour(row?.get(0) ?? "");
    if (!row || !timestamp) continue;
    const lost = (columns: number[]) => columns.reduce((sum, col) => sum + Math.max(0, parseNumber(row.get(col))), 0);
    wind.push({ utcTimestamp: timestamp, mw: lost(windColumns) });
    solar.push({ utcTimestamp: timestamp, mw: lost(solarColumns) });
  }

  const byTime = (a: CurtailmentPoint, b: CurtailmentPoint) => a.utcTimestamp.localeCompare(b.utcTimestamp);
  return { wind: wind.sort(byTime), solar: solar.sort(byTime) };
}

function previousMonth({ year, month }: { year: number; month: number }): { year: number; month: number } {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

function latestCompleteMonth(controlPanelHtml: string): { year: number; month: number } {
  const years = Array.from(controlPanelHtml.matchAll(/name="ultimo_anio"\s+value="(\d{4})"/g)).map((m) => Number(m[1]));
  const months = Array.from(controlPanelHtml.matchAll(/name="ultimo_mes"\s+value="(\d{1,2})"/g)).map((m) => Number(m[1]));
  const pairs = years.map((year, i) => ({ year, month: months[i] })).filter((p) =>
    Number.isFinite(p.year) && Number.isFinite(p.month) && p.month >= 1 && p.month <= 12,
  );
  if (pairs.length === 0) {
    const now = new Date();
    // The month before this one, 1-based (getUTCMonth is 0-based, so 0 means January → last December).
    const m = now.getUTCMonth();
    return m === 0 ? { year: now.getUTCFullYear() - 1, month: 12 } : { year: now.getUTCFullYear(), month: m };
  }
  return pairs.sort((a, b) => (b.year - a.year) || (b.month - a.month))[0];
}

/** The two rows, from the last 30 days of a month's workbook. `source` is the workbook's month and address. */
export function buildUruguayRegions(
  { wind, solar }: { wind: CurtailmentPoint[]; solar: CurtailmentPoint[] },
  source: string,
  now = new Date(),
): Record<string, RegionData> {
  const row = (regionId: string, fuel: string, points: CurtailmentPoint[]) =>
    measuredWasteRegion(
      regionId,
      thirtyDayWindow(points, `ADME ${fuel}`),
      `Energy that ADME's dispatch centre kept the ${fuel} farms from making, hour by hour, in its workbook of operating restrictions (${source})`,
      { now, staleAfterDays: STALE_AFTER_DAYS },
    );
  return { uruguay: row("uruguay", "wind", wind), "uruguay-solar": row("uruguay-solar", "solar", solar) };
}

/**
 * Per-request cap on an ADME workbook. ADME builds each 6–12 MB response on
 * the fly (PHP warnings ahead of the workbook): standalone it answers in
 * 2–3 s, but in the production build of 2026-11-22 07:10 UTC the first
 * request passed the old flat 40 s cap and the region fell back to its May
 * snapshot.
 */
export const ADME_REQUEST_CAP_MS = 90_000;

/**
 * When the month walk must stop: at the loader's soft stop (a share of
 * withFallback's live deadline, counted from when withFallback started the
 * loader, so the control-panel requests count against it), or 150 s from now
 * when no deadline is set.
 */
export function admeWalkDeadline(budget: LoaderBudget, now = Date.now()): number {
  return budget.deadlineMs > 0 ? budget.startedAt + softStopMs(budget.deadlineMs) : now + 150_000;
}

/** The timeout for the next workbook request, or null once the walk is out of time. */
export function admeRequestTimeoutMs(deadline: number, now = Date.now()): number | null {
  const remaining = deadline - now;
  return remaining > 0 ? Math.min(remaining, ADME_REQUEST_CAP_MS) : null;
}

async function fetchWorkbook(url: string, deadline: number): Promise<Uint8Array> {
  const timeoutMs = admeRequestTimeoutMs(deadline);
  if (timeoutMs === null) throw new Error(`ADME month walk out of time before ${url}`);
  const started = Date.now();
  // The shared fetch helper: withFallback's deadline aborts it, so a request
  // never outlives the loader.
  const bytes = await fetchBytesWithAbort(url, { timeoutMs, retries: 0, headers: { "user-agent": "Mozilla/5.0" } });
  console.warn(`ADME workbook ${(bytes.length / 1e6).toFixed(1)} MB in ${((Date.now() - started) / 1000).toFixed(1)} s: ${url}`);
  return bytes;
}

async function run(budget: LoaderBudget = { deadlineMs: 0, startedAt: Date.now() }): Promise<Record<string, RegionData>> {
  const [controlPanelHtml, consignasHtml] = await Promise.all([
    fetchText(CONTROL_PANEL_URL, { timeoutMs: 30000, retries: 1, headers: { "user-agent": "Mozilla/5.0" } }),
    fetchText(INFO_CONSIGNAS_URL, { timeoutMs: 30000, retries: 1, headers: { "user-agent": "Mozilla/5.0" } }),
  ]);
  const latest = latestCompleteMonth(controlPanelHtml);
  const plants = parseAdmeConsignaPlantNames(consignasHtml);
  // Normalised like the header and the consignas names, or "menafra solar" never meets "Menafra Solar".
  for (const name of FALLBACK_RENEWABLE_PLANTS) plants.add(normalizePlantName(name));

  // Walk back from the month the control panel names to the newest one ADME
  // has filled in; three steps covers the two-month lag seen on 2026-11-21.
  const deadline = admeWalkDeadline(budget);
  let month = latest;
  for (let step = 0; step < 4; step++, month = previousMonth(month)) {
    const mm = String(month.month).padStart(2, "0");
    const url = `${RESTRICTIONS_URL}?anod=${month.year}&mesd=${mm}&anoh=${month.year}&mesh=${mm}`;
    const { xlsx, prefix } = splitAdmeWorkbookResponse(await fetchWorkbook(url, deadline));
    if (isUnpublishedAdmeMonth(prefix) || isEmptyAdmeWorkbook(xlsx)) {
      console.warn(`ADME ${month.year}-${mm} not published yet; trying the month before`);
      continue;
    }
    return buildUruguayRegions(
      parseAdmeRestrictionsXlsx(xlsx, plants),
      `${month.year}-${mm}, the newest month that is out: ${url}`,
    );
  }
  throw new Error(`ADME has published no Restricciones Operativas month from ${latest.year}-${String(latest.month).padStart(2, "0")} back four months`);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, run, {
    regionTier: "live" as const,
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("uruguay loader failed", err);
      process.exit(1);
    });
}

export const buildUruguayData = () => run();
