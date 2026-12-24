import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "url";
import { fetchText } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { localMonthsInWindow } from "../lib/local-days.js";
import {
  latestCompleteUtcDayProfileGW,
  peakGW,
  timeOfDayAverageGW,
  totalTWh30d,
  trailingDays,
} from "../lib/profile.js";
import { DEFAULT_STALENESS_THRESHOLD_HOURS, withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";

/**
 * Brazil's hydro spill that turbines could have used, by river basin, with
 * Itaipu split between its two owners.
 *
 * ONS publishes "energia vertida turbinável" (EVT) for every hydro plant it
 * dispatches, about 150 of them, hour by hour. It is the smaller of two
 * figures ONS also publishes: the energy in the water sent over the spillway,
 * less the part it marks as not usable by turbines, and the capacity the plant
 * had spare. So it is output the grid had no use for, not flood water. (Checked
 * on every row from January 2025 to 22 December 2026: 2.6 million, no
 * exceptions.)
 *
 * Dataset, dictionary and licence (CC-BY):
 * https://dados.ons.org.br/dataset/energia-vertida-turbinavel
 */
const CACHE_NAME = "brazil-hydro";
const MONTHLY_CSV_URL =
  "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/energia_vertida_turbinavel_ho/ENERGIA_VERTIDA_TURBINAVEL_";

/** ONS stamps and files by Brasília time, which has had no daylight saving since 2019. */
const ONS_UTC_OFFSET_HOURS = -3;
const WINDOW_DAYS = 30;
/**
 * How late ONS may run before it counts as stalled. It adds each day at about
 * 22:00 UTC on the next, so the newest hour is normally 20 to 44 hours old.
 * Within this lag a new month may have no file yet. Past it that file must
 * load, and a region whose newest hour is older reads `degraded`.
 */
const PUBLICATION_LAG_DAYS = 3;
/**
 * 27.5 of the 30 days: below it, scripts/lib/window-ratio.ts would call the
 * total short. A region needs this many hours, and so does each main plant.
 */
const MIN_HOURS = 660;
/** A region reads `degraded` when gaps in the file may hide more of its spill than this. */
const MAX_HIDDEN_SHARE = 0.05;

/** The ONS basins (`nom_bacia`) behind each region. Itaipu is on the Paraná but has regions of its own. */
const BASINS = {
  "brazil-madeira-hydro": {
    rivers: "Madeira, Jamari, Guaporé, Comemoração and Aripuanã",
    basins: ["MADEIRA", "JAMARI", "GUAPORE", "COMEMORACAO", "ARIPUANA"],
  },
  "brazil-teles-pires-hydro": { rivers: "Teles Pires, Apiacás and Juruena", basins: ["TELES PIRES"] },
  "brazil-xingu-hydro": { rivers: "Xingu (Belo Monte)", basins: ["XINGU"] },
  "brazil-lower-amazon-hydro": {
    rivers: "Jari, Araguari, Curuá-Una and Uatumã",
    basins: ["JARI", "ARAGUARI", "CURUA UNA", "UATUMA"],
  },
  "brazil-tocantins-hydro": { rivers: "Tocantins", basins: ["TOCANTINS"] },
  "brazil-sao-francisco-hydro": {
    rivers: "São Francisco, Parnaíba and Paraguaçu",
    basins: ["SAO FRANCISCO", "PARNAIBA", "PARAGUACU"],
  },
  "brazil-east-hydro": {
    rivers: "Jequitinhonha, Doce, Paraíba do Sul, Itabapoana, Mucuri and Santa Maria da Vitória",
    basins: ["JEQUITINHONHA", "DOCE", "PARAIBA DO SUL", "ITABAPOANA", "MUCURI", "SANTA MARIA VIT"],
  },
  "brazil-upper-parana-hydro": {
    rivers: "Paraná above Itaipu, Grande, Paranaíba, Tietê, Paranapanema and upper Paraguay",
    basins: ["PARANA", "GRANDE", "PARANAIBA", "TIETE", "PARANAPANEMA", "PARAGUAI"],
  },
  "brazil-iguacu-hydro": { rivers: "Iguaçu", basins: ["IGUACU"] },
  "brazil-south-hydro": {
    rivers: "Uruguai, Ijuí, Jacuí, Antas, Itajaí and Capivari",
    basins: ["URUGUAI", "IJUI", "JACUI", "ANTAS", "ITAJAI", "CAPIVARI"],
  },
} as const satisfies Record<string, { rivers: string; basins: readonly string[] }>;

type BasinRegionId = keyof typeof BASINS;
type Group = BasinRegionId | "itaipu";
export type BrazilHydroRegionId = BasinRegionId | "brazil-itaipu-hydro" | "paraguay";

const BASIN_REGION_IDS = Object.keys(BASINS) as BasinRegionId[];
const GROUPS: readonly Group[] = [...BASIN_REGION_IDS, "itaipu"];

const GROUP_OF_BASIN = new Map<string, Group>(
  BASIN_REGION_IDS.flatMap((id) => BASINS[id].basins.map((basin) => [basin, id] as [string, Group])),
);

/**
 * The plants that gave at least 5% of their region's usable spill from 2018 to
 * 2026, by ONS code (`cod_usina`). A region without one of them is not
 * complete, however well the others report. In those nine years none was out of
 * the file for more than a week.
 */
export const MAIN_PLANTS: Record<Group, Record<string, string>> = {
  "brazil-madeira-hydro": { 285: "JIRAU", 287: "SANTO ANTONIO", 310: "DARDANELOS" },
  "brazil-teles-pires-hydro": { 229: "TELES PIRES", 230: "SAO MANOEL", 227: "SINOP" },
  "brazil-xingu-hydro": { 288: "BELO MONTE" },
  "brazil-lower-amazon-hydro": {
    286: "STO ANTONIO DO JARI", 204: "CACHOEIRA CALDEIRAO", 284: "FERREIRA GOMES", 280: "COARACY NUNES",
  },
  "brazil-tocantins-hydro": { 275: "TUCURUI", 267: "ESTREITO" },
  "brazil-sao-francisco-hydro": {
    178: "XINGO", 174: "P. AFONSO 1,2,3", 172: "LUIZ GONZAGA", 169: "SOBRADINHO", 173: "APOLONIO SALES",
    190: "BOA ESPERANÇA",
  },
  "brazil-east-hydro": {
    154: "ITAPEBI", 143: "AIMORES", 130: "ILHA POMBOS", 141: "BAGUARI", 193: "SA CARVALHO", 144: "MASCARENHAS",
  },
  "brazil-upper-parana-hydro": {
    45: "JUPIA", 34: "I. SOLTEIRA", 281: "PONTE DE PEDRA", 57: "GOV JAYME CANET JR", 17: "MARIMBONDO",
    18: "A. VERMELHA",
  },
  "brazil-iguacu-hydro": {
    74: "G. B. MUNHOZ", 82: "SALTO CAXIAS", 77: "SALTO SANTIAGO", 76: "SEGREDO", 78: "SALTO OSORIO",
    83: "BAIXO IGUACU",
  },
  "brazil-south-hydro": {
    103: "FOZ CHAPECO", 92: "ITÁ", 90: "CAMPOS NOVOS", 91: "MACHADINHO", 86: "BARRA GRANDE",
  },
  itaipu: { 66: "ITAIPU" },
};

/** The 1973 treaty divides Itaipu's output equally between Brazil and Paraguay (article XIII). */
const ITAIPU_SHARE = 0.5;

const plain = (name: string): string =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();

/**
 * Itaipu goes by its code or its name, whichever is left if ONS changes the
 * other: its basin alone would put it in the upper Paraná.
 *
 * A basin that is not in BASINS stops the loader until someone adds it. It may
 * be a new name for one of them, and its plants would then move to another
 * region or be counted twice. ONS has added two basins since 2015 and renamed
 * none.
 */
function groupOf(basin: string, plant: string, code: string): Group {
  if (code in MAIN_PLANTS.itaipu || plain(plant).includes("ITAIPU")) return "itaipu";
  const group = GROUP_OF_BASIN.get(plain(basin));
  if (!group) throw new Error(`ONS hydro: basin "${basin}" (plant "${plant}") is not in BASINS`);
  return group;
}

/** One plant's hour. */
export interface PlantHour {
  utcTimestamp: string;
  /** ONS's number for the plant (`cod_usina`), which a change of name leaves alone. */
  code: string;
  plant: string;
  /** Spill the turbines could have used, average MW over the hour. */
  spillMw: number;
  /** What the plant generated, average MW over the hour. */
  generationMw: number;
}

/** A region's hour: the sum over its plants. */
interface HydroHour {
  utcTimestamp: string;
  spillMw: number;
  generationMw: number;
  /** Whether every main plant is in the sum. */
  complete: boolean;
}

const COLUMNS = {
  basin: "nom_bacia",
  plant: "nom_reservatorio",
  code: "cod_usina",
  time: "din_instante",
  generation: "val_geracao",
  spill: "val_energiavertidaturbinavel",
} as const;

/** "2026-12-22 14:00:00" in Brasília to an ISO UTC hour; null when it is not a timestamp. */
function utcHour(local: string): string | null {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):00:00$/);
  if (!m) return null;
  const [year, month, day, hour] = m.slice(1).map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - ONS_UTC_OFFSET_HOURS)).toISOString();
}

