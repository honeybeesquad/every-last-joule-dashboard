// refresh-china.ts — ingest Ember's China subnational monthly generation CSV and
// write a refreshed per-region curtailment anchor store (china-anchors.json).
//
// This is the "scraper that updates the database" the user asked for. It does
// NOT touch the per-province loaders directly; it produces china-anchors.json,
// which the loaders can consume via chinaAnchor() (see src/lib/chinaParse.ts).
//
// HONESTY: Ember CSV = generation, not curtailment. We take the newest twelve
// months of generation per province+fuel and apply a rate to each month,
// computed from published utilisation: the monitoring centre's provincial tables
// (data/china-curtailment-bulletins.csv), then the NEA's national figures
// (data/china-national-utilisation.csv) shared out between the provinces, which
// is an estimate and is labelled as one (see rateWindow below). The store
// (china-anchors.json) refreshes the regions' ANCHOR only: a year of curtailed
// energy, by calendar month. It does NOT promote them: a region that consumes an
// anchor stays T3-modelled with sourceProvenance "modelled-fallback" and
// sourceStatus "cached" (see src/lib/chinaParse.ts +
// tier-classification-guide.md §5). No "live" / T1b claim is made — no public
// live hourly Chinese curtailment feed exists.

import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  EMBER_CHINA_CSV_URL,
  parseEmberMonthlyCsv,
  regionIdFor,
  RATE_FLOOR,
  FLOOR_PCT,
  floorMonthsCaveat,
  isAnchorFloored,
  type Fuel,
} from "../src/lib/chinaParse.js";
import { parseDelimitedRows } from "../src/lib/csv.js";

const OUT_PATH = join(process.cwd(), "data", "china-anchors.json");

// ---------------------------------------------------------------------------
// Curtailment rates, month by month.
//
// Sources:
// 1. 全国新能源消纳监测预警中心, published since late 2025 as 电力行业规划研究与
//    监测预警中心: monthly tables of wind and solar UTILISATION (利用率) by province
//    (各省级区域新能源并网消纳情况). Every table used here is transcribed, with its
//    repost URL and table-image URL, in data/china-curtailment-bulletins.csv (see
//    STATUS.md). From February 2026 they give year to date only, and the one for
//    January to March 2026 is the last: the centre has published none since
//    (searched again on 2026-12-24).
// 2. The NEA's quarterly press conferences: national year-to-date utilisation, in
//    data/china-national-utilisation.csv. They run a little under the centre's
//    tables, so they are put on the centre's basis first (NEA_TO_CENTRE_POINTS).
//
// DEFINITION: since 国能发电力〔2024〕44号 the tables count only system-caused
// limits: U = (gen + special-cause limited) / (gen + special-cause limited +
// system-cause limited). Curtailment for other reasons is excluded, so these
// rates are a floor on total curtailment, not total curtailment.
//
// METHOD. Utilisation is not additive, so it is turned into curtailed energy with
// Ember's generation for the same province, fuel and months: C = G × (1 − U) / U.
// A month's ratio C / G comes from
//   a. its own provincial table;
//   b. else the difference between two provincial year-to-date tables;
//   c. else, after the last provincial table, the province's ratio in the same
//      month a year earlier, times one factor per fuel and national figure, set so
//      that all provinces add up to the national curtailed energy. The national
//      total is published; the split between provinces is an estimate. The same
//      step tried on January to March 2026, from the 2025 tables, put 16% of the
//      wind and 24% of the solar curtailment in the wrong province.
// The anchor is, for each calendar month, the newest generation times the newest
// ratio. So a window of 30 days gets that season's curtailment, not a twelfth of
// the year's (changed 2026-12-24). Special-cause limits sit in the numerator of U
// and cannot be separated, so the result is still a floor.
//
// HONESTY: no rate is invented. A province gets an anchor only if it is in
// WIRED_PROVINCES (the provinces whose loaders already consume the store) and
// has a rate for every month. Months at 100.0% get RATE_FLOOR, and the source
// string names them as a placeholder. Inner Mongolia is reported as two grids,
// 蒙西 (Mengxi) and 蒙东 (Mengdong), while Ember has one provincial row. No
// published by-fuel generation split exists for a trailing year, and it is not
// settled whether the centre's 蒙西 covers the Inner Mongolia Power Group dispatch
// area or all of geographic western Inner Mongolia (see
// docs/research/2026-11-18-inner-mongolia-mengxi-mengdong-split.md). So the 蒙西
// rate is applied to whole-province generation, and RATE_SCOPE_NOTE says so.
// Splitting would give 16.8 TWh/yr (IMPG-area shares) to 18.6 (geographic) for
// wind against 20.5 unsplit (2026-11-19 figures).
// ---------------------------------------------------------------------------

