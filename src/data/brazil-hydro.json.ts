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
const HOUR_MS = 3_600_000;
const WINDOW_DAYS = 30;
/**
 * How late ONS may run before it counts as stalled. It adds each day at about
 * 22:00 UTC on the next, so the newest hour is normally 20 to 44 hours old.
 * Within this lag a new month may have no file yet. Past it that file must
 * load, and a region whose newest hour is older reads `degraded`.
 */
const PUBLICATION_LAG_DAYS = 3;
/** 27.5 of the 30 days: below it, scripts/lib/window-ratio.ts would call the total short. */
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

/** For a basin ONS adds later: the region that covers most of its subsystem. */
const GROUP_OF_SUBSYSTEM: Record<string, Group> = {
  N: "brazil-tocantins-hydro",
  NE: "brazil-sao-francisco-hydro",
  SE: "brazil-upper-parana-hydro",
  S: "brazil-south-hydro",
};

/** The 1973 treaty divides Itaipu's output equally between Brazil and Paraguay (article XIII). */
const ITAIPU_SHARE = 0.5;

const plain = (name: string): string =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();

function groupOf(subsystem: string, basin: string, plant: string): Group {
  if (plain(plant).includes("ITAIPU")) return "itaipu";
  const group = GROUP_OF_BASIN.get(plain(basin)) ?? GROUP_OF_SUBSYSTEM[plain(subsystem)];
  if (!group) throw new Error(`ONS hydro: no region for basin "${basin}" in subsystem "${subsystem}"`);
  return group;
}

export interface HydroHour {
  utcTimestamp: string;
  /** Spill the turbines could have used, average MW over the hour. */
  spillMw: number;
  /** What the same plants generated, average MW over the hour. */
  generationMw: number;
}

export interface HydroGroup {
  /** The plants' sums, hour by hour. */
  hours: HydroHour[];
  /** Each plant's own hours, to tell a gap in the file from an hour without spill. */
  plants: Map<string, HydroHour[]>;
}

const COLUMNS = {
  subsystem: "id_subsistema",
  basin: "nom_bacia",
  plant: "nom_reservatorio",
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

/**
 * One monthly file, summed over the plants of each group. A row without both
 * figures is left out of both sums, so they always cover the same plants.
 */
export function parseOnsHydroCsv(csv: string): Record<Group, HydroGroup> {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = lines[0].split(";");
  const at = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, column]) => [key, header.indexOf(column)]),
  ) as Record<keyof typeof COLUMNS, number>;
  const missing = Object.entries(COLUMNS).filter(([key]) => at[key as keyof typeof COLUMNS] === -1);
  if (missing.length) throw new Error(`ONS hydro CSV is missing ${missing.map(([, column]) => column).join(", ")}`);

  const sums = Object.fromEntries(
    GROUPS.map((group) => [group, { hours: new Map<string, HydroHour>(), plants: new Map<string, HydroHour[]>() }]),
  ) as Record<Group, { hours: Map<string, HydroHour>; plants: Map<string, HydroHour[]> }>;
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

    const [subsystem, basin, plant] = [cells[at.subsystem], cells[at.basin], cells[at.plant]];
    const place = `${subsystem};${basin};${plant}`;
    let group = groups.get(place);
    if (group === undefined) groups.set(place, (group = groupOf(subsystem, basin, plant)));

    const { hours, plants } = sums[group];
    const own = { utcTimestamp, spillMw: Math.max(0, spillMw), generationMw: Math.max(0, generationMw) };
    const plantHours = plants.get(plant);
    if (plantHours) plantHours.push(own);
    else plants.set(plant, [own]);
    let hour = hours.get(utcTimestamp);
    if (!hour) hours.set(utcTimestamp, (hour = { utcTimestamp, spillMw: 0, generationMw: 0 }));
    hour.spillMw += own.spillMw;
    hour.generationMw += own.generationMw;
  }

  return Object.fromEntries(
    GROUPS.map((group) => [
      group,
      {
        hours: [...sums[group].hours.values()].sort((a, b) => a.utcTimestamp.localeCompare(b.utcTimestamp)),
        plants: sums[group].plants,
      },
    ]),
  ) as Record<Group, HydroGroup>;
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

interface HiddenSpill {
  /** Of the region's spill, published and hidden together. */
  share: number;
  plants: string[];
}

/**
 * What gaps in the file may hide from a window: the hours a plant has no row
 * for, at that plant's own average spill. Hours before its first row are not a
 * gap, because ONS adds plants to the file (four since September 2025).
 */
function hiddenSpill(window: HydroHour[], plants: Map<string, HydroHour[]>): HiddenSpill {
  const endMs = Date.parse(window[window.length - 1].utcTimestamp);
  const startMs = endMs - (WINDOW_DAYS * 24 - 1) * HOUR_MS;
  const megawattHours = (hours: HydroHour[]): number => hours.reduce((sum, hour) => sum + hour.spillMw, 0);
  let hiddenMwh = 0;
  const names: string[] = [];
  for (const [plant, hours] of plants) {
    const times = hours.map((hour) => Date.parse(hour.utcTimestamp));
    const fromMs = Math.max(startMs, times.reduce((a, b) => Math.min(a, b)));
    const missing = (endMs - fromMs) / HOUR_MS + 1 - times.filter((ms) => ms >= fromMs).length;
    const mwh = missing * (megawattHours(hours) / hours.length);
    if (mwh > 0) {
      hiddenMwh += mwh;
      names.push(plant);
    }
  }
  return { share: hiddenMwh > 0 ? hiddenMwh / (hiddenMwh + megawattHours(window)) : 0, plants: names };
}

