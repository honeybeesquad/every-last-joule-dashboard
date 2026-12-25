/**
 * Wind and solar power that plants in five countries did not make because the
 * price was zero or below. The volumes are published counts:
 *
 * - Spain: 7.19 TWh in 2025 that was offered and found no buyer, by the association
 *   APPA ("Estudio del Impacto Macroeconómico de las Energías Renovables 2025",
 *   chart 8.3). 2.27 of it is wind: the association AEE counts 9.2 TWh of lost wind,
 *   and the grid operator cut 6.93 of that, which is in spain-esios.json.ts.
 * - The Netherlands: 5.5 PJ (1.53 TWh) in the first half of 2026 and 4.7 TWh in 2025,
 *   by Energieopwek.nl: what plants could have made less what they made. That has
 *   every kind of cut in it, so the country needs no other row. 59% is solar, the
 *   share that Martien Visser gave for 2024 (energiepodium.nl).
 * - Finland, Switzerland and Hungary: what was offered at a price below zero and not
 *   sold, by Montel. It does not say which plants. Finland's goes to wind, because
 *   its solar is small, and the other two's to solar, because no such hour was at night.
 *
 * Nobody publishes the hours, so the rows are an estimate: every hour with a
 * day-ahead price of zero or below loses the amount that gives the published volume.
 * Wind loses the same in each of them, and solar goes by the height of the sun.
 * src/lib/negative-prices.ts has the method, docs/data-source-log.md the checks.
 */

import { pathToFileURL } from "node:url";
import { fetchEmberPrices } from "../lib/ember-prices.js";
import { fetchEntsoeZone, inferFromPsrType } from "../lib/entsoe.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { lowPriceRegion } from "../lib/negative-prices.js";
import { withFallback } from "../lib/resilient.js";
import { sunShare } from "../lib/typical-profiles.js";
import type { RegionData } from "../lib/types.js";

const CACHE_NAME = "europe-low-prices";
const DAY_MS = 86_400_000;
/** Prices are renewed every morning, so the newest one here is up to a day and a half old. */
const STALE_AFTER_DAYS = 3;

interface LowPriceRow {
  id: string;
  /** Ember's name for the country. */
  country: string;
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
  entsoe?: { domain: string; psrTypes: readonly string[] };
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
];

/** Output over 30 days, up to the day `upTo`: the average day in GW, and TWh in all. */
interface Output {
  profile: number[];
  totalTWh: number;
  upTo: string;
}

export function buildLowPriceRow(
  row: LowPriceRow,
  price: ReadonlyMap<number, number>,
  output: Output | undefined,
  now: Date,
): RegionData {
  const { id, noonUtc, counted, annualWasteTWh, source } = row;
  const perHourMWh = (counted.lostGWh * 1000) / counted.hours;
  const lostMWh = (hourMs: number) =>
    noonUtc === undefined ? perHourMWh : perHourMWh * sunShare(new Date(hourMs).getUTCHours(), noonUtc);
  const amount = `${(perHourMWh / 1000).toPrecision(2)} GWh`;
  const rule = noonUtc === undefined
    ? `${amount} of wind lost in such an hour`
    : `up to ${amount} of solar lost in such an hour, by the height of the sun`;
  const note = `The row counts ${rule}, which gives ${source} An estimate: no source gives the hours. Prices from Ember.`;
  const record = lowPriceRegion(id, { price, lostMWh, annualWasteTWh }, note, { now, staleAfterDays: STALE_AFTER_DAYS });
  if (!output) return record;
  return {
    ...record,
    sourceNote: `${record.sourceNote} Output from ENTSO-E, up to ${output.upTo}.`,
    generationProfile: output.profile,
    generationTotalTWh: output.totalTWh,
    generationBasis: "anchor-implied",
  };
}

/** The output that a record of an earlier build has, with the day from its note. */
function outputOf(record: RegionData | undefined): Output | undefined {
  const upTo = /Output from ENTSO-E, up to (\S+)\./.exec(record?.sourceNote ?? "")?.[1];
  if (!record?.generationProfile || record.generationTotalTWh === undefined || !upTo) return undefined;
  return { profile: record.generationProfile, totalTWh: record.generationTotalTWh, upTo };
}

/**
 * The output of the 30 days up to now. ENTSO-E leaves many builds without an
 * answer. The cuts do not depend on it, so such a build keeps the `earlier` output.
 */
async function fetchOutput({ id, entsoe }: LowPriceRow, earlier: Output | undefined): Promise<Output | undefined> {
  if (!entsoe) return undefined;
  try {
    const { generationProfile, generationTotalTWh, lastUpdated } = await fetchEntsoeZone({
      id,
      domain: entsoe.domain,
      technologies: entsoe.psrTypes.map((psrType) => ({ psrType, fuel: inferFromPsrType(psrType), rate: 0 })),
      sourceNote: "",
      wasteStatus: "unpublished",
    });
    return { profile: generationProfile!, totalTWh: generationTotalTWh!, upTo: lastUpdated.slice(0, 10) };
  } catch (err) {
    console.warn(`[${CACHE_NAME}] ${(err as Error).message}; keeping the output of an earlier build`);
    return earlier;
  }
}

/**
 * The 30 days up to yesterday's last price. Ember lacks days now and then: a row
 * with too few prices keeps its last good record, and the other countries are fresh.
 */
export async function loadEuropeLowPrices(now = new Date()): Promise<Record<string, RegionData>> {
  const endMs = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const lastGood = readLastGood(CACHE_NAME);
  const [prices, outputs] = await Promise.all([
    // A day more than the window: the file ends with the local day, an hour or two before midnight UTC.
    fetchEmberPrices([...new Set(ROWS.map((row) => row.country))], endMs - 31 * DAY_MS, endMs),
    Promise.all(ROWS.map((row) => fetchOutput(row, outputOf(lastGood[row.id])))),
  ]);
  return Object.fromEntries(ROWS.map((row, i) => {
    try {
      return [row.id, buildLowPriceRow(row, prices.get(row.country)!, outputs[i], now)];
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