const BULLETIN_PATH = join(process.cwd(), "data", "china-curtailment-bulletins.csv");

/**
 * Ember province name -> bulletin province label (province_zh column), for exactly
 * the provinces whose loaders consume data/china-anchors.json. buildAnchors throws
 * if any of these does not get a wind AND a solar anchor, so a region can never
 * silently lose its anchor and fall back to its hardcoded estimate.
 */
export const WIRED_PROVINCES: Record<string, string> = {
  Xinjiang: "新疆",
  Qinghai: "青海",
  Yunnan: "云南",
  Shandong: "山东",
  Guangdong: "广东",
  Fujian: "福建",
  Zhejiang: "浙江",
  Jiangxi: "江西",
  Gansu: "甘肃",
  "Inner Mongolia": "蒙西", // Mengxi rate on whole-province generation: see RATE_SCOPE_NOTE
  Ningxia: "宁夏",
  Hebei: "河北",
  Shaanxi: "陕西",
  Henan: "河南",
  Hubei: "湖北",
  Hunan: "湖南",
  Shanxi: "山西",
  Liaoning: "辽宁",
  Jilin: "吉林",
  Heilongjiang: "黑龙江",
  Jiangsu: "江苏",
  Anhui: "安徽",
  // Wired 2026-11-19 (follow-up 2 of #1636); previously static NEA-2024 estimates.
  Beijing: "北京",
  Tianjin: "天津",
  Shanghai: "上海",
  Hainan: "海南",
  Chongqing: "重庆",
  Guizhou: "贵州",
  Sichuan: "四川",
  Guangxi: "广西",
  // Wired 2026-12-24: Ember's name for it had been missed.
  "Tibet (Xizang)": "西藏",
};

/**
 * Appended to the anchor's served source note where the bulletin rate covers only
 * part of the province that Ember's generation row covers.
 */
export const RATE_SCOPE_NOTE: Record<string, string> = {
  "Inner Mongolia": "; the rate is 蒙西 (Mengxi)-only and the generation is whole-province, including Mengdong",
};

// RATE_FLOOR and isAnchorFloored live in src/lib/chinaParse.ts so the loaders'
// labels and these source strings use one definition; re-exported for callers.
export { RATE_FLOOR };

export interface BulletinRow {
  provinceZh: string;
  period: string; // YYYY-MM of the bulletin
  basis: "monthly" | "ytd";
  wind: number | null; // utilisation, percent
  solar: number | null;
}

function parseUtilisation(raw: string, where: string): number | null {
  if (raw === "") return null; // illegible / not published: explicit gap
  if (!/^\d{1,3}(\.\d+)?$/.test(raw)) throw new Error(`${where}: utilisation "${raw}" is not a plain percentage (use digits only, or leave blank)`);
  const v = Number(raw);
  if (!(v > 0 && v <= 100)) throw new Error(`${where}: utilisation ${v} is outside (0, 100]`);
  return v;
}

