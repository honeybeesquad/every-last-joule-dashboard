/**
 * Wind and solar power that Germany's plants gave up because the price was
 * negative: 4.3 TWh from January to October 2026, by a study of Lion Hirth's ("Do
 * wind and solar curtail at negative electricity prices?",
 * https://arxiv.org/abs/2609.10053). It takes the output that the weather allowed
 * and subtracts what was generated and what the grid operators turned down. So
 * these cuts are not in the rows of germany-curtailment.json.ts and
 * germany-distribution.json.ts.
 *
 * The study gives volumes by the year, not by the hour. So this is an estimate
 * too: Germany's output in the hours with a negative day-ahead price, times the
 * loss per MWh that gives the study's volume for those ten months.
 * src/lib/negative-prices.ts has the method.
 */

import { pathToFileURL } from "node:url";
import { negativePriceRegion } from "../lib/negative-prices.js";
import { withFallback } from "../lib/resilient.js";
import { fetchSmardHourly, SMARD_PRICES, SMARD_SERIES } from "../lib/smard.js";
import type { RegionData } from "../lib/types.js";

const DAY_MS = 86_400_000;
/** The newest hour is up to a day old when SMARD is up to date. */
const STALE_AFTER_DAYS = 3;

const FUELS = ["wind", "solar"] as const;
type Fuel = (typeof FUELS)[number];
type Output = Record<Fuel, Map<number, number>>;

/**
 * TWh from January to October 2026: what the study counts as lost, and what
 * Germany generated in the 462 hours with a negative price
 * (scripts/calibration/negative-price-output.ts). Renew both when a later period
 * is published: plants react more every year. The same sum for 2025 gives 0.23 for
 * wind and 0.04 for solar.
 */
export const JANUARY_TO_OCTOBER_2026 = {
  wind: { lost: 2.5, output: 6.71 },
  solar: { lost: 1.76, output: 17.141 },
} as const;

/** TWh in 2025, the latest whole year that the study has. */
const YEAR_2025 = { wind: 2.11, solar: 0.63 } as const;

export function buildGermanyRegions(
  output: Output,
  price: ReadonlyMap<number, number>,
  now: Date,
): Record<string, RegionData> {
  return Object.fromEntries(FUELS.map((fuel) => {
    const { lost, output: base } = JANUARY_TO_OCTOBER_2026[fuel];
    const note =
      `In such an hour the row counts ${(lost / base).toFixed(2)} MWh lost for every MWh of ${fuel} output, ` +
      `which gives the ${lost} TWh that Lion Hirth estimated for January to October 2026 (arXiv 2609.10053). ` +
      "An estimate: no source gives the hours. Output and prices from SMARD.";
    const id = `germany-negative-prices-${fuel}`;
    const cuts = { output: output[fuel], price, lossPerMWh: lost / base, annualWasteTWh: YEAR_2025[fuel] };
    return [id, negativePriceRegion(id, cuts, note, {
      now,
      staleAfterDays: STALE_AFTER_DAYS,
    })];
  }));
}

/** Germany's prices and its wind (on land and at sea) and solar output, by the hour. */
export async function fetchGermany(startMs: number, endMs: number) {
  const [price, offshore, onshore, solar] = await Promise.all([
    fetchSmardHourly(SMARD_PRICES.germany, "DE", startMs, endMs),
    fetchSmardHourly(SMARD_SERIES.offshoreWind, "DE", startMs, endMs),
    fetchSmardHourly(SMARD_SERIES.onshoreWind, "DE", startMs, endMs),
    fetchSmardHourly(SMARD_SERIES.solar, "DE", startMs, endMs),
  ]);
  const wind = new Map([...onshore].flatMap(([ms, mwh]) => (offshore.has(ms) ? [[ms, mwh + offshore.get(ms)!] as const] : [])));
  return { output: { wind, solar }, price };
}

/** The 30 days up to yesterday. */
export async function loadGermanyNegativePrices(now = new Date()): Promise<Record<string, RegionData>> {
  const endMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const { output, price } = await fetchGermany(endMs - 30 * DAY_MS, endMs);
  return buildGermanyRegions(output, price, now);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback("germany-negative-prices", () => loadGermanyNegativePrices(), { regionTier: "anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("germany-negative-prices loader failed", err);
      process.exit(1);
    });
}
