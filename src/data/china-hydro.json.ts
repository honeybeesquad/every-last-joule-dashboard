/**
 * China's hydro by province: the output of 23 provinces, and what eight of them
 * spill. Sichuan's spill has a row of its own (`sichuan`, statics.json.ts).
 *
 * Output: Ember's monthly file by province, which follows the statistics bureau.
 * It has months and no hours, so the day is drawn flat. It counts pumped storage
 * as hydro and leaves out small plants (1,318 TWh in 2025, where the energy
 * regulator has 1,460).
 *
 * Spill: no province publishes it. The regulator (NEA) says once a year how much
 * of its usable water each of eight big rivers turned into power
 * (data/china-river-utilisation.csv). A province gets the rate of the river that
 * most of its large dams are on:
 *
 *   spill = output of the newest twelve months × (100 − u) / u
 *
 * This is an estimate. The rate is a river's, not a province's, and it is for the
 * last calendar year with a table. Pumped storage and dams on other rivers get it
 * too. The other fifteen provinces have few dams on these rivers or none: their
 * waste is unpublished.
 *
 * No row: Shanghai and Tianjin, which have no hydro, and Beijing, Hainan, Hebei,
 * Jiangsu and Shandong, which make under 1 TWh a year without their pumped storage.
 * See docs/methodology/china-provinces.md, "Hydro by province".
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { EMBER_CHINA_CSV_URL, parseEmberMonthlyCsv, regionIdFor } from "../lib/chinaParse.js";
import { parseDelimitedRows } from "../lib/csv.js";
import { fetchText } from "../lib/fetch.js";
import { relayFreshness } from "../lib/freshness.js";
import { withFallback } from "../lib/resilient.js";
import { HYDRO_SEASONAL_SHARES, hydroSeasonalProfile } from "../lib/typical-profiles.js";
import type { RegionData } from "../lib/types.js";
import { unpublishedEmptyRegion, withEstimatedWaste } from "../lib/waste-status.js";

export const RIVERS_PATH = join(process.cwd(), "data", "china-river-utilisation.csv");

/** Ember's name of a province, and the rivers of the NEA's table that stand for its dams. */
export const PROVINCE_RIVERS: Readonly<Record<string, readonly string[]>> = {
  Yunnan: ["Lancang", "Jinsha (middle and lower)"],
  Guangxi: ["Nanpan and Hongshui"],
  Qinghai: ["Yellow (upper)"],
  Gansu: ["Yellow (upper)"],
  Ningxia: ["Yellow (upper)"],
  Guizhou: ["Wu"],
  Chongqing: ["Wu"],
  Hubei: ["Yangtze (upper)"],
  Anhui: [],
  Fujian: [],
  Guangdong: [],
  Heilongjiang: [],
  Henan: [],
  Hunan: [],
  "Inner Mongolia": [],
  Jiangxi: [],
  Jilin: [],
  Liaoning: [],
  Shaanxi: [],
  Shanxi: [],
  "Tibet (Xizang)": [],
  Xinjiang: [],
  Zhejiang: [],
};

/** Ember adds a month in the last week of the next one; January and February come together in March. */
const STALE_AFTER_DAYS = 100;

export interface RiverRate {
  year: number;
  /** Power made, in percent of what the usable water could have made. */
  utilisation: number;
}

/** The newest rate of each river. */
export function newestRiverRates(csv: string): Map<string, RiverRate> {
  const rates = new Map<string, RiverRate>();
  for (const row of parseDelimitedRows(csv)) {
    const year = Number(row.year);
    const utilisation = Number(row.utilisation_pct);
    if (!row.river || !(year > 2000) || !(utilisation > 0 && utilisation <= 100)) {
      throw new Error(`river table: cannot read the row "${row.river}, ${row.year}, ${row.utilisation_pct}"`);
    }
    if (year > (rates.get(row.river)?.year ?? 0)) rates.set(row.river, { year, utilisation });
  }
  return rates;
}

/** Months since year 0, to find a gap between two "YYYY-MM". */
const monthNumber = (month: string): number => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));

/** The newest twelve months of a province's output, oldest first. An empty cell of the file reads as 0. */
function lastYear(province: string, months: Map<string, number>): Array<[string, number]> {
  const year = [...months].filter(([, twh]) => twh > 0).sort(([a], [b]) => a.localeCompare(b)).slice(-12);
  if (year.length < 12 || monthNumber(year[11][0]) - monthNumber(year[0][0]) !== 11) {
    throw new Error(`Ember's file does not have twelve months in a row of hydro in ${province}`);
  }
  return year;
}

export function buildChinaHydro(emberCsv: string, riversCsv: string, now: Date): Record<string, RegionData> {
  const output = new Map(Object.keys(PROVINCE_RIVERS).map((province) => [province, new Map<string, number>()]));
  for (const row of parseEmberMonthlyCsv(emberCsv)) {
    if (row.fuel === "hydro") output.get(row.province)?.set(row.date, row.generationTWh);
  }
  const rates = newestRiverRates(riversCsv);

  const region = (province: string, rivers: readonly string[]): RegionData => {
    const months = lastYear(province, output.get(province)!);
    const annualTWh = months.reduce((sum, [, twh]) => sum + twh, 0);
    const [month, monthTWh] = months[11];
    const monthEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
    const generationTotalTWh = (monthTWh * 30) / monthEnd.getUTCDate();
    const outputNote =
      `Ember: ${monthTWh.toFixed(2)} TWh of hydro in ${province} in ${month}, ${annualTWh.toFixed(1)} in twelve months, ` +
      "pumped storage included. No hours are published, so the day is flat.";

    const base = {
      ...unpublishedEmptyRegion(regionIdFor(province, "hydro"), outputNote, monthEnd.toISOString()),
      generationProfile: Array<number>(24).fill((generationTotalTWh * 1000) / (30 * 24)),
      generationTotalTWh,
      ...(relayFreshness(monthEnd.toISOString(), now, STALE_AFTER_DAYS) === "degraded" && { sourceStatus: "degraded" as const }),
    };
    if (rivers.length === 0) {
      return { ...base, sourceNote: `${outputNote} Waste unpublished: the NEA's table of eight rivers does not cover its dams.` };
    }

    const used = rivers.map((river) => {
      const rate = rates.get(river);
      if (!rate) throw new Error(`river table: no rate for ${river}`);
      return { river, ...rate };
    });
    const spillTWh =
      (annualTWh * used.reduce((sum, { utilisation: u }) => sum + (100 - u) / u, 0)) / used.length;
    const table = used.map(({ river, year, utilisation }) => `${river} ${utilisation}% in ${year}`).join(", ");
    return withEstimatedWaste(
      {
        ...base,
        annualWasteTWh: spillTWh,
        sourceNote:
          `${outputNote} Spill estimated from the NEA's river utilisation (${table}): ${spillTWh.toFixed(2)} TWh a year, ` +
          "spread over the wet season.",
      },
      // The regulator's volumes give the season for all main rivers together, most of it Sichuan's.
      hydroSeasonalProfile(spillTWh, HYDRO_SEASONAL_SHARES.sichuan, now),
      "derived-from-generation",
    );
  };

  return Object.fromEntries(
    Object.entries(PROVINCE_RIVERS).map(([province, rivers]) => {
      const record = region(province, rivers);
      return [record.regionId, record];
    }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(
    "china-hydro",
    async () => buildChinaHydro(await fetchText(EMBER_CHINA_CSV_URL), readFileSync(RIVERS_PATH, "utf-8"), new Date()),
    { regionTier: "estimated" },
  )
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("china-hydro loader failed", err);
      process.exit(1);
    });
}
