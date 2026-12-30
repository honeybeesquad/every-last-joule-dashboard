import { relayFreshness } from "../lib/freshness.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { fetchOnsMonthlyFiles, ONS_PUBLICATION_LAG_DAYS, ONS_UTC_OFFSET_HOURS } from "../lib/ons-files.js";
import { MIN_WINDOW_HOURS, thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData, CurtailmentPoint } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";
import { pathToFileURL } from "url";

const CACHE_NAME = "brazil-ne";
const WIND_CSV_URL =
  "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_eolica_tm/RESTRICAO_COFF_EOLICA_";
const SOLAR_CSV_URL =
  "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_fotovoltaica_tm/RESTRICAO_COFF_FOTOVOLTAICA_";

type BrazilStateId =
  | "brazil-rn"
  | "brazil-ce"
  | "brazil-bahia"
  | "brazil-piaui"
  | "brazil-pernambuco"
  | "brazil-paraiba"
  | "brazil-maranhao"
  | "brazil-mg"
  | "brazil-sp"
  | "brazil-mt"
  | "brazil-go"
  | "brazil-pr"
  | "brazil-rs"
  | "brazil-other";
type BrazilFuel = "wind" | "solar";
type BrazilRegionId = `${BrazilStateId}-${BrazilFuel}`;

// ONS constrained-off rows carry an explicit `id_estado` two-letter state
// code. Use that field directly rather than deriving state from `id_ons`
// prefixes; ONS documents `id_ons` as a plant/conjunto identifier, not as a
// stable state namespace.
const STATE_TO_REGION: Record<string, BrazilStateId> = {
  RN: "brazil-rn",
  CE: "brazil-ce",
  BA: "brazil-bahia",
  PI: "brazil-piaui",
  PE: "brazil-pernambuco",
  PB: "brazil-paraiba",
  MA: "brazil-maranhao",
  MG: "brazil-mg",
  SP: "brazil-sp",
  MT: "brazil-mt",
  GO: "brazil-go",
  PR: "brazil-pr",
  RS: "brazil-rs",
};

/**
 * ONS publishes the constrained-off feed at a 30-minute cadence (`din_instante`
 * rows at :00 and :30). Each `val_geracao*` figure is an average-MW reading for
 * its half-hour interval, so every emitted point represents 0.5 h of energy.
 * Without this, `totalTWh30d` (which defaults to 1 h/point) double-counts the
 * curtailed energy — the profile/peakGW are unaffected because
 * `timeOfDayAverageGW` averages within each hour bucket.
 */
const ONS_INTERVAL_HOURS = 0.5;

/**
 * Restriction reason codes from the ONS data dictionary (`cod_razaorestricao`):
 * ENE energy/surplus, CNF reliability requirements, REL external (transmission)
 * unavailability, PAR restriction stated in the access opinion.
 */
export type OnsReason = "ENE" | "CNF" | "REL" | "PAR";
const ONS_REASONS: readonly OnsReason[] = ["ENE", "CNF", "REL", "PAR"];

export interface OnsReasonPoint {
  utcTimestamp: string;
  /** Curtailed MW in this half-hour, split by ONS reason code. */
  mwByReason: Record<OnsReason, number>;
}

export interface OnsParsed {
  /** Every half hour the file has a row for, oldest first. */
  halfHours: Array<{ utcTimestamp: string; intervalHours: number }>;
  /**
   * The cut in each state, for every half hour in which the file lists a plant
   * there: zero where ONS set no limit.
   */
  points: Record<BrazilStateId, CurtailmentPoint[]>;
  /** The part of that cut for which the file has no final figure, so that ONS's first estimate stands in. */
  firstEstimates: Record<BrazilStateId, CurtailmentPoint[]>;
  /** What the same plants generated in the same half hours. NaN where the file leaves a plant's output blank. */
  generation: Record<BrazilStateId, CurtailmentPoint[]>;
  reasons: Record<BrazilStateId, OnsReasonPoint[]>;
}

function parseOnsNumber(raw: string | undefined): number | null {
  const s = raw?.trim() ?? "";
  if (s === "") return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** "2026-12-22 14:30:00" in Brasília to an ISO UTC time; null when it is not a timestamp. */
function utcTime(local: string): string | null {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - ONS_UTC_OFFSET_HOURS, minute, second)).toISOString();
}

