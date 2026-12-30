import { readFileSync } from "node:fs";
import { join } from "node:path";
import { countedYears } from "../../src/data/india.json.js";
import type { Region, RegionData } from "../../src/lib/types.js";
import { REGION_ANCHOR_ALIAS } from "../refresh-china.js";

/** China's curtailed TWh a year by anchor id. */
const CHINA_YEARS = new Map<string, number>(
  (
    JSON.parse(readFileSync(join(process.cwd(), "data", "china-anchors.json"), "utf8")).anchors as Array<{
      regionId: string;
      annualTWh: number;
    }>
  ).map((anchor) => [anchor.regionId, anchor.annualTWh]),
);

/** The Indian states with a daily count: their cuts of the last 365 days. A state with too few days is not in it. */
const INDIA_YEARS = countedYears();

/**
 * A region's curtailment over a year, from its 30-day record.
 *
 * Three kinds of total carry their season. China's wind and solar have nearly three
 * times as much in February as in July, so their year is read from the anchor
 * store. An estimate of spill in a wet season, of cuts at negative prices, or
 * from a volume published by month or quarter states its year itself. India's cuts
 * by state swing as much, and their year is the count of the last 365 days. Any other
 * total is multiplied up, as if the whole year were like its 30 days.
 */
export function yearlyTWh(
  region: Pick<Region, "id" | "kind">,
  record: Pick<RegionData, "totalTWh" | "annualWasteTWh">,
): number {
  const own = CHINA_YEARS.get(REGION_ANCHOR_ALIAS[region.id] ?? region.id);
  if (own !== undefined) return own;
  const wind = CHINA_YEARS.get(`${region.id}-wind`);
  const solar = CHINA_YEARS.get(`${region.id}-solar`);
  // The kind matters: `sichuan` is the hydro row beside `sichuan-wind` and `sichuan-solar`.
  if (region.kind === "mixed" && wind !== undefined && solar !== undefined) return wind + solar;
  return INDIA_YEARS.get(region.id) ?? record.annualWasteTWh ?? record.totalTWh * (365 / 30);
}
