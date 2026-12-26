/**
 * A year's output for the rows that have a loss and no series of the output: a
 * reader needs a measure to tell a large loss from a small one. It is the
 * country's output of the fuel, or the own figure of a state, province or
 * island. A loss can be of fewer plants than that: Argentina's and Uruguay's
 * hydro rows count one dam, Italy's only run-of-river plants, and Nepal's only
 * private ones. Grid markers, which have no loss, bring their output along
 * (tso-grid-markers.ts). docs/data-source-log.md, "Yearly output beside a loss",
 * has the sources.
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
  "chile-wind": {},
  colombia: {},
  cyprus: {},
  "cyprus-wind": {},
  "faroe-islands-wind": {},
  "finland-low-prices-wind": {},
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
  "south-korea-solar": {},
  "south-korea-wind": {},
  "spain-low-prices-solar": {},
  "spain-low-prices-wind": {},
  // Its loss is of both, though the row is drawn as wind.
  uruguay: { fuels: WIND_AND_SOLAR },
  "uruguay-hydro": {},
  zimbabwe: {},

  // NESO's metered output of the wind farms on the grid of Great Britain, all half hours of 2025.
  "gb-scotland-wind": part(25.16, 2025),
  "gb-england-wales-wind": part(43.53, 2025),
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
  "india-gujarat": part(61.5, 2025, WIND_AND_SOLAR),
  "india-maharashtra": part(18.1, 2025, WIND_AND_SOLAR),
  "india-rajasthan": part(64.3, 2025, WIND_AND_SOLAR),
  // Cabeólica's four wind farms, whose loss it is.
  "cabo-verde-wind": part(0.0892, 2025),
  // Hawaiian Electric: wind farms and large solar plants. Maui is the county, with Lanai and Molokai.
  "hawaii-oahu": part(0.905, 2025, WIND_AND_SOLAR),
  "hawaii-maui": part(0.306, 2025, WIND_AND_SOLAR),
  "hawaii-island": part(0.276, 2025, WIND_AND_SOLAR),
};

const REGION_BY_ID = new Map(REGIONS.map((region) => [region.id, region]));

/** The record with its row's yearly output, unless it has a series of the output or its row is none of these. */
export function withYearlyOutput(record: RegionData): RegionData {
  const fleet = FLEETS_WITH_LOSS[record.regionId];
  const region = REGION_BY_ID.get(record.regionId);
  if (!fleet || !region || record.generationTotalTWh !== undefined) return record;
  const annualGeneration = markerOutput(fleet, region);
  return annualGeneration ? { ...record, annualGeneration } : record;
}
