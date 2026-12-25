import { thirtyDayWindow, timeOfDayAverageGW, totalTWh30d } from "./profile.js";
import type { RegionData } from "./types.js";
import { regionFromSeries } from "./waste-status.js";

/**
 * Wind and solar power that plants give up because of the price. Their owners
 * stop them, not a grid operator, so nobody publishes these cuts by the hour.
 * What is published is a volume for a half-year or a year. The rows built here
 * spread it over the hours it fell in, which the day-ahead price tells.
 * docs/data-source-log.md has the checks.
 *
 * Where we read a country's output by the hour, an hour with a negative price
 * loses a fixed amount for every MWh that was generated in it (negativePriceRegion).
 * Elsewhere an hour with a low price loses an amount that does not depend on the
 * output (lowPriceRegion). Low is zero or below, and in Sweden under 3 EUR/MWh.
 */
export interface NegativePriceCuts {
  /** MWh generated, by the hour's start. */
  output: ReadonlyMap<number, number>;
  /** The day-ahead price in EUR/MWh, by the hour's start. */
  price: ReadonlyMap<number, number>;
  /** MWh lost for each MWh generated in an hour with a negative price. */
  lossPerMWh: number;
  /** TWh lost in the latest whole year that has been published. */
  annualWasteTWh: number;
}

/**
 * A region's record for the 30 days up to the newest hour that has both an
 * output and a price. `note` says where the loss per MWh comes from.
 */
export function negativePriceRegion(
  regionId: string,
  { output, price, lossPerMWh, annualWasteTWh }: NegativePriceCuts,
  note: string,
  { now, staleAfterDays }: { now: Date; staleAfterDays: number },
): RegionData {
  const generation = thirtyDayWindow(
    [...output.keys()]
      .filter((ms) => price.has(ms))
      .sort((a, b) => a - b)
      .map((ms) => ({ utcTimestamp: new Date(ms).toISOString(), mw: output.get(ms)! })),
    regionId,
  );
  let negativeHours = 0;
  const cuts = generation.map((point) => {
    if (price.get(Date.parse(point.utcTimestamp))! >= 0) return { ...point, mw: 0 };
    negativeHours += 1;
    return { ...point, mw: point.mw * lossPerMWh };
  });
  const found = negativeHours === 0
    ? "No hour of these 30 days had a negative price, so nothing was cut for that reason."
    : `${negativeHours} of the ${generation.length} hours had a negative price.`;
  return {
    ...regionFromSeries(regionId, cuts, `${found} ${note}`, { now, staleAfterDays }),
    generationProfile: timeOfDayAverageGW(generation),
    generationTotalTWh: totalTWh30d(generation),
    generationBasis: "anchor-implied",
    annualWasteTWh,
  };
}

export interface LowPriceCuts {
  /** The day-ahead price in EUR/MWh, by the hour's start. */
  price: ReadonlyMap<number, number>;
  /** A price under this many EUR/MWh is low. Without it, a price of zero or below is. */
  under?: number;
  /** MWh lost in an hour with a low price, given the hour's start. */
  lostMWh: (hourMs: number) => number;
  /** TWh lost in the latest whole year that has been published. */
  annualWasteTWh: number;
}

/**
 * A region's record for the 30 days up to the newest price. `note` says where the
 * loss per hour comes from. The record has no output: the caller adds it if it
 * has one.
 */
export function lowPriceRegion(
  regionId: string,
  { price, under, lostMWh, annualWasteTWh }: LowPriceCuts,
  note: string,
  { now, staleAfterDays }: { now: Date; staleAfterDays: number },
): RegionData {
  const hours = thirtyDayWindow(
    [...price.keys()].sort((a, b) => a - b).map((ms) => ({ utcTimestamp: new Date(ms).toISOString(), ms })),
    regionId,
  );
  const isLow = (ms: number) => (under === undefined ? price.get(ms)! <= 0 : price.get(ms)! < under);
  const lowPrice = under === undefined ? "a price of zero or below" : `a price under ${under} EUR/MWh`;
  const lowHours = hours.filter(({ ms }) => isLow(ms)).length;
  const cuts = hours.map(({ utcTimestamp, ms }) => ({ utcTimestamp, mw: isLow(ms) ? lostMWh(ms) : 0 }));
  const found = lowHours === 0
    ? `No hour of these 30 days had ${lowPrice}, so nothing was cut for that reason.`
    : `${lowHours} of the ${hours.length} hours had ${lowPrice}.`;
  return { ...regionFromSeries(regionId, cuts, `${found} ${note}`, { now, staleAfterDays }), annualWasteTWh };
}