/** Parse the committed bulletin CSV. Throws on any malformed row rather than letting NaN through. */
export function parseBulletinCsv(text: string): BulletinRow[] {
  const seen = new Map<string, number>();
  return parseDelimitedRows(text).map((r, i) => {
    const where = `row ${i + 2} (${r.province_zh} ${r.period} ${r.basis})`;
    if (!r.province_zh) throw new Error(`bulletin CSV ${where}: missing province_zh`);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.period ?? "")) throw new Error(`bulletin CSV ${where}: period must be YYYY-MM`);
    if (r.basis !== "monthly" && r.basis !== "ytd") throw new Error(`bulletin CSV ${where}: basis must be "monthly" or "ytd"`);
    const key = `${r.province_zh}|${r.period}|${r.basis}`;
    if (seen.has(key)) throw new Error(`bulletin CSV ${where}: duplicates row ${seen.get(key)} (edit the existing row instead of appending a correction)`);
    seen.set(key, i + 2);
    return {
      provinceZh: r.province_zh,
      period: r.period,
      basis: r.basis,
      wind: parseUtilisation(r.wind_utilisation_pct ?? "", `bulletin CSV ${where} wind`),
      solar: parseUtilisation(r.solar_utilisation_pct ?? "", `bulletin CSV ${where} solar`),
    };
  });
}

/**
 * The window end for every rate: the latest period that has a year-to-date
 * table. All provinces and fuels share it, so a gap in one series can never move
 * that series onto a different window from the rest.
 */
export function latestYtdPeriod(bulletins: BulletinRow[]): string {
  const periods = bulletins.filter((b) => b.basis === "ytd").map((b) => b.period).sort();
  if (periods.length === 0) throw new Error("bulletin CSV has no year-to-date rows");
  return periods.at(-1)!;
}

function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** The months from `from` to `to`, both included (YYYY-MM). */
function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let ym = from; ym <= to; ym = addMonths(ym, 1)) out.push(ym);
  return out;
}

const NATIONAL_PATH = join(process.cwd(), "data", "china-national-utilisation.csv");

export interface NationalRow {
  period: string; // YYYY-MM: the figure covers January to this month
  wind: number; // utilisation, percent
  solar: number;
}

/** Parse the committed NEA figures, oldest first. Throws on a malformed or duplicate row. */
export function parseNationalCsv(text: string): NationalRow[] {
  const rows = parseDelimitedRows(text).map((r, i) => {
    const where = `national row ${i + 2} (${r.period})`;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.period ?? "")) throw new Error(`${where}: period must be YYYY-MM`);
    const wind = parseUtilisation(r.wind_utilisation_pct ?? "", `${where} wind`);
    const solar = parseUtilisation(r.solar_utilisation_pct ?? "", `${where} solar`);
    if (wind === null || solar === null) throw new Error(`${where}: needs both wind and solar`);
    return { period: r.period!, wind, solar };
  });
  rows.sort((a, b) => a.period.localeCompare(b.period));
  rows.forEach((r, i) => {
    if (r.period === rows[i - 1]?.period) throw new Error(`national figure for ${r.period} appears twice`);
  });
  return rows;
}

type WindSolar = "wind" | "solar";
const WIND_SOLAR: readonly WindSolar[] = ["wind", "solar"];

/**
 * Added to an NEA figure to put it on the monitoring centre's basis. The NEA's
 * national utilisation was this far under the centre's table in both periods of
 * 2025 with a figure to one decimal: 93.2% against 93.4% for wind and 94.0%
 * against 94.3% for solar to June, 94.0% against 94.2% and 94.7% against 95.0% to
 * September. Without it the year to September 2026 would be 5.7 TWh higher.
 */
export const NEA_TO_CENTRE_POINTS: Record<WindSolar, number> = { wind: 0.2, solar: 0.3 };

/** Ember's national rows. They equal the sum of its provinces and the NEA's published generation. */
const EMBER_NATIONAL = "China (total)";

