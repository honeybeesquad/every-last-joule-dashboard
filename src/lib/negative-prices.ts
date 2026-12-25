import { thirtyDayWindow, timeOfDayAverageGW, totalTWh30d } from "./profile.js";
import type { RegionData } from "./types.js";
import { regionFromSeries } from "./waste-status.js";

/**
 * Wind and solar power that plants give up because the price is negative. Their
 * owners stop them, not a grid operator, so nobody publishes these cuts by the
 * hour. What is published is a volume for a half-year or a year. The rows built
 * here spread it over the hours it fell in: an hour with a negative day-ahead
 * price loses a fixed amount for every MWh that was generated in it, and any
 * other hour loses nothing.
 *
 * One amount for all negative prices is enough. In Germany, a loss that grows as
 * the price falls gives monthly sums within a fifth of this one's in the months
 * that hold most of the volume, and up to 40% lower in quiet winter months.
 */
export interface NegativePriceCuts {
  /** MWh generated, by the hour's start. */
  output: ReadonlyMap<number, number>;
  /** The day-ahead price in EUR/MWh, by the hour's start. */
  price: ReadonlyMap<number, number>;
  /** MWh lost for each MWh generated in an hour with a negative price. */
  lossPerMWh: number;
}

/** Whether a price is below zero. One just below it can come rounded to -0. */
export function isNegative(price: number): boolean {
  return price < 0 || Object.is(price, -0);
}

/**
 * A region's record for the 30 days up to the newest hour that has both an
 * output and a price. `note` says where the loss per MWh comes from.
 */
export function negativePriceRegion(
  regionId: string,
  { output, price, lossPerMWh }: NegativePriceCuts,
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
    if (!isNegative(price.get(Date.parse(point.utcTimestamp))!)) return { ...point, mw: 0 };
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
  };
}
