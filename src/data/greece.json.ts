/**
 * Wind and solar power that Greek plants were told not to make, mostly because
 * there was more of it than the country could use or sell.
 *
 * The Green Tank, a think tank in Athens, adds it up every month from the schedules
 * of the grid operator IPTO (ADMIE), the way the regulator does. Its bulletins:
 * https://thegreentank.gr/en/trends_electricity_en/
 *
 * The files behind them are at www.admie.gr. Until a loader reads those, the volumes
 * are typed in here, so the last 30 days are an estimate: each day has an even share
 * of the latest volume for its month. This December reads as last December did until
 * its own volume is out, about a month after its end.
 */

import { pathToFileURL } from "node:url";
import { fetchOutput, outputOf, withOutput, type EntsoeOutputSource, type Output } from "../lib/entsoe-output.js";
import { readLastGood } from "../lib/last-good.js";
import { withFallback } from "../lib/resilient.js";
import { solarProfile } from "../lib/typical-profiles.js";
import type { RegionData } from "../lib/types.js";
import { buildPublishedRegion } from "./published-volumes.json.js";

const CACHE_NAME = "greece";
const DOMAIN = "10YGR-HTSO-----Y";

/** GWh of wind and solar together. A new month takes the place of the same month a year older. */
export const LOST_GWH: Readonly<Record<string, number>> = {
  "2025-11": 25.5, "2025-12": 4.2, "2026-01": 5.9, "2026-02": 208, "2026-03": 195.8, "2026-04": 475,
  "2026-05": 418.3, "2026-06": 298.3, "2026-07": 144.9, "2026-08": 158.6, "2026-09": 158.2, "2026-10": 250.4,
};

/**
 * Nobody publishes the volumes by fuel. The consultancy Ricardo puts the loss of 2025 at
 * about 4% of what an average wind farm could have made and 10% for a solar plant. On
 * Ember's output for that year, 10.5 TWh of wind and 11.5 of solar, that is 0.44 and 1.28
 * TWh: a quarter and three quarters.
 */
const WIND_SHARE = 0.25;

/** The bulletins put most of the cuts between 9 a.m. and 3 p.m. in summer and 10 and 12 in winter. */
const MIDDLE_OF_THE_CUTS_UTC = 9;

export const ROWS: Readonly<Record<string, { share: number; entsoe: EntsoeOutputSource }>> = {
  "greece-wind": { share: WIND_SHARE, entsoe: { domain: DOMAIN, psrTypes: ["B19"] } },
  "greece-solar": { share: 1 - WIND_SHARE, entsoe: { domain: DOMAIN, psrTypes: ["B16"] } },
};

export function buildGreekRow(id: string, output: Output | undefined, now: Date): RegionData {
  const { share } = ROWS[id];
  const gwh = Object.fromEntries(Object.entries(LOST_GWH).map(([month, total]) => [month, total * share]));
  const record = buildPublishedRegion(
    id,
    {
      gwh,
      shape: (annualTWh) => solarProfile(MIDDLE_OF_THE_CUTS_UTC, annualTWh),
      note:
        "The Green Tank, monthly bulletins, from the schedules of the grid operator IPTO: wind and solar output that plants " +
        `were told to cut. ${Math.round(share * 100)}% of it goes to this row, by a consultancy's estimate for 2025.`,
    },
    now,
  );
  const annualWasteTWh = Object.values(gwh).reduce((sum, volume) => sum + volume, 0) / 1000;
  return withOutput({ ...record, annualWasteTWh }, output);
}

export async function loadGreece(now = new Date()): Promise<Record<string, RegionData>> {
  const lastGood = readLastGood(CACHE_NAME);
  return Object.fromEntries(await Promise.all(Object.entries(ROWS).map(async ([id, { entsoe }]) => [
    id,
    buildGreekRow(id, await fetchOutput(id, entsoe, outputOf(lastGood[id])), now),
  ])));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(CACHE_NAME, () => loadGreece(), { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error(`${CACHE_NAME} loader failed`, err);
      process.exit(1);
    });
}
