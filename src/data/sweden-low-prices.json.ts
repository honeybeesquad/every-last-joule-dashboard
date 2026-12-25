/**
 * Wind power that Swedish wind farms did not make because the price was low, for each of
 * the country's four price areas.
 *
 * The volume is from a degree project with the grid operator Svenska kraftnät: Olivia
 * Lundbergh, "Estimation of daily wind power potential in Sweden's bidding areas" (UPTEC
 * STS 26031, June 2026). It sets the output of 2025 against what the wind allowed, and
 * finds 2.90 TWh that was not made: 23.16% in SE1, 64.77% in SE2 and the rest in SE3 and
 * SE4, which share it here by their output. 2.53 TWh of it, 87%, fell in hours with a
 * day-ahead price under 3 EUR/MWh (table 7).
 *
 * Nobody publishes the lost wind of today, so the rows are an estimate: every hour with a
 * price under 3 EUR/MWh loses the amount that gives the 2.53 TWh of 2025. The other 0.37,
 * at prices of 3 to 10, is left out, because the study does not say in how many hours it fell.
 * src/lib/negative-prices.ts has the method, docs/data-source-log.md the checks.
 */

import { pathToFileURL } from "node:url";
import { fetchOutput, outputOf, withOutput, type Output } from "../lib/entsoe-output.js";
import { fetchEntsoePrices } from "../lib/entsoe-prices.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { lowPriceRegion } from "../lib/negative-prices.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";

const CACHE_NAME = "sweden-low-prices";
const DAY_MS = 86_400_000;
const STALE_AFTER_DAYS = 3;
/** EUR/MWh. A price under it is low. */
const LOW_PRICE = 3;

interface PriceArea {
  id: string;
  /** ENTSO-E's code. */
  domain: string;
  /** What was lost at low prices in 2025, and in how many hours: 8,760 less those in the study's table 6. */
  counted: { lostGWh: number; hours: number };
  /** The volume in the study's words, to follow "which gives" in the note. */
  source: string;
}

const STUDY = "that a degree project with the grid operator found for";
export const AREAS: readonly PriceArea[] = [
  {
    id: "sweden-se1-wind",
    domain: "10Y1001A1001A44P",
    counted: { lostGWh: 586, hours: 2148 },
    source: `the 0.59 TWh ${STUDY} 2025`,
  },
  {
    id: "sweden-se2-wind",
    domain: "10Y1001A1001A45N",
    counted: { lostGWh: 1639, hours: 2626 },
    source: `the 1.64 TWh ${STUDY} 2025`,
  },
  {
    // SE3, whatever its id says.
    id: "sweden-north",
    domain: "10Y1001A1001A46L",
    counted: { lostGWh: 202, hours: 983 },
    source: `0.20 of the 0.31 TWh ${STUDY} SE3 and SE4 in 2025`,
  },
  {
    id: "sweden-south-wind",
    domain: "10Y1001A1001A47J",
    counted: { lostGWh: 103, hours: 920 },
    source: `0.10 of the 0.31 TWh ${STUDY} SE3 and SE4 in 2025`,
  },
];

export function buildArea(
  { id, counted, source }: PriceArea,
  price: ReadonlyMap<number, number>,
  output: Output | undefined,
  now: Date,
): RegionData {
  const perHourMWh = (counted.lostGWh * 1000) / counted.hours;
  const note =
    `The row counts ${perHourMWh.toFixed(0)} MWh of wind lost in such an hour, which gives ${source}. ` +
    "An estimate: no source gives the hours. Prices from ENTSO-E.";
  const cuts = { price, under: LOW_PRICE, lostMWh: () => perHourMWh, annualWasteTWh: counted.lostGWh / 1000 };
  return withOutput(lowPriceRegion(id, cuts, note, { now, staleAfterDays: STALE_AFTER_DAYS }), output);
}

/** The 30 days up to midnight UTC. An area whose prices do not come keeps its last good record. */
export async function loadSwedenLowPrices(now = new Date()): Promise<Record<string, RegionData>> {
  const endMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const lastGood = readLastGood(CACHE_NAME);
  return Object.fromEntries(await Promise.all(AREAS.map(async (area) => {
    const { id, domain } = area;
    try {
      const [price, output] = await Promise.all([
        fetchEntsoePrices(domain, endMs - 30 * DAY_MS, endMs),
        fetchOutput(id, { domain, psrTypes: ["B19"] }, outputOf(lastGood[id])),
      ]);
      return [id, buildArea(area, price, output, now)];
    } catch (err) {
      return [id, keepLastGood(CACHE_NAME, id, lastGood, `failed (${(err as Error).message})`, now)];
    }
  })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(CACHE_NAME, () => loadSwedenLowPrices(), { regionTier: "anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error(`${CACHE_NAME} loader failed`, err);
      process.exit(1);
    });
}
