/**
 * Wind and solar that REE, the system operator of mainland Spain, turned down,
 * measured per quarter hour.
 *
 * Source: REE's I3DIA files, archive 32 in the ESIOS download centre, one zip
 * per day, published four or five days later. Open, no token:
 *   https://www.esios.ree.es/en/downloads
 *
 * Two kinds of cut are counted. The source note gives the volume of each.
 *
 * - For the grid: output that a line or a voltage limit cannot take, cut after
 *   the day-ahead market (sheet 03) or in real time (sheet 08). 4.65 TWh of
 *   wind and solar in 2025.
 * - For balance: REE turns other plants up for the grid, and wind and solar
 *   down by the same amount to make room (sheet 03, codes ECO*). 10.0 TWh in
 *   2025. Plants offer a price for this, but the energy is lost, not sold later
 *   in the day: in all of 2026 the final programme (P48, sheet 02) for wind and
 *   for solar ended each month below the level these cuts had left it at.
 *
 * For wind and solar panels the two come to 12.44 TWh in 2025, or 12.52 with the
 * cuts after dark that are left out here (see below). APPA, the trade body, has
 * 12.50 (chart 8.3 of its study of that year). 2 May and 5 August 2025 are not in
 * these sums, because REE filed them as workbooks without the zip.
 *   https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf
 *
 * Generation is that final programme, the schedule after every cut. From January
 * to May 2026 it had 5% more wind and solar than REE metered:
 *   https://www.ree.es/sites/default/files/publication/2026/06/downloadable/boletin-mensual-mayo-2026.pdf
 *
 * Solar panels sell some output for hours after dark, and REE cuts most of it.
 * They could not have made it, so it is left out: 0.08 TWh of cuts in 2025.
 * Solar thermal plants and solar plants with a battery do run after dark.
 *
 * Renewable hybrids, 1% of the cuts and 2% of the output, are filed by name.
 * With storage ("almacenamiento") they are solar plants with a battery: their
 * output follows the panels', with a second peak just after sunset. The others
 * are mostly wind: 70% of their output of 2026, by least squares on the output
 * of the wind and the solar fleet.
 *
 * Not here: cheap offers that the day-ahead market did not buy, 7.19 TWh in 2025
 * by the same study. No file lists them, and nobody told those plants to stop.
 * europe-low-prices.json.ts estimates them. Until December 2026 these rows were
 * ENTSO-E generation × 6.7% (wind) and × 3.9% (solar), a rate for such offers:
 *   https://alexandredanthine.substack.com/p/five-years-of-spanish-curtailment
 *
 * The islands are separate systems: spanish-islands.json.ts.
 */
import { pathToFileURL } from "node:url";
import { parseCsvLine } from "../lib/csv.js";
import { fetchBytes } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { sunIsDown } from "../lib/solar-mask.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unzipFiles } from "../lib/unzip.js";
import { measuredWasteRegion } from "../lib/waste-status.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";

const ARCHIVE = "https://api.esios.ree.es/archives/32/download";
const SPAIN = "Europe/Madrid";
/** Galicia, Catalonia, and both ends of Andalusia: when the sun is down there, it is down on the whole mainland. */
const MAINLAND_CORNERS = [
  { lat: 43.1, lon: -9.3 },
  { lat: 42.3, lon: 3.3 },
  { lat: 37.2, lon: -7.4 },
  { lat: 36.8, lon: -1.8 },
];
/** Days of files in the window. The archive can lack one, or have it without the zip, so ask for more. */
const WINDOW_DAYS = 30;
const MIN_DAYS = 28;
const REQUEST_DAYS = 40;
const QUARTER_HOUR_MS = 15 * 60_000;
/** The newest file is four or five days old; public holidays add a few. */
const STALE_AFTER_DAYS = 10;
/**
 * REE cut more than 1 GWh of wind and of solar on every day of 2025 and 2026 but
 * one, the day after the blackout of 28 April 2025. So a second day with less in
 * the window means that a name in the files has changed.
 */
const QUIET_DAY_MWH = 1_000;
const MAX_QUIET_DAYS = 1;
/**
 * The final programme had at least 30 GWh of wind and 34 GWh of solar on every
 * day of 2025 and 2026, and at most 11 GWh of the hybrids that count as wind.
 * So a day with much less means the same.
 */