/** Blank is missing, not zero: `Number("")` would make it 0. */
const megawatts = (cell: string | undefined): number => (cell?.trim() ? Number(cell) : NaN);

/** One file's rows by region. A row without both figures is left out. */
export function parseOnsHydroCsv(csv: string): Record<Group, PlantHour[]> {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = lines[0].split(";");
  const at = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, column]) => [key, header.indexOf(column)]),
  ) as Record<keyof typeof COLUMNS, number>;
  const missing = Object.entries(COLUMNS).filter(([key]) => at[key as keyof typeof COLUMNS] === -1);
  if (missing.length) throw new Error(`ONS hydro CSV is missing ${missing.map(([, column]) => column).join(", ")}`);

  const rows = Object.fromEntries(GROUPS.map((group) => [group, [] as PlantHour[]])) as Record<Group, PlantHour[]>;
  const groups = new Map<string, Group>();
  const times = new Map<string, string | null>();

  for (const line of lines.slice(1)) {
    if (!line) continue;
    const cells = line.split(";");
    const spillMw = megawatts(cells[at.spill]);
    const generationMw = megawatts(cells[at.generation]);
    if (!Number.isFinite(spillMw) || !Number.isFinite(generationMw)) continue;

    const local = cells[at.time]?.trim() ?? "";
    let utcTimestamp = times.get(local);
    if (utcTimestamp === undefined) times.set(local, (utcTimestamp = utcHour(local)));
    if (utcTimestamp === null) continue;

    const [basin, plant, code] = [cells[at.basin], cells[at.plant], cells[at.code]];
    const place = `${basin};${plant};${code}`;
    let group = groups.get(place);
    if (group === undefined) groups.set(place, (group = groupOf(basin, plant, code)));

    rows[group].push({
      utcTimestamp,
      code,
      plant,
      spillMw: Math.max(0, spillMw),
      generationMw: Math.max(0, generationMw),
    });
  }
  return rows;
}