export interface RateWindow {
  /** The twelve months with a rate, oldest first. */
  months: string[];
  /** The last month with provincial tables. Later months share out the national figure. */
  provincialTo: string;
  /** Curtailed over generated energy. Throws, naming the gap, when a table or a month of generation is missing. */
  ratio: (province: string, fuel: WindSolar, month: string) => number;
}

/** The curtailment ratios behind the anchors: steps a to c of METHOD above. */
export function rateWindow(
  generationRows: ReturnType<typeof parseEmberMonthlyCsv>,
  bulletins: BulletinRow[],
  national: NationalRow[],
  provinces: Record<string, string> = WIRED_PROVINCES,
): RateWindow {
  const generation = new Map(generationRows.map((r) => [`${r.province}|${r.fuel}|${r.date}`, r.generationTWh]));
  const cells = new Map(bulletins.map((b) => [`${b.provinceZh}|${b.basis}|${b.period}`, b]));
  const cell = (zh: string, basis: BulletinRow["basis"], period: string, fuel: WindSolar): number | null =>
    cells.get(`${zh}|${basis}|${period}`)?.[fuel] ?? null;
  const generated = (province: string, fuel: WindSolar, from: string, to: string): number =>
    monthRange(from, to).reduce((sum, month) => {
      const g = generation.get(`${province}|${fuel}|${month}`);
      if (g === undefined) throw new Error(`${province} ${fuel}: Ember generation missing for ${month}`);
      return sum + g;
    }, 0);
  /** Curtailed TWh from January to `to`, from a year-to-date utilisation. */
  const curtailedYtd = (province: string, fuel: WindSolar, to: string, utilisation: number): number =>
    (generated(province, fuel, `${to.slice(0, 4)}-01`, to) * (100 - utilisation)) / utilisation;

  const provincialTo = latestYtdPeriod(bulletins);
  const later = national.filter((n) => n.period > provincialTo);
  const end = later.at(-1)?.period ?? provincialTo;

  const tableRatio = (province: string, fuel: WindSolar, month: string): number => {
    const zh = provinces[province];
    const own = cell(zh, "monthly", month, fuel);
    if (own !== null) return (100 - own) / own;
    const ytd = (to: string): number => {
      const u = cell(zh, "ytd", to, fuel);
      if (u === null) throw new Error(`${zh} ${fuel}: no monthly utilisation for ${month}, and no year-to-date one for ${to}`);
      return curtailedYtd(province, fuel, to, u);
    };
    const added = ytd(month) - (month.endsWith("-01") ? 0 : ytd(addMonths(month, -1)));
    const g = generated(province, fuel, month, month);
    return g > 0 ? Math.max(0, added) / g : 0; // rounding can leave a clean month just below zero
  };

  const nationalYtd = (fuel: WindSolar, to: string): number => {
    const nea = national.find((n) => n.period === to);
    const u = cell("全国", "ytd", to, fuel) ?? (nea && nea[fuel] + NEA_TO_CENTRE_POINTS[fuel]);
    if (u === undefined) throw new Error(`national ${fuel}: no year-to-date utilisation for ${to}`);
    return curtailedYtd(EMBER_NATIONAL, fuel, to, u);
  };

  const factors = new Map<string, number>();
  /** What last year's ratios must be multiplied by to reach the national figure that covers `month`. */
  const factor = (fuel: WindSolar, month: string): number => {
    const i = later.findIndex((n) => month <= n.period);
    const to = later[i].period;
    const key = `${fuel}|${to}`;
    let value = factors.get(key);
    if (value === undefined) {
      const after = i === 0 ? provincialTo : later[i - 1].period;
      const newYear = after.slice(0, 4) !== to.slice(0, 4);
      if (newYear && !after.endsWith("-12")) throw new Error(`national ${fuel}: the figure for ${after.slice(0, 4)}-12 is missing`);
      const target = nationalYtd(fuel, to) - (newYear ? 0 : nationalYtd(fuel, after));
      const from = addMonths(after, 1);
      let provincial = 0;
      let atLastYearsRatios = 0;
      for (const province of Object.keys(provinces)) {
        for (const m of monthRange(from, to)) {
          const g = generated(province, fuel, m, m);
          provincial += g;
          atLastYearsRatios += ratio(province, fuel, addMonths(m, -12)) * g;
        }
      }
      if (Math.abs(provincial / generated(EMBER_NATIONAL, fuel, from, to) - 1) > 0.01) {
        throw new Error(`national ${fuel}: the provinces' generation does not add up to Ember's national row for ${from}..${to}, so the national rate cannot be shared out`);
      }
      value = target / atLastYearsRatios;
      if (!Number.isFinite(value) || value <= 0) {
        throw new Error(`national ${fuel}: ${target.toFixed(2)} TWh curtailed after ${after} to ${to} cannot be shared out`);
      }
      factors.set(key, value);
    }
    return value;
  };

  const ratio = (province: string, fuel: WindSolar, month: string): number =>
    month <= provincialTo
      ? tableRatio(province, fuel, month)
      : factor(fuel, month) * ratio(province, fuel, addMonths(month, -12));

  return { months: monthRange(addMonths(end, -11), end), provincialTo, ratio };
}

