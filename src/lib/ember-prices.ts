import { parseDelimitedRows } from "./csv.js";
import { fetchBytes } from "./fetch.js";
import { unzipFiles } from "./unzip.js";

/**
 * Hourly day-ahead prices of 34 European countries, which Ember takes from
 * ENTSO-E. One file, 43 MB, renewed every morning at about 09:15 UTC with the
 * prices up to the end of that day (Great Britain's come two days late,
 * Moldova's a week). Licence: CC BY 4.0, "Ember".
 *
 * Germany's and Austria's have been wrong since October 2025: smard.ts has
 * Germany's.
 */
const PRICES_URL =
  "https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/price/outputs/european_wholesale_electricity_price_data_hourly.zip";

/**
 * EUR/MWh for each hour that starts in [startMs, endMs), by country and by the
 * hour's start. `countries` are Ember's names. Hours without a price are left out,
 * so a country that the file does not have comes without any.
 */
export async function fetchEmberPrices(
  countries: readonly string[],
  startMs: number,
  endMs: number,
): Promise<Map<string, Map<number, number>>> {
  const files = unzipFiles(
    await fetchBytes(PRICES_URL, { timeoutMs: 60_000 }),
    (name) => countries.some((country) => name === `${country}.csv`),
  );
  if (files.size === 0) throw new Error(`Ember's price file has none of ${countries.join(", ")}`);
  return new Map(countries.map((country) => {
    const csv = files.get(`${country}.csv`);
    if (!csv) console.warn(`Ember's price file has no ${country}.csv`);
    const prices = new Map<number, number>();
    for (const row of parseDelimitedRows(csv?.toString("utf8") ?? "")) {
      const ms = Date.parse(`${row["Datetime (UTC)"].replace(" ", "T")}Z`);
      const price = Number.parseFloat(row["Price (EUR/MWhe)"]);
      if (ms >= startMs && ms < endMs && Number.isFinite(price)) prices.set(ms, price);
    }
    return [country, prices];
  }));
}