/** The plants' sums, hour by hour, oldest first. */
function sumByHour(rows: PlantHour[], mainPlants: Record<string, string>): HydroHour[] {
  const expected = Object.keys(mainPlants).length;
  const hours = new Map<string, { spillMw: number; generationMw: number; mainPlants: number }>();
  for (const { utcTimestamp, code, spillMw, generationMw } of rows) {
    let hour = hours.get(utcTimestamp);
    if (!hour) hours.set(utcTimestamp, (hour = { spillMw: 0, generationMw: 0, mainPlants: 0 }));
    hour.spillMw += spillMw;
    hour.generationMw += generationMw;
    if (code in mainPlants) hour.mainPlants++;
  }
  return [...hours]
    .map(([utcTimestamp, { mainPlants: reported, ...sums }]) => ({ utcTimestamp, ...sums, complete: reported === expected }))
    .sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp));
}

/**
 * The monthly files that cover the window, oldest first. The window ends on
 * the newest day published, up to PUBLICATION_LAG_DAYS ago, so it starts that
 * much earlier too. A month that began within the lag may have no file yet;
 * every other one must load.
 */
export function onsHydroFiles(now: Date): Array<{ url: string; required: boolean }> {
  const lagged = new Date(now.getTime() - PUBLICATION_LAG_DAYS * 86_400_000);
  const required = new Set(localMonthsInWindow(lagged, ONS_UTC_OFFSET_HOURS, WINDOW_DAYS));
  return localMonthsInWindow(now, ONS_UTC_OFFSET_HOURS, WINDOW_DAYS + PUBLICATION_LAG_DAYS).map((month) => ({
    url: `${MONTHLY_CSV_URL}${month.replace("-", "_")}.csv`,
    required: required.has(month),
  }));
}

interface Coverage {
  /** Plants with a row in the window. */
  plants: number;
  /** Of the region's spill, published and hidden together, what the file's gaps may hide. */
  hiddenShare: number;
  /** The plants whose gaps may hide some. */
  gapsAt: string[];
  /** Main plants with fewer than MIN_HOURS hours, whatever they spilled in the rest. */
  shortMainPlants: string[];
}