/** Where a window's rates come from, for every label built from them. No parentheses: RATE_RE stops at the first ")". */
export function rateBasis(a: { rateWindow: string; rateProvincialTo: string }): string {
  return a.rateProvincialTo >= a.rateWindow.slice(-7)
    ? "monitoring-centre provincial tables"
    : `monitoring-centre provincial tables to ${a.rateProvincialTo}, then the NEA national rate shared out on each province's pattern a year earlier`;
}

interface AnchorRow {
  regionId: string;
  fuel: Fuel;
  annualGenerationTWh: number;
  /** The year's published rate, or the floor if that is higher. It leaves out the little that floorMonths add. */
  curtailmentRate: number;
  annualTWh: number; // curtailed energy: the sum of monthlyTWh
  /** The same energy by calendar month, January first. */
  monthlyTWh: number[];
  /** The generation that monthlyTWh was worked out from, by calendar month. */
  monthlyGenerationTWh: number[];
  /** The calendar months (1 to 12) at the placeholder floor: all of them when rateFloored. */
  floorMonths: number[];
  latestMonth: string;
  rateWindow: string; // YYYY-MM..YYYY-MM: the twelve months behind the rate
  rateProvincialTo: string; // YYYY-MM: the last of them with provincial tables
  /** True when the computed rate was below RATE_FLOOR and the placeholder floor was used. */
  rateFloored: boolean;
  source: string;
}