const hiddenSpillNote = ({ share, plants }: HiddenSpill): string =>
  `The ONS file has hours missing for ${plants.length > 3 ? `${plants.length} plants` : plants.join(", ")}, ` +
  `which may hide about ${Math.round(share * 100)}% of the spill. They are not filled in.`;

function toRegion(
  regionId: BrazilHydroRegionId,
  hours: HydroHour[],
  hidden: HiddenSpill,
  share: number,
  sourceNote: string,
  now: Date,
): RegionData {
  const series = (mw: (hour: HydroHour) => number): CurtailmentPoint[] =>
    hours.map((hour) => ({ utcTimestamp: hour.utcTimestamp, mw: mw(hour) * share }));
  const spill = series((hour) => hour.spillMw);
  const generation = series((hour) => hour.generationMw);
  const totalTWh = totalTWh30d(spill);
  const newestHour = hours[hours.length - 1].utcTimestamp;
  const onTime = relayFreshness(newestHour, now, PUBLICATION_LAG_DAYS) === "live";
  const complete = hidden.share <= MAX_HIDDEN_SHARE;
  return {
    regionId,
    profile: timeOfDayAverageGW(spill),
    latestProfile: latestCompleteUtcDayProfileGW(spill),
    totalTWh,
    peakGW: peakGW(spill),
    lastUpdated: newestHour,
    // A file that has stopped growing still downloads, so then the age shown is the data's.
    lastSuccessAt: onTime ? now.toISOString() : newestHour,
    sourceNote: complete ? sourceNote : `${sourceNote} ${hiddenSpillNote(hidden)}`,
    sourceStatus: onTime && complete ? "live" : "degraded",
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
  const ageHours = (now.getTime() - Date.parse(record.lastSuccessAt)) / HOUR_MS;
  const recent = record.sourceStatus !== "degraded" && ageHours <= DEFAULT_STALENESS_THRESHOLD_HOURS;
  return { ...record, sourceStatus: recent ? "cached" : "degraded" };
}

/**
 * The trailing 30 days of every region from the parsed files, oldest first.
 *
 * Each region stands alone. One with fewer than MIN_HOURS hours keeps its last
 * good record, and one whose gaps may hide more than MAX_HIDDEN_SHARE of its
 * spill is published as `degraded`, with a note that names the plants.
 *
 * Throws, so that the whole last good snapshot is served, when
 * - a region has no rows at all: ONS has renamed something, and its plants may
 *   now be counted in another region;
 * - every region is short; or
 * - no plant in the country spilled anything. A basin or the Itaipu half can be
 *   at zero for months; the whole country never has been (the lowest month
 *   since 2018 is 0.10 TWh, August 2020), so that is a feed writing zeros.
 */
export function buildBrazilHydroRegions(
  files: Array<Record<Group, HydroGroup>>,
  now = new Date(),
  lastGood: Record<string, RegionData> = {},
): Record<BrazilHydroRegionId, RegionData> {
  const windows = Object.fromEntries(
    GROUPS.map((group) => [group, trailingDays(files.flatMap((file) => file[group].hours), WINDOW_DAYS)]),
  ) as Record<Group, HydroHour[]>;
  const plants = Object.fromEntries(GROUPS.map((group) => [group, mergePlants(files, group)])) as Record<
    Group,
    Map<string, HydroHour[]>
  >;

  const absent = GROUPS.filter((group) => windows[group].length === 0);
  if (absent.length) throw new Error(`ONS hydro: no rows for ${absent.join(", ")}, so ONS may have renamed a basin or plant`);
  if (GROUPS.every((group) => windows[group].length < MIN_HOURS)) {
    throw new Error(`ONS hydro: every region has under ${MIN_HOURS} hours in the last ${WINDOW_DAYS} days`);
  }
  if (GROUPS.every((group) => windows[group].every((hour) => hour.spillMw === 0))) {
    throw new Error(`ONS hydro: no spill at any plant in ${WINDOW_DAYS} days, which has not happened since 2018`);
  }

  const region = (id: BrazilHydroRegionId, group: Group, share: number, note: string): RegionData => {
    const hours = windows[group];
    if (hours.length < MIN_HOURS) {
      return keepLastGood(id, lastGood, `has ${hours.length} hours in ${WINDOW_DAYS} days, needs ${MIN_HOURS}`, now);
    }
    return toRegion(id, hours, hiddenSpill(hours, plants[group]), share, note, now);
  };

  const out = {} as Record<BrazilHydroRegionId, RegionData>;
  for (const id of BASIN_REGION_IDS) {
    const count = plants[id].size;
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

function mergePlants(files: Array<Record<Group, HydroGroup>>, group: Group): Map<string, HydroHour[]> {
  const merged = new Map<string, HydroHour[]>();
  for (const file of files) {
    for (const [plant, hours] of file[group].plants) merged.set(plant, [...(merged.get(plant) ?? []), ...hours]);
  }
  return merged;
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
  const files: Array<Record<Group, HydroGroup>> = [];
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
  return buildBrazilHydroRegions(files, now, readLastGood());
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(CACHE_NAME, run, { regionTier: "live" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("brazil-hydro loader failed", err);
      process.exit(1);
    });
}