/**
 * How complete a window is. Every plant in it is expected in every hour, and
 * an hour without a row may hide that plant's own average spill. That goes for
 * the hours before a plant's first row too, because a plant can join the file
 * long after it started running. A plant with no row in the whole window has no
 * average, so it is missed only if it is a main plant: three small ones without
 * usable spill come and go.
 */
function coverage(rows: PlantHour[], mainPlants: Record<string, string>): Coverage {
  const plants = new Map<string, { plant: string; hours: number; spillMwh: number }>();
  for (const { code, plant, spillMw } of rows) {
    const { hours, spillMwh } = plants.get(code) ?? { hours: 0, spillMwh: 0 };
    plants.set(code, { plant, hours: hours + 1, spillMwh: spillMwh + spillMw });
  }
  let publishedMwh = 0;
  let hiddenMwh = 0;
  const gapsAt: string[] = [];
  for (const { plant, hours, spillMwh } of plants.values()) {
    publishedMwh += spillMwh;
    const mayHideMwh = (WINDOW_DAYS * 24 - hours) * (spillMwh / hours);
    if (mayHideMwh > 0) {
      hiddenMwh += mayHideMwh;
      gapsAt.push(plant);
    }
  }
  return {
    plants: plants.size,
    hiddenShare: hiddenMwh > 0 ? hiddenMwh / (publishedMwh + hiddenMwh) : 0,
    gapsAt,
    shortMainPlants: Object.entries(mainPlants)
      .filter(([code]) => (plants.get(code)?.hours ?? 0) < MIN_HOURS)
      .map(([, plant]) => plant),
  };
}

/** What the window lacks, for `sourceNote`. Empty when it is complete. */
function gapNote({ hiddenShare, gapsAt, shortMainPlants }: Coverage): string {
  const hidesMuch = hiddenShare > MAX_HIDDEN_SHARE;
  const plants = [...new Set([...shortMainPlants, ...(hidesMuch ? gapsAt : [])])];
  if (!plants.length) return "";
  return (
    `The ONS file has hours missing for ${plants.length > 3 ? `${plants.length} plants` : plants.join(", ")}` +
    `${hidesMuch ? `, which may hide about ${Math.round(hiddenShare * 100)}% of the spill` : ""}. They are not filled in.`
  );
}

function toRegion(
  regionId: BrazilHydroRegionId,
  hours: HydroHour[],
  covered: Coverage,
  share: number,
  sourceNote: string,
  now: Date,
): RegionData {
  const series = (of: HydroHour[], mw: (hour: HydroHour) => number): CurtailmentPoint[] =>
    of.map((hour) => ({ utcTimestamp: hour.utcTimestamp, mw: mw(hour) * share }));
  const spill = series(hours, (hour) => hour.spillMw);
  const generation = series(hours, (hour) => hour.generationMw);
  const totalTWh = totalTWh30d(spill);
  const newestHour = hours[hours.length - 1].utcTimestamp;
  const onTime = relayFreshness(newestHour, now, PUBLICATION_LAG_DAYS) === "live";
  const gaps = gapNote(covered);
  return {
    regionId,
    profile: timeOfDayAverageGW(spill),
    // The latest day every main plant reported in full: without one of them a day reads too low.
    latestProfile: latestCompleteUtcDayProfileGW(series(hours.filter((hour) => hour.complete), (hour) => hour.spillMw)),
    totalTWh,
    peakGW: peakGW(spill),
    lastUpdated: newestHour,
    // A file that has stopped growing still downloads, so then the age shown is the data's.
    lastSuccessAt: onTime ? now.toISOString() : newestHour,
    sourceNote: gaps ? `${sourceNote} ${gaps}` : sourceNote,
    sourceStatus: onTime && !gaps ? "live" : "degraded",
    wasteStatus: totalTWh > 0 ? "measured" : "measured-zero",
    generationProfile: timeOfDayAverageGW(generation),
    generationTotalTWh: totalTWh30d(generation),
    generationBasis: "measured-independent",
  };
}

const MEASURE = "ONS hourly spill the turbines could have used (energia vertida turbinável)";

/**
 * A region's last good record, for a window with too few hours. Its data and
 * times stay as they were. It reads `degraded` once it is a day old, or if it
 * was `degraded` already.
 */
function keepLastGood(
  regionId: BrazilHydroRegionId,
  lastGood: Record<string, RegionData>,
  reason: string,
  now: Date,
): RegionData {
  const record = lastGood[regionId];
  if (!record) throw new Error(`ONS hydro: ${regionId} ${reason}, and has no last-good record`);
  console.warn(`brazil-hydro: ${regionId} ${reason}; keeping its last-good record`);
  const ageHours = (now.getTime() - Date.parse(record.lastSuccessAt)) / 3_600_000;
  const recent = record.sourceStatus !== "degraded" && ageHours <= DEFAULT_STALENESS_THRESHOLD_HOURS;
  return { ...record, sourceStatus: recent ? "cached" : "degraded" };
}

