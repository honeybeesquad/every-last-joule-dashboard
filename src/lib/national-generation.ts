import { readFileSync } from "node:fs";
import type { TsoGridMarker } from "./tso-grid-markers.js";
import type { AnnualGeneration, Region, RegionKind } from "./types.js";

/** The table's name for a region's fuel. Its "other renewables" are geothermal, tide and wave. */
const COLUMN = { solar: "solar", wind: "wind", hydro: "hydro", geo: "otherRenewables" } as const;

type Column = (typeof COLUMN)[keyof typeof COLUMN];

const { countries } = JSON.parse(
  readFileSync(new URL("../../data/national-generation.json", import.meta.url), "utf-8"),
) as { countries: Record<string, Partial<Record<Column, AnnualGeneration | null>>> };

/**
 * A country's output of one fuel in the latest year on record, up to 2025
 * (Ember, yearly electricity data). Undefined when there is none: a recorded
 * zero often means "not reported", so it does not count either.
 */
export function nationalOutput(country: string, kind: RegionKind): AnnualGeneration | undefined {
  const output = kind === "mixed" ? undefined : countries[country]?.[COLUMN[kind]];
  return output && output.twh > 0 ? { twh: output.twh, year: output.year } : undefined;
}

/**
 * The yearly output that a grid marker shows, or one of the rows with a loss in
 * yearly-output.ts. A marker for a part of a country's fleet shows none, unless
 * it has a figure of its own, which is of the marker's fuels where it names no
 * others. A row for several fuels shows their sum, if all of them are on record
 * for the same year.
 */
export function markerOutput(
  marker: Pick<TsoGridMarker, "fuels" | "partOfCountry" | "annualGeneration">,
  region: Region,
): AnnualGeneration | undefined {
  if (marker.partOfCountry) return undefined;
  const own = marker.annualGeneration;
  if (own) return own.fuels || !marker.fuels ? own : { ...own, fuels: marker.fuels };
  const outputs = (marker.fuels ?? [region.kind]).map((fuel) => nationalOutput(region.country, fuel));
  const year = outputs[0]?.year;
  if (year === undefined || outputs.some((output) => output?.year !== year)) return undefined;
  const twh = outputs.reduce((sum, output) => sum + (output?.twh ?? 0), 0);
  return { twh: Number(twh.toFixed(3)), year, ...fuels };
}
