// chinaParse.ts — parse Ember's China subnational generation monthly CSV into
// per-province / per-fuel annual-generation anchors for the dashboard's China
// regions.
//
// Source: https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_chn_subnational_generation_monthly.csv
// (Ember "China Electricity Data", English, structured, machine-readable.)
//
// HONESTY NOTE: this CSV carries *generation*, not *curtailment*. It lets us
// refresh the China regions' annual energy anchor from a live-monthly source
// (replacing the hardcoded annual NEA anchor). The curtailment RATE
// (弃风率/弃光率) comes from published utilisation: the monitoring centre's provincial
// tables, then the NEA's national figures (data/china-curtailment-bulletins.csv and
// data/china-national-utilisation.csv, via scripts/refresh-china.ts) — it is NOT in
// this file. CRITICAL: refreshing the anchor does NOT promote the region. The
// region stays T3-modelled (typical shape scaled to a published anchor) with
// sourceProvenance "modelled-fallback" and sourceStatus "cached" — it is NOT
// "live" or "live-domestic-anchored", because no public live hourly Chinese
// curtailment feed exists (see docs/methodology/tier-classification-guide.md §5
// and PR #812's honesty contract). We do NOT claim live (T1a/T1b) curtailment.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { RegionData } from "./types.js";
import {
  buildTypicalWindRegion,
  buildTypicalSolarRegion,
  buildTypicalHydroRegion,
  buildTypicalMixedRegion,
  seasonalScaleFactor,
  solarProfile,
  windProfile,
} from "./typical-profiles.js";
import { applyUncertainty } from "./uncertainty.js";

export type Fuel = "wind" | "solar" | "hydro";

/** Ember's monthly generation in China by province and source. No key needed. */
export const EMBER_CHINA_CSV_URL =
  "https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_chn_subnational_generation_monthly.csv";

/**
 * Placeholder curtailment rate where published utilisation is 100.0%, for the
 * year or for single months. The tables round to 0.1 of a point, so 100.0% can
 * hide this much. Kept from the 2024 method so the typical-shape profile is not
 * zero-area; applied only when the computed rate is below it, and every label
 * built from it says it is a placeholder, not a published rate.
 */
export const RATE_FLOOR = 0.0005;
export const FLOOR_PCT = `${(RATE_FLOOR * 100).toFixed(2)}%`;

/**
 * Whether a store row's rate is the placeholder floor. Uses the row's
 * rateFloored flag; rows written before the flag existed (2026-11-19) fall back
 * to comparing the rate against the floor.
 */
export function isAnchorFloored(row: { rateFloored?: boolean; curtailmentRate?: number }): boolean {
  if (typeof row.rateFloored === "boolean") return row.rateFloored;
  return typeof row.curtailmentRate === "number" && row.curtailmentRate <= RATE_FLOOR;
}

/** The hour at which the wind blows most, in the typical day used here: 23:00 in Beijing. */
const WIND_PEAK_UTC = 15;

/**
 * Share of China's lost wind that is lost around solar noon. The rest is lost when the wind blows.
 *
 * No hourly count is published, but the State Grid Energy Research Institute says that more than
 * 70% of the wind and solar power that China loses in a year is lost between 10:00 and 17:00
 * (https://www.yicai.com/news/103043431.html, 6 February 2026). In these hours the rows have 85%
 * of their lost solar power, and a wind that is lost only when it blows would have 25%, which
 * makes 54% together. 0.55 is the smallest share, in steps of 0.05, that brings all rows together
 * above 70%. It puts 57% of the lost wind there. The checks are in
 * docs/methodology/china-provinces.md, "The hours of the day".
 */
export const NOON_SHARE_OF_LOST_WIND = 0.55;

const LOST_WIND_HOURS_NOTE =
  `; no hourly count is public, so the hours are modelled: ${(NOON_SHARE_OF_LOST_WIND * 100).toFixed(0)}% of the lost wind around ` +
  "solar noon and the rest when the wind blows, because more than 70% of China's lost wind and solar falls between " +
  "10:00 and 17:00 (State Grid Energy Research Institute, February 2026)";