/**
 * Pure parser: CSV text → timestamped points grouped by state cluster, plus the
 * same energy split by restriction reason. Exported for tests.
 *
 * The file has a row for every plant in every half hour, limited or not. A row
 * without a limit counts as a cut of zero. Leaving it out, as this loader did
 * until 2026-12, made each hour's average an average over the limited half
 * hours alone, 1.4 times too high for the country.
 *
 * Curtailed MW is ONS's final figure for the output that a limit cost
 * (`val_geracaonaorealizadaapuradafinal`, GNRaf in the dictionary published with
 * the dataset), on intervals where ONS set a limit (`val_geracaolimitada`
 * non-null; null means no limit). ONS works it out as
 * `max(0, val_geracaoreferenciafinal − val_geracao)`. The final reference is its
 * estimate of what the plant could have made, at most what the plant declared
 * available, and with a tolerance for a plant that ran below its limit. Until
 * December 2026 ONS filled it in for REL intervals only. Now it comes with every
 * limit, in the same file and on the same day as the rest.
 *
 * Where the final figure is blank or missing, ONS's first estimate stands in:
 * `val_geracaonaorealizadaapurada` (GNRa), or the same by its definition,
 * `max(0, val_geracaoreferencia − val_geracao)`. It is higher, by 13% for the
 * country in December 2026, and this loader used it until 2026-12-30. So the
 * region's note says how much of a figure rests on it.
 *
 * `val_geracaolimitada` is the cap ONS imposed, not lost energy.
 */
