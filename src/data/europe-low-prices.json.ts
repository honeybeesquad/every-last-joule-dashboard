/**
 * Wind and solar power that plants in eight countries did not make because the
 * price was zero or below. The volumes are published counts:
 *
 * - Spain: 7.19 TWh in 2025 that was offered and found no buyer, by the association
 *   APPA ("Estudio del Impacto Macroeconómico de las Energías Renovables 2025",
 *   chart 8.3). 2.27 of it is wind: the association AEE counts 9.2 TWh of lost wind,
 *   and the grid operator turned down 6.93 of that. What it cut for the grid is in
 *   spain-grid-cuts.json.ts.
 * - The Netherlands: 5.5 PJ (1.53 TWh) in the first half of 2026 and 4.7 TWh in 2025,
 *   by Energieopwek.nl: what plants could have made less what they made. That has
 *   every kind of cut in it, so the country needs no other row. 59% is solar, the
 *   share that Martien Visser gave for 2024 (energiepodium.nl).
 * - Finland, Switzerland, Hungary, Great Britain, Poland and Austria: what was offered
 *   at a price below zero and not sold, by Montel. It does not say which plants.
 *   Finland's goes to wind, because its solar is small, and Great Britain's too, where
 *   wind made three quarters of the wind and solar output of these hours. The others'
 *   go to solar, because next to no such hour was at night.
 *
 * Nobody publishes the hours, so the rows are an estimate: every hour with a
 * day-ahead price of zero or below loses the amount that gives the published volume.
 * Wind loses the same in each of them, and solar goes by the height of the sun.
 * src/lib/negative-prices.ts has the method, docs/data-source-log.md the checks.
 */

import { pathToFileURL } from "node:url";
import { fetchEmberPrices } from "../lib/ember-prices.js";
import { fetchOutput, outputOf, withOutput, type EntsoeOutputSource, type Output } from "../lib/entsoe-output.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { lowPriceRegion } from "../lib/negative-prices.js";
import { withFallback } from "../lib/resilient.js";
import { fetchSmardHourly, SMARD_PRICES } from "../lib/smard.js";
import { sunShare } from "../lib/typical-profiles.js";
import type { RegionData } from "../lib/types.js";

const CACHE_NAME = "europe-low-prices";
const DAY_MS = 86_400_000;
/** The 30 days, and some more: Ember has Great Britain's prices two or three days late. */
const REQUEST_DAYS = 36;
/** Prices are renewed every morning, so the newest one here is up to a day and a half old. */
const STALE_AFTER_DAYS = 3;

interface LowPriceRow {
  id: string;
  /** Ember's name for the country. */
  country: string;
  /** SMARD's number for the country's prices, where Ember's are wrong. */
  smardPrices?: number;
  /** For prices that come later than the others'. */
  staleAfterDays?: number;
  /** For solar: the UTC hour at which the sun is highest in the middle of the country. */
  noonUtc?: number;
  /**
   * GWh lost in the latest period that was counted, and the hours of it with a price
   * of zero or below. For solar the hours are weighted by the height of the sun.
   * scripts/calibration/low-price-hours.ts works them out: renew the two together.
   */
  counted: { lostGWh: number; hours: number };
  /** TWh lost in 2025, the latest whole year. */
  annualWasteTWh: number;
  /** What the count is, to follow "which gives" in the note. */
  source: string;
  /** Where ENTSO-E has the output. Most Dutch solar is missing there, so that row has none. */
  entsoe?: EntsoeOutputSource;
}