const MIN_PROGRAMME_MWH = 20_000;
/** Cuts under codes that are not known yet, as a share of the rest, that can be left out. */
const MAX_UNKNOWN_SHARE = 0.01;
/** ESIOS's firewall refuses about a third of requests at random, at once. */
const REFUSED_RETRIES = 6;
/** Any other failure can take the whole time limit, so ask only once more. */
const FAILED_RETRIES = 1;
const RETRY_WAIT_MS = 2_000;
/** The 2 MB took 5 seconds in December 2026. The build allows 15 by default. */
const DOWNLOAD_TIMEOUT_MS = 60_000;

type CutKind = "grid" | "balance" | "unknown";
type Kind = CutKind | "programme";

/**
 * What a `Redespacho` code stands for. null is not a cut for the grid: an
 * imbalance, an outage or UPLMER (9 GWh in 15 months).
 */
function kindOf(sheet: string, code: string): CutKind | null {
  if (sheet === "03") {
    if (code.startsWith("UPLPVP")) return "grid"; // UPLPVPV, UPLPVPCBN, UPLPVPA
    return code.startsWith("ECO") ? "balance" : "unknown"; // ECO, ECOCB, ECOBSO, ECOBCBSO
  }
  if (code === "UPLTROR") return "grid";
  return /^(DESCOM\d|INDIS|UPLMER)$/.test(code) ? null : "unknown";
}

/** "stored" is solar that can run after dark: solar thermal plants, and solar plants with a battery. */
type Fuel = "wind" | "panels" | "stored";
type Sheet = "02" | "03" | "08";

/** "Eólica", "Solar fotovoltaica", "Solar térmica", "Híbrida renovable-almacenamiento" and 20 other names. */
function fuelOf(technology: string): Fuel | null {
  const name = technology.toLowerCase();
  if (name.startsWith("híbrida")) {
    if (!name.includes("renovable") || name.includes("no renovable")) return null;
    return name.includes("almacenamiento") ? "stored" : "wind";
  }
  if (name.includes("eólica")) return "wind";
  if (name.includes("fotovolt")) return "panels";
  return name.includes("solar") ? "stored" : null;
}

/** MWh in each quarter hour of the local day (92, 96 or 100 of them). */
export type SpanishDay = Record<Kind, { wind: number[]; solar: number[] }> & {
  /** Cuts for the grid or for balance to solar panels after dark, which are not in the rest. */
  afterDarkMWh: number;
};

interface SheetRow {
  kind: Kind;
  fuel: Fuel;
  /** MWh per quarter hour, positive for a cut too. */
  mwh: number[];
}

const spanishNumber = (cell: string) => Number(cell.replaceAll(".", "").replace(",", "."));

/** One I3DIA sheet as rows of cells by column name, with their quarter hours as numbers. Its header starts with `columns[0]`. */
function sheetRows(csv: string, sheet: string, quarters: number, columns: string[]) {
  const lines = csv.split(/\r?\n/).map((line) => parseCsvLine(line, ";"));
  const headerAt = lines.findIndex((cells) => cells[0] === columns[0]);
  const header = lines[headerAt] ?? [];
  const first = header.indexOf("Total") + 1;
  // The quarter hours are numbered 1, 2, 3 and so on after the total.
  const numbered = header.slice(first).filter((cell) => /^\d+$/.test(cell.trim())).length;
  if (first === 0 || numbered !== quarters || columns.some((name) => !header.includes(name))) {
    throw new Error(`I3DIA sheet ${sheet}: unexpected layout (${header.slice(0, 6).join("; ").slice(0, 120)})`);
  }
  return lines.slice(headerAt + 1).map((cells) => ({
    cell: (name: string) => cells[header.indexOf(name)] ?? "",
    mwh: Array.from({ length: quarters }, (_, i) => spanishNumber(cells[first + i] ?? "") || 0),
  }));
}

/** The rows of sheet 03 or 08 in which the operator turns wind, solar or renewable hybrids down. */
function sheetCuts(csv: string, sheet: string, quarters: number): SheetRow[] {
  if (csv.trim() === "Sin contenido") return []; // nothing was redispatched
  return sheetRows(csv, sheet, quarters, ["Redespacho", "Sentido", "Concepto"]).flatMap(({ cell, mwh }): SheetRow[] => {
    const fuel = fuelOf(cell("Concepto"));
    if (!fuel || cell("Sentido") !== "Bajar") return [];
    const code = cell("Redespacho");
    const kind = kindOf(sheet, code);
    if (kind === "unknown") console.warn(`spain-esios: sheet ${sheet} has a new code, ${code.slice(0, 40)}`);
    return kind ? [{ kind, fuel, mwh: mwh.map((value) => Math.max(0, -value)) }] : [];
  });
}