export function parseOnsCurtailmentCsvDetailed(csv: string): OnsParsed {
  const normalized = csv.replace(/^﻿/, "").trim();
  const points = makeEmptyBuckets();
  const firstEstimates = makeEmptyBuckets();
  const generation = makeEmptyBuckets();
  const reasons = makeEmptyReasonBuckets();
  const out: OnsParsed = { halfHours: [], points, firstEstimates, generation, reasons };
  if (!normalized) return out;

  const lines = normalized.split(/\r?\n/);
  if (lines.length < 2) return out;

  const headers = lines[0].split(";");
  const timestampIndex = headers.indexOf("din_instante");
  const generationIndex = headers.indexOf("val_geracao");
  const limitedIndex = headers.indexOf("val_geracaolimitada");
  const referenceIndex = headers.indexOf("val_geracaoreferencia");
  // ONS's own figures for the loss. Files from before 2026 have neither.
  const finalIndex = headers.indexOf("val_geracaonaorealizadaapuradafinal");
  const firstIndex = headers.indexOf("val_geracaonaorealizadaapurada");
  const reasonIndex = headers.indexOf("cod_razaorestricao");
  const stateIndex = headers.indexOf("id_estado");

  if (
    timestampIndex === -1 || generationIndex === -1 || limitedIndex === -1 ||
    referenceIndex === -1 || stateIndex === -1
  ) {
    throw new Error("ONS CSV missing required columns");
  }

  const times = new Map<string, string | null>();
  const timeOf = (cells: string[]): string | null => {
    const localTimestamp = cells[timestampIndex]?.trim() ?? "";
    let utcTimestamp = times.get(localTimestamp);
    if (utcTimestamp === undefined) times.set(localTimestamp, (utcTimestamp = utcTime(localTimestamp)));
    return utcTimestamp;
  };
  const totals = new Map<string, Map<string, { curtailedMw: number; firstEstimateMw: number; generationMw: number }>>();
  const reasonTotals = new Map<string, Map<string, Record<OnsReason, number>>>();

  for (let i = 1; i < lines.length; i++) {
    let line = lines[i];
    if (!line) continue;

    // The reason for a limit can hold line breaks and semicolons, inside quotes, and ONS's figures come after it. So a row
    // with an odd number of quotes goes on in the next line, unless that line has a half hour of its own: then it is a row.
    while (line.split('"').length % 2 === 0 && i + 1 < lines.length && timeOf(lines[i + 1].split(";")) === null) {
      line += ` ${lines[++i]}`;
    }
    let cells = line.split(";");
    if (cells.length > headers.length) {
      cells = line.replace(/(?<=;)"(?:[^"]|"")*"(?=;|$)/g, (reason) => reason.replaceAll(";", " ")).split(";");
    }
    const utcTimestamp = timeOf(cells);
    if (utcTimestamp === null) continue;
    const state = cells[stateIndex]?.trim().toUpperCase();
    const regionId = STATE_TO_REGION[state] ?? "brazil-other";

    const limitedMw = parseOnsNumber(cells[limitedIndex]);
    const generationMw = parseOnsNumber(cells[generationIndex]);
    const referenceMw = parseOnsNumber(cells[referenceIndex]);
    // In a row with a field too many or too few, these two are not where the header says.
    const whole = cells.length === headers.length;
    const finalMw = whole && finalIndex !== -1 ? parseOnsNumber(cells[finalIndex]) : null;
    const firstMw = whole && firstIndex !== -1 ? parseOnsNumber(cells[firstIndex]) : null;
    let curtailedMw: number;
    if (limitedMw === null) {
      // Null cap = ONS set no limit in this interval (per the dictionary) — nothing curtailed.
      curtailedMw = 0;
    } else if (finalMw !== null) {
      curtailedMw = Math.max(0, finalMw);
    } else if (firstMw !== null) {
      curtailedMw = Math.max(0, firstMw);
    } else if (generationMw !== null && referenceMw !== null) {
      curtailedMw = Math.max(0, referenceMw - generationMw);
    } else {
      // Verified generation or reference missing on a constrained row: fall back to reference − cap.
      curtailedMw = Math.max(0, (referenceMw ?? 0) - limitedMw);
    }

    let bucket = totals.get(regionId);
    if (!bucket) totals.set(regionId, (bucket = new Map()));
    let halfHour = bucket.get(utcTimestamp);
    if (!halfHour) bucket.set(utcTimestamp, (halfHour = { curtailedMw: 0, firstEstimateMw: 0, generationMw: 0 }));
    halfHour.curtailedMw += curtailedMw;
    if (finalMw === null) halfHour.firstEstimateMw += curtailedMw;
    halfHour.generationMw += generationMw === null ? NaN : Math.max(0, generationMw);

    const reason = (reasonIndex === -1 ? "" : cells[reasonIndex]?.trim().toUpperCase() ?? "") as OnsReason;
    if (curtailedMw > 0 && ONS_REASONS.includes(reason)) {
      let reasonBucket = reasonTotals.get(regionId);
      if (!reasonBucket) reasonTotals.set(regionId, (reasonBucket = new Map()));
      let entry = reasonBucket.get(utcTimestamp);
      if (!entry) reasonBucket.set(utcTimestamp, (entry = { ENE: 0, CNF: 0, REL: 0, PAR: 0 }));
      entry[reason] += curtailedMw;
    }
  }

  const intervalHours = ONS_INTERVAL_HOURS;
  out.halfHours = Array.from(times.values())
    .filter((utcTimestamp): utcTimestamp is string => utcTimestamp !== null)
    .sort()
    .map((utcTimestamp) => ({ utcTimestamp, intervalHours }));
  for (const regionId of Object.keys(points) as BrazilStateId[]) {
    const rows = Array.from(totals.get(regionId)?.entries() ?? []).sort(([a], [b]) => a.localeCompare(b));
    points[regionId] = rows.map(([utcTimestamp, { curtailedMw }]) => ({ utcTimestamp, mw: curtailedMw, intervalHours }));
    firstEstimates[regionId] = rows.map(([utcTimestamp, { firstEstimateMw }]) => ({ utcTimestamp, mw: firstEstimateMw, intervalHours }));
    generation[regionId] = rows.map(([utcTimestamp, { generationMw }]) => ({ utcTimestamp, mw: generationMw, intervalHours }));
    reasons[regionId] = Array.from(reasonTotals.get(regionId)?.entries() ?? [])
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([utcTimestamp, mwByReason]) => ({ utcTimestamp, mwByReason }));
  }

  return out;
}

/** Pure parser: CSV text → timestamped points grouped by state cluster. Exported for tests. */
export function parseOnsCurtailmentCsv(csv: string): Record<BrazilStateId, CurtailmentPoint[]> {
  return parseOnsCurtailmentCsvDetailed(csv).points;
}

/**
 * Share of curtailed energy by ONS reason code over a set of reason points,
 * e.g. `{ ENE: 0.61, CNF: 0.26, REL: 0.13 }`. Reasons with zero energy are
 * omitted; returns `{}` when nothing was curtailed.
 */
export function reasonShares(reasonPoints: OnsReasonPoint[]): Partial<Record<OnsReason, number>> {
  const sums: Record<OnsReason, number> = { ENE: 0, CNF: 0, REL: 0, PAR: 0 };
  for (const point of reasonPoints) {
    for (const reason of ONS_REASONS) sums[reason] += point.mwByReason[reason] ?? 0;
  }
  const total = ONS_REASONS.reduce((acc, reason) => acc + sums[reason], 0);
  if (total <= 0) return {};
  const shares: Partial<Record<OnsReason, number>> = {};
  for (const reason of ONS_REASONS) if (sums[reason] > 0) shares[reason] = sums[reason] / total;
  return shares;
}