export function buildAnchors(
  csvText: string,
  bulletinText: string,
  nationalText: string,
  wired: Record<string, string> = WIRED_PROVINCES,
): AnchorRow[] {
  const rows = parseEmberMonthlyCsv(csvText);
  const rates = rateWindow(rows, parseBulletinCsv(bulletinText), parseNationalCsv(nationalText), wired);
  const window = `${rates.months[0]}..${rates.months[11]}`;
  const byKey = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const k = `${r.province}|${r.fuel}`;
    if (!byKey.has(k)) byKey.set(k, new Map());
    byKey.get(k)!.set(r.date, r.generationTWh);
  }

  // Every wired province must get both anchors; otherwise its loader would
  // silently serve the hardcoded fallback. Fail the refresh instead (no write).
  const failures: string[] = [];
  for (const [province, zh] of Object.entries(wired)) {
    for (const fuel of WIND_SOLAR) {
      if (!byKey.has(`${province}|${fuel}`)) failures.push(`${zh} ${fuel}: no Ember generation rows for ${province}`);
    }
  }

  const out: AnchorRow[] = [];
  for (const [k, monthly] of byKey) {
    const [province, fuel] = k.split("|") as [string, Fuel];
    const provinceZh = wired[province];
    if (fuel === "hydro" || !provinceZh) continue; // no rate, or a loader that does not read the store
    const latestMonth = [...monthly.keys()].sort().at(-1)!;
    const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
    const generation = new Array<number>(12);
    const published = new Array<number>(12); // curtailed TWh at the published rates
    try {
      for (const month of monthRange(addMonths(latestMonth, -11), latestMonth)) {
        const g = monthly.get(month);
        if (g === undefined) throw new Error(`${provinceZh} ${fuel}: Ember generation missing for ${month}`);
        const i = Number(month.slice(5)) - 1;
        generation[i] = g;
        published[i] = g * rates.ratio(province, fuel, rates.months.find((m) => m.slice(5) === month.slice(5))!);
      }
      if (sum(generation) <= 0) throw new Error(`${provinceZh} ${fuel}: no generation in the 12 months to ${latestMonth}`);
    } catch (err) {
      failures.push((err as Error).message); // never invent, never fall back to another window
      continue;
    }
    const annualGen = sum(generation);
    const publishedRate = sum(published) / (annualGen + sum(published));
    const floored = publishedRate < RATE_FLOOR;
    // The region serves single months, so a month at 100.0% needs the floor too.
    const floorMonths: number[] = [];
    const monthlyTWh = published.map((curtailed, i) => {
      const floor = (generation[i] * RATE_FLOOR) / (1 - RATE_FLOOR);
      if (!floored && curtailed >= floor) return curtailed;
      floorMonths.push(i + 1);
      return floor;
    });
    const rate = Math.round(Math.max(publishedRate, RATE_FLOOR) * 10000) / 10000; // rounded: stored and displayed
    const regionId = regionIdFor(province, fuel); // wired provinces are always mapped; throws loudly otherwise
    const rateText = floored
      ? `${FLOOR_PCT} placeholder floor (published utilisation ~100%; not a published rate)`
      : `${formatRatePct(rate)}%`;
    const basis = rateBasis({ rateWindow: window, rateProvincialTo: rates.provincialTo });
    out.push({
      regionId,
      fuel,
      annualGenerationTWh: Math.round(annualGen * 1000) / 1000,
      curtailmentRate: rate,
      annualTWh: Math.round(sum(monthlyTWh) * 1000) / 1000,
      monthlyTWh: monthlyTWh.map((v) => Math.round(v * 1e6) / 1e6),
      monthlyGenerationTWh: generation.map((v) => Math.round(v * 1e6) / 1e6),
      floorMonths,
      latestMonth,
      rateWindow: window,
      rateProvincialTo: rates.provincialTo,
      rateFloored: floored,
      source: `Ember China subnational generation ${latestMonth} (trailing 12mo) at curtailment rate ${rateText} (${provinceZh} ${fuel}, 12 months ${window}: ${basis}; system-caused limits only, 国能发电力〔2024〕44号); curtailed = generation × rate / (1 − rate), month by month${floored ? "" : floorMonthsCaveat(floorMonths)}${RATE_SCOPE_NOTE[province] ?? ""}`,
    });
  }
  if (failures.length > 0) {
    throw new Error(`refresh-china: ${failures.length} wired anchor(s) could not be computed for ${window}:\n  ${[...new Set(failures)].join("\n  ")}`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Keeping src/lib/regions.ts (and the generated validation pages) in step with
// the store. The rate and window quoted in each China region's `source:` string
// are derived from data/china-anchors.json here, never typed by hand; main()
// rewrites them after every refresh and tests/refresh-china.test.ts fails if
// they drift.
// ---------------------------------------------------------------------------

export const REGIONS_PATH = join(process.cwd(), "src", "lib", "regions.ts");
export const VALIDATION_DOCS_DIR = join(process.cwd(), "docs", "validation");

/** Region ids whose anchor lives under a different store key. */
export const REGION_ANCHOR_ALIAS: Record<string, string> = {
  "china-jiangxi": "china-jiangxi-solar",
  "china-beijing": "china-beijing-solar",
  "china-shanghai": "china-shanghai-solar",
  "china-hainan": "china-hainan-solar",
};

interface StoreAnchor {
  regionId: string;
  curtailmentRate: number;
  rateWindow: string;
  rateProvincialTo: string;
  rateFloored?: boolean;
}

/** Rates under 1% get two decimals, so 0.05% does not read as 0.1%. */
export function formatRatePct(rate: number): string {
  const pct = rate * 100;
  return Number(pct.toFixed(2)) < 1 ? pct.toFixed(2) : pct.toFixed(1); // round before choosing precision
}

/** The canonical source-string fragment for one anchored region. */
export function rateFragment(a: StoreAnchor): string {
  // No parentheses here: RATE_RE stops at the first "(".
  const pct = isAnchorFloored(a)
    ? `${FLOOR_PCT} placeholder floor, published utilisation ~100%, not a published rate`
    : `${formatRatePct(a.curtailmentRate)}%`;
  const split = a.regionId.startsWith("inner-mongolia-") ? "; 蒙西 Mengxi-only rate on whole-province generation" : "";
  return `curtailment rate ${pct} (12 months ${a.rateWindow}: ${rateBasis(a)}${split}; system-caused limits only)`;
}

const RATE_RE = /curtailment rate [^()]*\(12 months [^)]*\)/;
const WINDOW_RE = /month-by-month curtailment rates \(\d{4}-\d{2}\.\.\d{4}-\d{2}: [^)]*\)/;

