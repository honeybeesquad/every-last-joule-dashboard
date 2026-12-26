import { XMLParser } from "fast-xml-parser";
import { periodValues, requestEntsoe, resolutionMs } from "./entsoe.js";

/**
 * Day-ahead prices by price area, from ENTSO-E. Ember's file (ember-prices.ts) has one
 * price per country, and Sweden has four areas, Norway five and Italy seven.
 */

const HOUR_MS = 3_600_000;
/** The contract type of day-ahead prices, "daily". Intraday prices have A07. */
const DAY_AHEAD = "A01";
const asList = <T>(value: T | T[] | undefined): T[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

/**
 * EUR/MWh for each hour of an answer (document type A44), by the hour's start. Prices are
 * set for quarter-hours since October 2025: an hour has the mean of its four. An answer
 * without prices, which ENTSO-E sends with HTTP 200 too, gives an empty map.
 */
export function parseEntsoePrices(xml: string): Map<number, number> {
  const answer = new XMLParser({ ignoreAttributes: false, parseTagValue: true }).parse(xml).Publication_MarketDocument;
  const hours = new Map<number, { sum: number; count: number }>();
  for (const series of asList<any>(answer?.TimeSeries)) {
    if ((series["contract_MarketAgreement.type"] ?? DAY_AHEAD) !== DAY_AHEAD) continue;
    // An area with several auctions, like Germany, has a series for each. This reads the first.
    if (Number(series["classificationSequence_AttributeInstanceComponent.position"] ?? 1) !== 1) continue;
    const currency = series["currency_Unit.name"];
    if (currency !== undefined && currency !== "EUR") throw new Error(`prices in ${currency}, not EUR`);
    for (const period of asList<any>(series.Period)) {
      const startMs = Date.parse(period.timeInterval?.start);
      for (const { position, value } of periodValues(period, series.curveType, "price.amount")) {
        const ms = startMs + (position - 1) * resolutionMs(period.resolution);
        const hourMs = Math.floor(ms / HOUR_MS) * HOUR_MS;
        const hour = hours.get(hourMs) ?? { sum: 0, count: 0 };
        hours.set(hourMs, { sum: hour.sum + value, count: hour.count + 1 });
      }
    }
  }
  return new Map([...hours].sort(([a], [b]) => a - b).map(([ms, { sum, count }]) => [ms, sum / count]));
}

/** The price of each hour that starts in [startMs, endMs). `area` is the price area's code at ENTSO-E. */
export async function fetchEntsoePrices(area: string, startMs: number, endMs: number): Promise<Map<number, number>> {
  const query = { documentType: "A44", "contract_MarketAgreement.type": DAY_AHEAD, in_Domain: area, out_Domain: area };
  // ENTSO-E answers with whole days in local time, so with more than was asked for.
  const prices = parseEntsoePrices(await requestEntsoe(query, new Date(startMs), new Date(endMs)));
  return new Map([...prices].filter(([ms]) => ms >= startMs && ms < endMs));
}
