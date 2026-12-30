/**
 * A year's output for the rows of a loader that has no series of it. Beside a
 * loss it gives a measure, to tell a large one from a small one. On a row without
 * a loss it is all there is to show. It is the country's output of the fuel, or
 * the own figure of a state, province, grid or island. A loss can be of fewer
 * plants than that: Argentina's and Uruguay's hydro rows count one dam, Italy's
 * only run-of-river plants, and Nepal's only private ones. Grid markers bring
 * their output along (tso-grid-markers.ts). docs/data-source-log.md, "Yearly
 * output beside a loss" and "Yearly output without a loss", has the sources.
 *
 * The region page loader runs under plain Node, so the imports name `.ts` files.
 */
import { markerOutput } from "./national-generation.ts";
import { REGIONS } from "./regions.ts";
import type { TsoGridMarker } from "./tso-grid-markers.ts";
import type { RegionData } from "./types.ts";

/** Whose output it is. An empty one is the country's, of the row's own fuel. */
export type Fleet = Pick<TsoGridMarker, "fuels" | "annualGeneration">;

const WIND_AND_SOLAR = ["wind", "solar"] as const;

/** The own figure of a part of a country. */
const part = (twh: number, year: number, fuels?: Fleet["fuels"]): Fleet =>
  ({ annualGeneration: { twh, year, partOfCountry: true, ...(fuels && { fuels }) } });

export const FLEETS_WITH_LOSS: Readonly<Record<string, Fleet>> = {
  "argentina-hydro": {},
  atacama: {},
  "atacama-hydro": {},
  "austria-low-prices-solar": {},
  "chile-wind": {},
  colombia: {},
  cyprus: {},
  "cyprus-wind": {},
  "faroe-islands-wind": {},
  "finland-low-prices-wind": {},
  "gb-low-prices-wind": {},
  georgia: {},
  // Its loss is of both, though the row is drawn as solar.
  honduras: { fuels: WIND_AND_SOLAR },
  iceland: {},
  "ireland-republic-solar": {},
  "ireland-republic-wind": {},
  "italy-hydro": {},
  kenya: {},
  "kenya-wind": {},
  nepal: {},
  "netherlands-solar": {},
  "new-caledonia": {},
  "pakistan-solar": {},
  "pakistan-wind": {},
  "poland-low-prices-solar": {},
  "south-korea-solar": {},
  "south-korea-wind": {},
  "spain-low-prices-solar": {},
  "spain-low-prices-wind": {},
  uruguay: {},
  "uruguay-hydro": {},
  "uruguay-solar": {},
  zimbabwe: {},

  // NESO's metered output of the wind farms on the grid of Great Britain, all half hours of 2025.
  "gb-scotland-wind": part(25.16, 2025),
  "gb-england-wales-wind": part(43.53, 2025),
  // 23 of Orkney's wind turbines, by the report that has their loss.
  "orkney-wind": part(0.0683, 2019),
  // Department for the Economy: 72% and 6% of the 4,073 GWh of renewable output.
  "northern-ireland-wind": part(2.9, 2025),
  "northern-ireland-solar": part(0.24, 2025),
  // Annual market statistics of the grid operator, AESO.
  "alberta-wind": part(14.39, 2025),
  "alberta-solar": part(3.46, 2025),
  // Ontario Energy Board: all water power of the province.
  "ontario-hydro": part(38.1, 2025),
  // Ember, by province: pumped storage is in it.
  sichuan: part(382.8, 2025),
  // Ember, by state.
  "india-andhra-pradesh": part(17.1, 2025, WIND_AND_SOLAR),
  "india-gujarat": part(61.5, 2025, WIND_AND_SOLAR),
  "india-karnataka": part(35.1, 2025, WIND_AND_SOLAR),
  "india-madhya-pradesh": part(13.1, 2025, WIND_AND_SOLAR),
  "india-maharashtra": part(18.1, 2025, WIND_AND_SOLAR),
  "india-rajasthan": part(64.3, 2025, WIND_AND_SOLAR),
  "india-tamil-nadu": part(42.7, 2025, WIND_AND_SOLAR),
  "india-telangana": part(7.3, 2025, WIND_AND_SOLAR),
  // Cabeólica's four wind farms, whose loss it is.
  "cabo-verde-wind": part(0.0892, 2025),
  "russia-murmansk-wind": part(0.443, 2025),
  // Hawaiian Electric: wind farms and large solar plants. Maui is the county, with Lanai and Molokai.
  "hawaii-oahu": part(0.905, 2025, WIND_AND_SOLAR),
  "hawaii-maui": part(0.306, 2025, WIND_AND_SOLAR),
  "hawaii-island": part(0.276, 2025, WIND_AND_SOLAR),
};

/** Rows without a loss, whose feed does not answer or has nothing for the fuel. */
export const FLEETS_WITHOUT_FEED: Readonly<Record<string, Fleet>> = {
  "dominican-republic-wind": {},
  israel: {},
  jordan: {},
  "kosovo-solar": {},
  "kosovo-wind": {},
  malta: {},
  "montenegro-solar": {},
  // Until its loader has seven whole days of hours (nicaragua.json.ts).
  nicaragua: {},
  vietnam: {},

  // The only plant of 1 MW or more, in the EIA's yearly record of power plants (Form EIA-923).
  "aeci-solar": part(0.003, 2025),
  "epe-wind": part(0.115, 2025),
};

/** Whose yearly output a row shows, for the rows that are not grid markers. */
export const yearlyFleet = (id: string): Fleet | undefined => FLEETS_WITH_LOSS[id] ?? FLEETS_WITHOUT_FEED[id];

const REGION_BY_ID = new Map(REGIONS.map((region) => [region.id, region]));

/** The record with its row's yearly output, unless it has a series of the output or its row is none of these. */
export function withYearlyOutput(record: RegionData): RegionData {
  const fleet = yearlyFleet(record.regionId);
  const region = REGION_BY_ID.get(record.regionId);
  // Without a loss, a record says with 24 zeros that it has no output (`unpublishedEmptyRegion`).
  if (!fleet || !region || record.generationTotalTWh) return record;
  const annualGeneration = markerOutput(fleet, region);
  return annualGeneration ? { ...record, annualGeneration } : record;
}