/** The final programme (P48) of wind, solar and renewable hybrids, in sheet 02. */
function sheetProgramme(csv: string, quarters: number): SheetRow[] {
  return sheetRows(csv, "02", quarters, ["Concepto"]).flatMap(({ cell, mwh }): SheetRow[] => {
    const fuel = fuelOf(cell("Concepto"));
    return fuel ? [{ kind: "programme", fuel, mwh }] : [];
  });
}

/** One day's file, as the CSV text of three of its sheets. */
export function parseSpanishDay(day: string, sheets: Record<Sheet, string>): SpanishDay {
  const start = zonedDayStartMs(day, SPAIN);
  const quarters = (zonedDayStartMs(addDays(day, 1), SPAIN) - start) / QUARTER_HOUR_MS;
  const dark = Array.from({ length: quarters }, (_, i) => sunIsDown(new Date(start + (i + 0.5) * QUARTER_HOUR_MS), MAINLAND_CORNERS));
  const rows = [
    ...sheetProgramme(sheets["02"], quarters),
    ...sheetCuts(sheets["03"], "03", quarters),
    ...sheetCuts(sheets["08"], "08", quarters),
  ];
  const sum = (kind: Kind) => {
    const byFuel = (fuel: Fuel) => {
      const total = new Array<number>(quarters).fill(0);
      for (const row of rows) {
        if (row.kind === kind && row.fuel === fuel) row.mwh.forEach((mwh, i) => (total[i] += mwh));
      }
      return total;
    };
    const panels = byFuel("panels");
    return { wind: byFuel("wind"), solar: byFuel("stored").map((mwh, i) => mwh + (dark[i] ? 0 : panels[i])) };
  };
  const afterDarkMWh = rows
    .filter((row) => row.fuel === "panels" && (row.kind === "grid" || row.kind === "balance"))
    .reduce((total, row) => total + row.mwh.reduce((part, mwh, i) => part + (dark[i] ? mwh : 0), 0), 0);
  return { programme: sum("programme"), grid: sum("grid"), balance: sum("balance"), unknown: sum("unknown"), afterDarkMWh };
}

/** The sheets are in Latin-1. Read as UTF-8 if REE changes that, "Eólica" would match nothing in the other. */
function sheetText(bytes: Buffer): string {
  const utf8 = bytes.toString("utf8");
  return utf8.includes("\uFFFD") ? bytes.toString("latin1") : utf8;
}

/** The archive's answer is a zip of daily zips, I3DIA_20261220.zip, each with one CSV per sheet. Reads the newest 30. */
export function readArchive(zip: Uint8Array): Map<string, SpanishDay> {
  const days = new Map<string, SpanishDay>();
  const files = [...unzipFiles(zip, (entry) => /^I3DIA_\d{8}\.zip$/.test(entry))];
  for (const [name, file] of files.sort(([a], [b]) => a.localeCompare(b)).slice(-WINDOW_DAYS)) {
    const day = name.replace(/^I3DIA_(\d{4})(\d{2})(\d{2})\.zip$/, "$1-$2-$3");
    const sheets: Partial<Record<Sheet, string>> = {};
    for (const [sheetName, csv] of unzipFiles(file, (entry) => /^I3DIA(02|03|08)_\d{8}\.csv$/.test(entry))) {
      sheets[sheetName.slice(5, 7) as Sheet] = sheetText(csv);
    }
    const { "02": programme, "03": dayAhead, "08": realTime } = sheets;
    if (!programme || !dayAhead || !realTime) throw new Error(`${name}: sheet 02, 03 or 08 is missing`);
    days.set(day, parseSpanishDay(day, { "02": programme, "03": dayAhead, "08": realTime }));
  }
  return days;
}