/** "ENE 61% / CNF 26% / REL 13%" for the sourceNote; empty string when no split is available. */
function describeReasonShares(shares: Partial<Record<OnsReason, number>>): string {
  const parts = ONS_REASONS
    .filter((reason) => (shares[reason] ?? 0) > 0)
    .map((reason) => `${reason} ${Math.round((shares[reason] ?? 0) * 100)}%`);
  return parts.length ? `; reasons ${parts.join(" / ")}` : "";
}

/** "; 12% of it by ONS's first estimate, …" for the sourceNote; empty string when that share rounds to zero. */
function describeFirstEstimates(cut: CurtailmentPoint[], firstEstimates: CurtailmentPoint[]): string {
  const sum = (points: CurtailmentPoint[]) => points.reduce((total, { mw }) => total + mw, 0);
  const percent = Math.round((sum(firstEstimates) / sum(cut)) * 100);
  return percent > 0 ? `; ${percent}% of it by ONS's first estimate, because the file has no final figure for it` : "";
}

function makeEmptyBuckets(): Record<BrazilStateId, CurtailmentPoint[]> {
  return {
    "brazil-rn": [],
    "brazil-ce": [],
    "brazil-bahia": [],
    "brazil-piaui": [],
    "brazil-pernambuco": [],
    "brazil-paraiba": [],
    "brazil-maranhao": [],
    "brazil-mg": [],
    "brazil-sp": [],
    "brazil-mt": [],
    "brazil-go": [],
    "brazil-pr": [],
    "brazil-rs": [],
    "brazil-other": [],
  };
}

function makeEmptyReasonBuckets(): Record<BrazilStateId, OnsReasonPoint[]> {
  return {
    "brazil-rn": [],
    "brazil-ce": [],
    "brazil-bahia": [],
    "brazil-piaui": [],
    "brazil-pernambuco": [],
    "brazil-paraiba": [],
    "brazil-maranhao": [],
    "brazil-mg": [],
    "brazil-sp": [],
    "brazil-mt": [],
    "brazil-go": [],
    "brazil-pr": [],
    "brazil-rs": [],
    "brazil-other": [],
  };
}

/**
 * The 30 days up to the newest half hour in `files`, state by state.
 *
 * ONS lists every plant in every half hour. So where a state has no row, either
 * its first plant had yet to join the file, which counts as zero, or the file has
 * a gap, which is left out. A state with under MIN_WINDOW_HOURS hours left keeps
 * its last good record, and so does one without any row that had plants before.
 */
export function buildBrazilRegions(
  fuel: BrazilFuel,
  files: OnsParsed[],
  now: Date,
  lastGood: Readonly<Record<string, RegionData>> = {},
): Partial<Record<BrazilRegionId, RegionData>> {
  const window = thirtyDayWindow(files.flatMap((file) => file.halfHours), `ONS ${fuel} cuts`);
  const newest = window.at(-1)!.utcTimestamp;
  const inWindow = new Set(window.map((halfHour) => halfHour.utcTimestamp));
  const out: Partial<Record<BrazilRegionId, RegionData>> = {};

  for (const stateId of Object.keys(makeEmptyBuckets()) as BrazilStateId[]) {
    const regionId: BrazilRegionId = `${stateId}-${fuel}`;
    const state = stateId.replace("brazil-", "").toUpperCase();
    const listed = new Set(files.flatMap((file) => file.points[stateId]).map((p) => p.utcTimestamp));

    if (listed.size === 0) {
      const before = lastGood[regionId];
      if ((before?.totalTWh ?? 0) > 0 || (before?.generationTotalTWh ?? 0) > 0) {
        out[regionId] = keepLastGood(CACHE_NAME, regionId, lastGood, "had plants before and has no row in ONS's files", now);
        continue;
      }
      out[regionId] = {
        regionId,
        profile: new Array(24).fill(0),
        latestProfile: null,
        totalTWh: 0,
        peakGW: 0,
        lastUpdated: newest,
        lastSuccessAt: newest,
        sourceNote: `ONS's constrained-off file lists no ${fuel} plant here (${state}), so there is nothing to cut.`,
        sourceStatus: relayFreshness(newest, now, ONS_PUBLICATION_LAG_DAYS),
      };
      continue;
    }

    const first = [...listed].reduce((a, b) => (a < b ? a : b));
    const covered = window.filter(({ utcTimestamp }) => utcTimestamp < first || listed.has(utcTimestamp));
    const hours = covered.length * ONS_INTERVAL_HOURS;
    if (hours < MIN_WINDOW_HOURS) {
      const reason = `has ${hours} hours in 30 days, needs ${MIN_WINDOW_HOURS}`;
      out[regionId] = keepLastGood(CACHE_NAME, regionId, lastGood, reason, now);
      continue;
    }

    const series = (kind: "points" | "firstEstimates" | "generation"): CurtailmentPoint[] => {
      const mw = new Map(files.flatMap((file) => file[kind][stateId]).map((p) => [p.utcTimestamp, p.mw]));
      return covered.map((halfHour) => ({ ...halfHour, mw: mw.get(halfHour.utcTimestamp) ?? 0 }));
    };
    const reasons = files.flatMap((file) => file.reasons[stateId]).filter((p) => inWindow.has(p.utcTimestamp));
    const cut = series("points");
    const generation = series("generation");
    out[regionId] = measuredWasteRegion(
      regionId,
      cut,
      `ONS Brazil direct constrained-off ${fuel} curtailment (${state}; ONS's final figure for the output lost in ` +
        `half-hours with a limit${describeFirstEstimates(cut, series("firstEstimates"))}${describeReasonShares(reasonShares(reasons))})`,
      {
        now,
        staleAfterDays: ONS_PUBLICATION_LAG_DAYS,
        ...(generation.every((p) => Number.isFinite(p.mw)) && { generation }),
      },
    );
  }
  return out;
}