/**
 * Rewrite the rate/window fragments of every China region in regions.ts from the
 * store. Per-fuel and single-fuel regions get rate + window; mixed regions
 * (no single rate) get the window only. Returns the new text and the ids touched.
 */
export function syncRegionsText(text: string, anchors: StoreAnchor[]): { text: string; touched: string[] } {
  const byId = new Map(anchors.map((a) => [a.regionId, a]));
  const touched: string[] = [];
  const lines = text.split("\n").map((line) => {
    const m = line.match(/\{ id: "([a-z-]+)"/);
    if (!m) return line;
    const id = m[1];
    const a = byId.get(REGION_ANCHOR_ALIAS[id] ?? id);
    if (a && RATE_RE.test(line)) {
      touched.push(id);
      const fragment = rateFragment(a);
      return line.replace(RATE_RE, () => fragment); // function: no $-pattern expansion
    }
    const w = byId.get(`${id}-wind`);
    const so = byId.get(`${id}-solar`);
    if (w && so && WINDOW_RE.test(line)) {
      touched.push(id);
      const floorText =
        isAnchorFloored(w) && isAnchorFloored(so)
          ? `; both rates a ${FLOOR_PCT} placeholder floor, published utilisation ~100%, not published rates`
          : isAnchorFloored(w)
            ? `; wind rate a ${FLOOR_PCT} placeholder floor, not a published rate`
            : isAnchorFloored(so)
              ? `; solar rate a ${FLOOR_PCT} placeholder floor, not a published rate`
              : "";
      const fragment = `month-by-month curtailment rates (${w.rateWindow}: ${rateBasis(w)}; system-caused limits only${floorText})`;
      return line.replace(WINDOW_RE, () => fragment);
    }
    return line;
  });
  return { text: lines.join("\n"), touched };
}

/** The `source:` string of a region in regions.ts text, or null. */
export function regionSourceFromText(text: string, id: string): string | null {
  const line = text.split("\n").find((l) => l.includes(`{ id: "${id}"`));
  const m = line?.match(/source: "((?:[^"\\]|\\.)*)"/);
  return m ? m[1] : null;
}

/** The `sourceUrl:` of a region in regions.ts text, or null. */
export function regionSourceUrlFromText(text: string, id: string): string | null {
  const line = text.split("\n").find((l) => l.includes(`{ id: "${id}"`));
  const m = line?.match(/sourceUrl: "([^"]*)"/);
  return m ? m[1] : null;
}