export function buildSpain(days: Map<string, SpanishDay>, now: Date): Record<string, RegionData> {
  const window = [...days.keys()].sort();
  if (window.length < MIN_DAYS) throw new Error(`ESIOS archive 32: ${window.length} daily files, need ${MIN_DAYS}`);
  const [firstDay, lastDay] = [window[0], window[window.length - 1]];
  const total = (day: string, kind: Kind, fuel: "wind" | "solar") => days.get(day)![kind][fuel].reduce((sum, mwh) => sum + mwh, 0);
  let known = 0;
  let unknown = 0;
  for (const fuel of ["wind", "solar"] as const) {
    const cuts = window.map((day) => total(day, "grid", fuel) + total(day, "balance", fuel));
    const quiet = window.filter((_, i) => cuts[i] < QUIET_DAY_MWH);
    if (quiet.length > MAX_QUIET_DAYS) {
      throw new Error(`ESIOS archive 32: hardly any ${fuel} was cut on ${quiet.join(", ").slice(0, 120)}, so a name may have changed`);
    }
    const idle = window.find((day) => total(day, "programme", fuel) < MIN_PROGRAMME_MWH);
    if (idle) {
      throw new Error(`ESIOS archive 32: hardly any ${fuel} in the final programme of ${idle}, so a name may have changed`);
    }
    known += cuts.reduce((sum, mwh) => sum + mwh, 0);
    unknown += window.reduce((sum, day) => sum + total(day, "unknown", fuel), 0);
  }
  if (unknown > MAX_UNKNOWN_SHARE * known) {
    throw new Error(`ESIOS archive 32: ${Math.round(unknown)} MWh cut under codes that are not known, against ${Math.round(known)}`);
  }

  const afterDarkGWh = window.reduce((sum, day) => sum + days.get(day)!.afterDarkMWh, 0) / 1000;
  const region = (id: string, fuel: "wind" | "solar") => {
    const cuts: CurtailmentPoint[] = [];
    const generation: CurtailmentPoint[] = [];
    const mwhOf = { grid: 0, balance: 0 };
    for (const day of window) {
      const { grid, balance, programme } = days.get(day)!;
      const start = zonedDayStartMs(day, SPAIN);
      grid[fuel].forEach((gridMWh, i) => {
        const balanceMWh = balance[fuel][i];
        mwhOf.grid += gridMWh;
        mwhOf.balance += balanceMWh;
        const at = { utcTimestamp: new Date(start + i * QUARTER_HOUR_MS).toISOString(), intervalHours: 0.25 };
        cuts.push({ ...at, mw: (gridMWh + balanceMWh) * 4 });
        generation.push({ ...at, mw: programme[fuel][i] * 4 });
      });
    }
    return measuredWasteRegion(
      id,
      cuts,
      `REE I3DIA (ESIOS archive 32): ${fuel} turned down by the system operator, per quarter hour, ` +
        `${firstDay} to ${lastDay}. ${Math.round(mwhOf.grid / 1000)} GWh for grid limits and ` +
        `${Math.round(mwhOf.balance / 1000)} GWh to make room for plants turned up for the grid. ` +
        `Offers the market did not buy are not counted` +
        (fuel === "solar" ? `, nor are ${Math.round(afterDarkGWh)} GWh cut from solar panels after dark. ` : ". ") +
        `Generation is REE's final programme (P48) for the same days, ` +
        `about 5% above metered output.`,
      { now, staleAfterDays: STALE_AFTER_DAYS, generation },
    );
  };
  return { "spain-wind": region("spain-wind", "wind"), "spain-solar": region("spain-solar", "solar") };
}

/** One archive request, repeated when the firewall refuses it and once after any other failure. */
export async function fetchArchive(
  url: string,
  fetcher: (url: string, opts: { retries: number; timeoutMs: number }) => Promise<Uint8Array> = fetchBytes,
  waitMs = RETRY_WAIT_MS,
): Promise<Uint8Array> {
  let refusals = 0;
  let failures = 0;
  for (;;) {
    try {
      return await fetcher(url, { retries: 0, timeoutMs: DOWNLOAD_TIMEOUT_MS });
    } catch (err) {
      const refused = err instanceof Error && err.message.startsWith("HTTP 403");
      const count = refused ? ++refusals : ++failures;
      if (count > (refused ? REFUSED_RETRIES : FAILED_RETRIES)) throw err;
      await new Promise((resolve) => setTimeout(resolve, waitMs * count));
    }
  }
}

export function archiveUrl(now: Date): string {
  const today = zonedDay(now.getTime(), SPAIN);
  const params = new URLSearchParams({
    locale: "es",
    date_type: "datos",
    start_date: `${addDays(today, -REQUEST_DAYS)}T00:00:00+00:00`,
    end_date: `${today}T23:59:59+00:00`,
  });
  return `${ARCHIVE}?${params.toString()}`;
}

export async function loadSpain(now = new Date()): Promise<Record<string, RegionData>> {
  return buildSpain(readArchive(await fetchArchive(archiveUrl(now))), now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("spain-esios", () => loadSpain(), { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("spain-esios loader failed", err);
      process.exit(1);
    });
}