export interface ProvinceFuelAnnual {
  province: string;
  fuel: Fuel;
  /** Sum of the last `months` months of Generation (TWh), annualised. */
  annualTWh: number;
  /** The most recent month present in the data (YYYY-MM). */
  latestMonth: string;
  /** Number of monthly rows summed. */
  monthsCovered: number;
}

// Ember province name -> dashboard region id (the per-fuel suffix is appended).
// Mirrors the ids in src/lib/regions.ts (china-<province>-<fuel>).
export const PROVINCE_TO_REGION: Record<string, string> = {
  Anhui: "china-anhui",
  Beijing: "china-beijing",
  Chongqing: "china-chongqing",
  Fujian: "china-fujian",
  Gansu: "gansu",
  Guangdong: "china-guangdong",
  Guizhou: "china-guizhou",
  Hainan: "china-hainan",
  Hebei: "china-hebei",
  Heilongjiang: "china-heilongjiang",
  Henan: "china-henan",
  Hubei: "china-hubei",
  Hunan: "china-hunan",
  Jiangsu: "china-jiangsu",
  Jiangxi: "china-jiangxi",
  Jilin: "china-jilin",
  Liaoning: "china-liaoning",
  Shaanxi: "china-shaanxi",
  Shandong: "china-shandong",
  Shanghai: "china-shanghai",
  Shanxi: "china-shanxi",
  Tianjin: "china-tianjin",
  Zhejiang: "china-zhejiang",
  // Separate loader files (not china-<x>) — mapped so refresh can find them:
  Qinghai: "qinghai",
  Xinjiang: "xinjiang",
  "Inner Mongolia": "inner-mongolia",
  Ningxia: "ningxia",
  Sichuan: "sichuan",
  Yunnan: "yunnan",
  Guangxi: "guangxi",
  "Tibet (Xizang)": "tibet",
};

const FUEL_MAP: Record<string, Fuel> = {
  Wind: "wind",
  Solar: "solar",
  Hydro: "hydro",
};

export function regionIdFor(province: string, fuel: Fuel): string {
  const base = PROVINCE_TO_REGION[province];
  if (!base) throw new Error(`Unknown Ember province: ${province}`);
  return `${base}-${fuel}`;
}