/** Rewrite the "- **Source:**" (and, if given, "- **Source URL:**") lines of a validation page. */
export function syncValidationDoc(doc: string, source: string, sourceUrl?: string | null): string {
  let out = doc.replace(/^- \*\*Source:\*\* .*$/m, () => `- **Source:** ${source}`);
  if (sourceUrl) out = out.replace(/^- \*\*Source URL:\*\* .*$/m, () => `- **Source URL:** [${sourceUrl}](${sourceUrl})`);
  return out;
}

async function fetchCsv(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url} -> ${res.status}`);
  return res.text();
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const csvArg = args.find((a) => a.startsWith("--csv="));
  const outArg = args.find((a) => a.startsWith("--out="));
  const outPath = outArg ? outArg.split("=")[1] : OUT_PATH;

  const csvText = csvArg
    ? readFileSync(csvArg.replace("--csv=", ""), "utf-8")
    : await fetchCsv(EMBER_CHINA_CSV_URL);

  const bulletinArg = args.find((a) => a.startsWith("--bulletins="));
  const bulletinText = readFileSync(bulletinArg ? bulletinArg.replace("--bulletins=", "") : BULLETIN_PATH, "utf-8");
  const anchors = buildAnchors(csvText, bulletinText, readFileSync(NATIONAL_PATH, "utf-8"));
  const payload = {
    generatedAt: new Date().toISOString(),
    source: EMBER_CHINA_CSV_URL,
    rateSource: "data/china-curtailment-bulletins.csv, data/china-national-utilisation.csv",
    anchors,
  };

  if (dryRun) {
    const prev = existsSync(outPath)
      ? (JSON.parse(readFileSync(outPath, "utf-8")).anchors as AnchorRow[])
      : [];
    const prevMap = new Map(prev.map((a) => [a.regionId, a.annualTWh]));
    console.log(`DRY-RUN: ${anchors.length} region anchors computed.`);
    for (const a of anchors) {
      const before = prevMap.get(a.regionId);
      const delta = before === undefined ? "NEW" : `${(a.annualTWh - before >= 0 ? "+" : "")}${(a.annualTWh - before).toFixed(3)}`;
      console.log(`  ${a.regionId.padEnd(28)} ${a.annualTWh.toFixed(3)} TWh  (${delta})  ${a.latestMonth}`);
    }
    return;
  }

  writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n");
  console.log(`Wrote ${anchors.length} region anchors to ${outPath}`);

  // Keep regions.ts and the generated validation pages in step with the store,
  // but only when the committed store itself was written (not an --out preview).
  if (outPath !== OUT_PATH) {
    console.log(`Preview store written to ${outPath}; src/lib/regions.ts and docs/validation left untouched`);
    return;
  }
  const regionsText = readFileSync(REGIONS_PATH, "utf-8");
  const { text, touched } = syncRegionsText(regionsText, anchors);
  if (text !== regionsText) writeFileSync(REGIONS_PATH, text);
  for (const id of touched) {
    const docPath = join(VALIDATION_DOCS_DIR, `${id}.md`);
    const source = regionSourceFromText(text, id);
    if (!source || !existsSync(docPath)) continue;
    const doc = readFileSync(docPath, "utf-8");
    const synced = syncValidationDoc(doc, source, regionSourceUrlFromText(text, id));
    if (synced !== doc) writeFileSync(docPath, synced);
  }
  console.log(`Synced ${touched.length} China source strings in src/lib/regions.ts and docs/validation`);
}


// Guard: only run main() when invoked directly (not when imported by a test).
// Without this, importing buildAnchors in a test would trigger a live fetch +
// writeFileSync of the tracked data/china-anchors.json at import time.
import { pathToFileURL } from "url";
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((err) => {
    console.error("refresh-china failed:", err);
    process.exit(1);
  });
}