const run = async (): Promise<Record<BrazilRegionId, RegionData>> => {
  const now = new Date();
  const lastGood = readLastGood(CACHE_NAME);
  const regions = async (fuel: BrazilFuel, baseUrl: string) => {
    const files: OnsParsed[] = [];
    for await (const csv of fetchOnsMonthlyFiles(baseUrl, now)) files.push(parseOnsCurtailmentCsvDetailed(csv));
    return buildBrazilRegions(fuel, files, now, lastGood);
  };
  return {
    ...(await regions("wind", WIND_CSV_URL)),
    ...(await regions("solar", SOLAR_CSV_URL)),
  } as Record<BrazilRegionId, RegionData>;
};

function splitLegacyBrazilCache(
  cached: Record<BrazilStateId, RegionData> | Record<BrazilRegionId, RegionData>,
): Record<BrazilRegionId, RegionData> {
  if ("brazil-rn-wind" in cached && "brazil-rn-solar" in cached) {
    return cached as Record<BrazilRegionId, RegionData>;
  }

  const out = {} as Record<BrazilRegionId, RegionData>;
  for (const stateId of Object.keys(makeEmptyBuckets()) as BrazilStateId[]) {
    const parent = (cached as Record<BrazilStateId, RegionData>)[stateId];
    if (!parent) continue;
    const scale = (fuel: BrazilFuel, share: number): RegionData => ({
      ...parent,
      regionId: `${stateId}-${fuel}` as BrazilRegionId,
      profile: parent.profile.map((value) => value * share),
      latestProfile: parent.latestProfile ? parent.latestProfile.map((value) => value * share) : null,
      totalTWh: parent.totalTWh * share,
      peakGW: parent.peakGW * share,
      sourceNote: `ONS Brazil direct constrained-off ${fuel} curtailment (${stateId.replace("brazil-", "").toUpperCase()}; split from legacy state wind+solar cache)`,
      fuelShare: undefined,
      confidenceTier: undefined,
      uncertaintyLowGW: undefined,
      uncertaintyHighGW: undefined,
    });
    out[`${stateId}-wind` as BrazilRegionId] = scale("wind", parent.fuelShare?.wind ?? 0);
    out[`${stateId}-solar` as BrazilRegionId] = scale("solar", parent.fuelShare?.solar ?? 0);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<BrazilRegionId, RegionData> | Record<BrazilStateId, RegionData>>(CACHE_NAME, run, {
    regionTier: "live" as const,
    tagCached: (c) => splitLegacyBrazilCache(
      Object.fromEntries(
        Object.entries(c).map(([k, v]) => [k, { ...v, sourceStatus: "cached" as const }]),
      ) as Record<BrazilStateId, RegionData> | Record<BrazilRegionId, RegionData>,
    ),
  })
    .then((d) => process.stdout.write(JSON.stringify(splitLegacyBrazilCache(d))))
    .catch((err) => {
      console.error("brazil-ne loader failed", err);
      process.exit(1);
    });
}