/** Parse the Ember monthly CSV text into rows (cheap, no external deps). */
export function parseEmberMonthlyCsv(text: string): Array<{
  province: string;
  fuel: Fuel;
  date: string; // YYYY-MM-01
  generationTWh: number;
}> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = lines[0].split(",");
  const idx = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Ember CSV missing column: ${name}`);
    return i;
  };
  const pI = idx("Province");
  const fI = idx("Electricity source");
  const dI = idx("Date");
  const gI = idx("Generation (TWh)");
  const out: Array<{ province: string; fuel: Fuel; date: string; generationTWh: number }> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    const fuel = FUEL_MAP[cols[fI]];
    if (!fuel) continue; // skip aggregated/other sources
    const gen = Number(cols[gI]);
    if (!Number.isFinite(gen)) continue;
    out.push({ province: cols[pI], fuel, date: cols[dI].slice(0, 7), generationTWh: gen });
  }
  return out;
}

/**
 * Sum the most recent `months` of generation for a province+fuel and annualise
 * to a trailing-12-month total. Returns null if no rows match.
 */
export function latestAnnualGeneration(
  text: string,
  province: string,
  fuel: Fuel,
  months = 12,
): ProvinceFuelAnnual | null {
  const rows = parseEmberMonthlyCsv(text).filter(
    (r) => r.province === province && r.fuel === fuel,
  );
  if (rows.length === 0) return null;
  // Sort descending by date, take the most recent `months`.
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const window = rows.slice(0, months);
  const annualTWh = window.reduce((s, r) => s + r.generationTWh, 0);
  return {
    province,
    fuel,
    annualTWh: Math.round(annualTWh * 1000) / 1000,
    latestMonth: window[0].date,
    monthsCovered: window.length,
  };
}

/** Convenience: read + parse from a file path (used by the refresh script). */
export function latestAnnualGenerationFromFile(
  path: string,
  province: string,
  fuel: Fuel,
  months = 12,
): ProvinceFuelAnnual | null {
  return latestAnnualGeneration(readFileSync(path, "utf-8"), province, fuel, months);
}

/** A region's row of the refreshed store, as the loaders use it. */
export interface ChinaAnchor {
  /** Curtailed energy of the newest twelve months. */
  annualTWh: number;
  /** The same by calendar month, January first. */
  monthlyTWh: number[];
  /** The generation it was worked out from, by calendar month. */
  monthlyGenerationTWh?: number[];
  floorMonths: number[];
  latestMonth: string;
  source: string;
  rateFloored: boolean;
}

/**
 * Read a curtailment anchor for a region id from the refreshed store
 * (data/china-anchors.json). Returns null if the store is absent or the region
 * is not present — callers should fall back to their hardcoded anchor so loader
 * behavior is unchanged when the store hasn't been generated yet.
 */
export function chinaAnchor(
  regionId: string,
  storePath = join(process.cwd(), "data", "china-anchors.json"),
): ChinaAnchor | null {
  if (!existsSync(storePath)) return null;
  try {
    const store = JSON.parse(readFileSync(storePath, "utf-8")) as {
      anchors: Array<Omit<ChinaAnchor, "floorMonths" | "rateFloored"> & { regionId: string; floorMonths?: number[]; rateFloored?: boolean; curtailmentRate?: number }>;
    };
    const row = store.anchors.find((a) => a.regionId === regionId);
    return row
      ? {
          annualTWh: row.annualTWh,
          monthlyTWh: row.monthlyTWh,
          monthlyGenerationTWh: row.monthlyGenerationTWh,
          floorMonths: row.floorMonths ?? [],
          latestMonth: row.latestMonth,
          source: row.source,
          rateFloored: isAnchorFloored(row),
        }
      : null;
  } catch {
    return null;
  }
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** The energy of the 30 days to `now`, in TWh a day times 365, from the energy of twelve calendar months. */
function yearlyPace(monthlyTWh: readonly number[], now: Date): number {
  // Per day, not per month: February's energy falls in 28 days.
  return seasonalScaleFactor(monthlyTWh.map((v, m) => ((v / DAYS_IN_MONTH[m]) * 365) / 12), now);
}

/**
 * The output fields of a wind or solar row: the generation that its loss was worked
 * out from, for the same 30 days. No province publishes hours, so the day is the
 * typical one. Nothing for a store without generation by month.
 */
function chinaOutput(
  anchor: ChinaAnchor,
  fuel: "wind" | "solar" | "hydro",
  solarNoonUtc: number,
  now: Date,
): Pick<RegionData, "generationProfile" | "generationTotalTWh" | "generationBasis"> {
  if (!anchor.monthlyGenerationTWh || fuel === "hydro") return {};
  const pace = yearlyPace(anchor.monthlyGenerationTWh, now);
  return {
    generationProfile: fuel === "wind" ? windProfile(WIND_PEAK_UTC, pace) : solarProfile(solarNoonUtc, pace),
    generationTotalTWh: (pace * 30) / 365,
    generationBasis: "derived-from-generation",
  };
}

const OUTPUT_NOTE = "; output from the same months of Ember's file, over a typical day";

/**
 * Build a China RegionData that consumes the refreshed anchor store when
 * present, otherwise falls back to the loader's hardcoded (estimated) anchor.
 *
 * IMPORTANT — honesty contract (see docs/methodology/tier-classification-guide.md §5):
 * the anchor (data/china-anchors.json, produced by scripts/refresh-china.ts from
 * Ember's monthly generation and published utilisation, curtailed = generation ×
 * rate / (1 − rate)) is an annual figure with its twelve calendar months. The 30
 * days to `now` get their own months' energy, not a twelfth of the year's: China
 * curtails nearly three times as much in February as in July.
 * The region still emits a modelled typical-shape profile, so it
 * stays T3-modelled with sourceProvenance "modelled-fallback" — it is NOT
 * promoted to live-domestic-anchored, and sourceStatus is "cached" (the anchor
 * is a committed, periodically-refreshed file, not a live fetch this build).
 * lastSuccessAt is derived from the anchor's latestMonth, never Date.now().
 * When the store is absent the loader's own hardcoded (estimated) anchor is used
 * unchanged.
 *
 * The only things the store improves are the freshness of the annual anchor
 * (2026 trailing-12mo generation instead of the 2024 NEA press release) and its
 * season — a genuine data-quality gain, but not a tier promotion.
 *
 * `solarNoonUtc` is the middle of the lost solar power, and of the part of the lost
 * wind that falls around noon (NOON_SHARE_OF_LOST_WIND).
 */
export function buildChinaRegionFromAnchor(
  regionId: string,
  fuel: "wind" | "solar" | "hydro",
  solarNoonUtc: number,
  fallbackAnnualTWh: number,
  fallbackNote: string,
  storePath?: string,
  now: Date = new Date(),
): RegionData {
  const fallback = buildTypicalRegionByFuel(regionId, fuel, solarNoonUtc, fallbackAnnualTWh, fallbackNote);
  const anchor = chinaAnchor(regionId, storePath);
  if (!anchor) return fallback;
  // Fresher anchor present -> rebuild with the refreshed annualTWh, but keep the
  // region honestly T3-modelled (typical shape, published anchor). The envelope is
  // recomputed by applyUncertainty so peakGW stays within [low, high].
  const annualTWh = yearlyPace(anchor.monthlyTWh, now);
  const season = annualTWh / anchor.annualTWh;
  const output = chinaOutput(anchor, fuel, solarNoonUtc, now);
  const refreshed = buildTypicalRegionByFuel(regionId, fuel, solarNoonUtc, annualTWh, anchor.source);
  const enriched: RegionData = {
    ...refreshed,
    regionId,
    latestProfile: null,
    totalTWh: (annualTWh * 30) / 365,
    peakGW: Math.max(...refreshed.profile),
    ...output,
    lastUpdated: anchor.latestMonth,
    lastSuccessAt: new Date(`${anchor.latestMonth}-01T00:00:00.000Z`).toISOString(),
    sourceProvenance: "modelled-fallback",
    sourceStatus: "cached",
    sourceNote:
      `${anchor.source} — current 30-day seasonal factor ${season.toFixed(2)}×` +
      (fuel === "wind" ? LOST_WIND_HOURS_NOTE : "") +
      (output.generationTotalTWh ? OUTPUT_NOTE : ""),
  };
  return applyUncertainty(enriched, { regionTier: "estimated", profileKind: fuel === "hydro" ? "hydro-seasonal" : fuel });
}

function buildTypicalRegionByFuel(
  regionId: string,
  fuel: "wind" | "solar" | "hydro",
  solarNoonUtc: number,
  annualTWh: number,
  note: string,
): RegionData {
  if (fuel === "wind") {
    const noon = { hourUtc: solarNoonUtc, share: NOON_SHARE_OF_LOST_WIND };
    return buildTypicalWindRegion(regionId, WIND_PEAK_UTC, annualTWh, note, "2024", noon);
  }
  if (fuel === "solar") return buildTypicalSolarRegion(regionId, solarNoonUtc, annualTWh, note);
  return buildTypicalHydroRegion(regionId, annualTWh, note);
}

/**
 * Wind/solar shares of an anchored mixed region, from its anchors; the loader's
 * fixed share only when both anchors are zero. When both rates are the
 * placeholder floor they are equal and cancel, so the ratio is Ember's
 * generation ratio (floorCaveat says the rates are placeholders).
 */
export function anchoredFuelShare(
  windTWh: number,
  solarTWh: number,
  fallback: { wind: number; solar: number },
): { wind: number; solar: number } {
  const total = windTWh + solarTWh;
  return total > 0 ? { wind: windTWh / total, solar: solarTWh / total } : fallback;
}

/** Caveat for a mixed region whose wind and/or solar rate is the placeholder floor. */
export function floorCaveat(windFloored: boolean, solarFloored: boolean): string {
  if (windFloored && solarFloored) return `; both rates are a ${FLOOR_PCT} placeholder floor (published utilisation ~100%), not published rates`;
  if (windFloored) return `; the wind rate is a ${FLOOR_PCT} placeholder floor (published utilisation ~100%), not a published rate`;
  if (solarFloored) return `; the solar rate is a ${FLOOR_PCT} placeholder floor (published utilisation ~100%), not a published rate`;
  return "";
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Caveat for an anchor with only some calendar months (1 to 12) at the placeholder floor. */
export function floorMonthsCaveat(months: readonly number[], fuel?: "wind" | "solar"): string {
  if (months.length === 0) return "";
  const names = months.map((m) => MONTH_NAMES[m - 1]);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `; ${fuel ? `${fuel} in ` : ""}${list} at a ${FLOOR_PCT} placeholder floor (published utilisation ~100%), not a published rate`;
}

/**
 * Build a China *mixed* (wind+solar combined) RegionData that consumes the
 * refreshed anchor store when present, otherwise falls back to the loader's
 * hardcoded typical-shape mixed anchor. Mirrors buildChinaRegionFromAnchor but
 * combines the per-fuel wind + solar anchors into a single profile so it can
 * back a `kind: "mixed"` region.
 *
 * Honesty contract: identical to buildChinaRegionFromAnchor — T3-modelled,
 * sourceStatus "cached", sourceProvenance "modelled-fallback". No live
 * promotion. When either per-fuel anchor is missing, the loader's hardcoded
 * (estimated) mixed anchor is used unchanged.
 */
export function buildChinaMixedRegionFromAnchors(
  regionId: string,
  fuelShare: { wind: number; solar: number },
  fallbackAnnualTWh: number,
  fallbackNote: string,
  solarNoonUtc: number,
  storePath?: string,
  now: Date = new Date(),
): RegionData {
  const fallback = buildTypicalMixedRegion(
    regionId, fallbackAnnualTWh, fuelShare, fallbackNote, "2024", solarNoonUtc, WIND_PEAK_UTC, NOON_SHARE_OF_LOST_WIND,
  );
  const windAnchor = chinaAnchor(`${regionId}-wind`, storePath);
  const solarAnchor = chinaAnchor(`${regionId}-solar`, storePath);
  if (!windAnchor || !solarAnchor) return fallback;

  const wind = buildChinaRegionFromAnchor(`${regionId}-wind`, "wind", solarNoonUtc, fallbackAnnualTWh * (fuelShare.wind ?? 0), fallbackNote, storePath, now);
  const solar = buildChinaRegionFromAnchor(`${regionId}-solar`, "solar", solarNoonUtc, fallbackAnnualTWh * (fuelShare.solar ?? 0), fallbackNote, storePath, now);
  const profile = wind.profile.map((v, h) => v + solar.profile[h]);
  const output = wind.generationProfile && solar.generationProfile
    ? {
        generationProfile: wind.generationProfile.map((v, h) => v + solar.generationProfile![h]),
        generationTotalTWh: wind.generationTotalTWh! + solar.generationTotalTWh!,
        generationBasis: wind.generationBasis,
      }
    : {};
  const latestMonth = windAnchor.latestMonth >= solarAnchor.latestMonth ? windAnchor.latestMonth : solarAnchor.latestMonth;
  const source = `Ember China subnational generation (trailing 12mo) at monitoring-centre and NEA curtailment rates, month by month, curtailed = generation × rate / (1 − rate) — combined wind+solar anchor`;
  const base: RegionData = {
    regionId,
    profile,
    latestProfile: null,
    totalTWh: wind.totalTWh + solar.totalTWh,
    peakGW: Math.max(...profile),
    ...output,
    lastUpdated: latestMonth,
    lastSuccessAt: new Date(`${latestMonth}-01T00:00:00.000Z`).toISOString(),
    sourceProvenance: "modelled-fallback",
    sourceStatus: "cached",
    sourceNote:
      `${source}; combined ${wind.totalTWh.toFixed(4)} (wind) + ${solar.totalTWh.toFixed(4)} (solar) TWh/30d` +
      floorCaveat(windAnchor.rateFloored, solarAnchor.rateFloored) +
      (windAnchor.rateFloored ? "" : floorMonthsCaveat(windAnchor.floorMonths, "wind")) +
      (solarAnchor.rateFloored ? "" : floorMonthsCaveat(solarAnchor.floorMonths, "solar")) +
      LOST_WIND_HOURS_NOTE +
      (output.generationTotalTWh ? OUTPUT_NOTE : ""),
    // Anchor-based split; hours are attributed from the per-fuel profiles.
    fuelShare: anchoredFuelShare(wind.totalTWh, solar.totalTWh, fuelShare),
    fuelProfiles: { wind: wind.profile, solar: solar.profile },
  };
  return applyUncertainty(base, { regionTier: "estimated", profileKind: "mixed" });
}