export const ROWS: readonly LowPriceRow[] = [
  {
    id: "spain-low-prices-wind",
    country: "Spain",
    counted: { lostGWh: 2270, hours: 800 },
    annualWasteTWh: 2.27,
    source: "2.27 TWh for 2025: the lost wind that the association AEE counts, less the grid operator's cuts.",
  },
  {
    id: "spain-low-prices-solar",
    country: "Spain",
    noonUtc: 12.25,
    counted: { lostGWh: 4920, hours: 578.1 },
    annualWasteTWh: 4.92,
    source: "4.92 TWh for 2025: the 7.19 TWh that the association APPA counts as unsold, less the wind.",
  },
  {
    id: "netherlands-wind",
    country: "Netherlands",
    counted: { lostGWh: 626, hours: 259 },
    annualWasteTWh: 1.93,
    source: "0.63 TWh for the first half of 2026: 41% of the 5.5 PJ of wind and solar that Energieopwek.nl counts.",
    entsoe: { domain: "10YNL----------L", psrTypes: ["B18", "B19"] },
  },
  {
    id: "netherlands-solar",
    country: "Netherlands",
    noonUtc: 11.65,
    counted: { lostGWh: 901, hours: 202.4 },
    annualWasteTWh: 2.77,
    source: "0.90 TWh for the first half of 2026: 59% of the 5.5 PJ of wind and solar that Energieopwek.nl counts.",
  },
  {
    id: "finland-low-prices-wind",
    country: "Finland",
    counted: { lostGWh: 23, hours: 49 },
    annualWasteTWh: 0.297,
    source: "the 23 GWh that Montel counts for the first half of 2026.",
  },
  {
    id: "switzerland",
    country: "Switzerland",
    noonUtc: 11.47,
    counted: { lostGWh: 50, hours: 146.5 },
    annualWasteTWh: 0.173,
    source: "the 50 GWh that Montel counts for the first half of 2026. Montel does not name the plants.",
    entsoe: { domain: "10YCH-SWISSGRIDZ", psrTypes: ["B16"] },
  },
  {
    id: "hungary-solar",
    country: "Hungary",
    noonUtc: 10.7,
    counted: { lostGWh: 54, hours: 273.7 },
    annualWasteTWh: 0.054,
    source: "the 54 GWh that Montel counts for 2025. Montel does not name the plants.",
    entsoe: { domain: "10YHU-MAVIR----U", psrTypes: ["B16"] },
  },
  // Montel's volumes for 2025 and for the first half of 2026 together, since the loss per
  // hour was not the same in both. Austria's 2026 hours are Montel's own count.
  {
    id: "gb-low-prices-wind",
    country: "United Kingdom",
    staleAfterDays: 5,
    counted: { lostGWh: 133, hours: 222 },
    annualWasteTWh: 0.093,
    source: "the 133 GWh that Montel counts from January 2025 to June 2026. Montel does not name the plants.",
  },
  {
    id: "poland-low-prices-solar",
    country: "Poland",
    noonUtc: 10.7,
    counted: { lostGWh: 116, hours: 471.2 },
    annualWasteTWh: 0.071,
    source: "the 116 GWh that Montel counts from January 2025 to June 2026. Montel does not name the plants.",
  },
  {
    id: "austria-low-prices-solar",
    country: "Austria",
    smardPrices: SMARD_PRICES.austria,
    noonUtc: 11,
    counted: { lostGWh: 99, hours: 537.9 },
    annualWasteTWh: 0.035,
    source: "the 99 GWh that Montel counts from January 2025 to June 2026. Montel does not name the plants.",
  },
];

export function buildLowPriceRow(
  row: LowPriceRow,
  price: ReadonlyMap<number, number>,
  output: Output | undefined,
  now: Date,
): RegionData {
  const { id, noonUtc, counted, annualWasteTWh, source, smardPrices, staleAfterDays = STALE_AFTER_DAYS } = row;
  const perHourMWh = (counted.lostGWh * 1000) / counted.hours;
  const lostMWh = (hourMs: number) =>
    noonUtc === undefined ? perHourMWh : perHourMWh * sunShare(new Date(hourMs).getUTCHours(), noonUtc);
  const amount = `${(perHourMWh / 1000).toPrecision(2)} GWh`;
  const rule = noonUtc === undefined
    ? `${amount} of wind lost in such an hour`
    : `up to ${amount} of solar lost in such an hour, by the height of the sun`;
  const pricesFrom = smardPrices === undefined ? "Ember" : "SMARD";
  const note = `The row counts ${rule}, which gives ${source} An estimate: no source gives the hours. Prices from ${pricesFrom}.`;
  const record = lowPriceRegion(id, { price, lostMWh, annualWasteTWh }, note, { now, staleAfterDays });
  return withOutput(record, output);
}

/** SMARD's prices for one row. Without an answer there are none, and only that row does without fresh ones. */
async function smardPricesOf(id: string, series: number, startMs: number, endMs: number): Promise<Map<number, number>> {
  try {
    return await fetchSmardHourly(series, "DE", startMs, endMs);
  } catch (err) {
    console.warn(`[${CACHE_NAME}] ${id}: no prices from SMARD (${(err as Error).message})`);
    return new Map();
  }
}

/**
 * The 30 days up to yesterday's last price. Ember lacks days now and then: a row
 * with too few prices keeps its last good record, and the other countries are fresh.
 */
export async function loadEuropeLowPrices(now = new Date()): Promise<Record<string, RegionData>> {
  const endMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const startMs = endMs - REQUEST_DAYS * DAY_MS;
  const lastGood = readLastGood(CACHE_NAME);
  const emberRows = ROWS.filter((row) => row.smardPrices === undefined);
  const ember = fetchEmberPrices([...new Set(emberRows.map((row) => row.country))], startMs, endMs);
  const [prices, outputs] = await Promise.all([
    Promise.all(ROWS.map((row) => (row.smardPrices === undefined
      ? ember.then((byCountry) => byCountry.get(row.country)!)
      : smardPricesOf(row.id, row.smardPrices, startMs, endMs)))),
    Promise.all(ROWS.map((row) => fetchOutput(row.id, row.entsoe, outputOf(lastGood[row.id])))),
  ]);
  return Object.fromEntries(ROWS.map((row, i) => {
    try {
      return [row.id, buildLowPriceRow(row, prices[i], outputs[i], now)];
    } catch (err) {
      return [row.id, keepLastGood(CACHE_NAME, row.id, lastGood, `failed (${(err as Error).message})`, now)];
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback(CACHE_NAME, () => loadEuropeLowPrices(), { regionTier: "anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error(`${CACHE_NAME} loader failed`, err);
      process.exit(1);
    });
}