/**
 * The trailing 30 days of every region from the parsed files, oldest first.
 *
 * Each region stands alone. One with fewer than MIN_HOURS hours keeps its last
 * good record. One with a main plant that short, or whose gaps may hide more
 * than MAX_HIDDEN_SHARE of its spill, is published as `degraded` with a note
 * that names the plants.
 *
 * Throws, so that the whole last good snapshot is served, when every region is
 * short or no plant in the country spilled anything. A basin or the Itaipu half
 * can be at zero for months; the whole country never has been (the lowest month
 * since 2018 is 0.10 TWh, August 2020), so that is a feed writing zeros.
 */
export function buildBrazilHydroRegions(
  files: Array<Record<Group, PlantHour[]>>,
  {
    now = new Date(),
    lastGood = {},
    mainPlants = MAIN_PLANTS,
  }: { now?: Date; lastGood?: Record<string, RegionData>; mainPlants?: typeof MAIN_PLANTS } = {},
): Record<BrazilHydroRegionId, RegionData> {
  const windows = Object.fromEntries(
    GROUPS.map((group) => {
      const rows = trailingDays(files.flatMap((file) => file[group]), WINDOW_DAYS);
      return [group, { hours: sumByHour(rows, mainPlants[group]), covered: coverage(rows, mainPlants[group]) }];
    }),
  ) as Record<Group, { hours: HydroHour[]; covered: Coverage }>;

  if (GROUPS.every((group) => windows[group].hours.length < MIN_HOURS)) {
    throw new Error(`ONS hydro: every region has under ${MIN_HOURS} hours in the last ${WINDOW_DAYS} days`);
  }
  if (GROUPS.every((group) => windows[group].hours.every((hour) => hour.spillMw === 0))) {
    throw new Error(`ONS hydro: no spill at any plant in ${WINDOW_DAYS} days, which has not happened since 2018`);
  }

  const region = (id: BrazilHydroRegionId, group: Group, share: number, note: string): RegionData => {
    const { hours, covered } = windows[group];
    if (hours.length < MIN_HOURS) {
      return keepLastGood(id, lastGood, `has ${hours.length} hours in ${WINDOW_DAYS} days, needs ${MIN_HOURS}`, now);
    }
    return toRegion(id, hours, covered, share, note, now);
  };

  const out = {} as Record<BrazilHydroRegionId, RegionData>;
  for (const id of BASIN_REGION_IDS) {
    const count = windows[id].covered.plants;
    out[id] = region(
      id, id, 1,
      `${MEASURE}, ${count} ${count === 1 ? "plant" : "plants"} on the ${BASINS[id].rivers}. ` +
        `Water ONS marks as not usable by turbines is left out.`,
    );
  }
  const half = `${MEASURE}, measured for the whole plant and split equally, as the 1973 treaty divides its output.`;
  out["brazil-itaipu-hydro"] = region("brazil-itaipu-hydro", "itaipu", ITAIPU_SHARE, `Brazil's half of Itaipu. ${half}`);
  out.paraguay = region(
    "paraguay", "itaipu", 1 - ITAIPU_SHARE,
    `Paraguay's half of Itaipu. ${half} Yacyretá and Acaray are not in the ONS file, so this is a floor.`,
  );
  return out;
}

/** Empty when there is no readable snapshot; a region that needs one then stops the loader. */
function readLastGood(): Record<string, RegionData> {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), "data", "snapshots", "last-good", `${CACHE_NAME}.json`), "utf-8"));
  } catch {
    return {};
  }
}

const run = async (): Promise<Record<BrazilHydroRegionId, RegionData>> => {
  const now = new Date();
  const files: Array<Record<Group, PlantHour[]>> = [];
  for (const { url, required } of onsHydroFiles(now)) {
    let csv: string;
    try {
      csv = await fetchText(url, required ? {} : { retries: 0 });
    } catch (err) {
      if (required) throw err;
      console.warn(`brazil-hydro: this month's file is not out yet: ${(err as Error).message}`);
      continue;
    }
    files.push(parseOnsHydroCsv(csv));
  }
  return buildBrazilHydroRegions(files, { now, lastGood: readLastGood() });
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(CACHE_NAME, run, { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("brazil-hydro loader failed", err);
      process.exit(1);
    });
}
