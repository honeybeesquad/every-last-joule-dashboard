/**
 * How much of the world's wind, solar, hydro and geothermal power the rows with a
 * loss figure stand for. The method page and docs/known-limitations.md have the
 * result, and tests/output-coverage.test.ts compares them with it.
 *
 * A figure stands for all the output that Ember has for its country and fuel. That
 * includes small plants and rooftop systems, though few grids count what those lose.
 * PARTS has the exceptions: countries whose rows with a figure leave out 10 TWh a year
 * or more, or most of the fleet.
 */

import { readFileSync } from "node:fs";

import { nationalOutput } from "../../src/lib/national-generation.js";
import { REGIONS } from "../../src/lib/regions.js";
import type { RegionKind } from "../../src/lib/types.js";
import { UNPUBLISHED_WASTE_IDS } from "../../src/lib/unpublished-waste.js";

type Fuel = Exclude<RegionKind, "mixed">;

/** The share of the country's output that the rows with a figure cover. */
const PARTS: Record<string, number> = {
  // The markets of California, Texas, the Plains (SPP), the Midwest (MISO), New York and New England, and Hawaii:
  // their states, with half of Illinois and Indiana and a quarter of New Mexico. Ember's output by state for 2025.
  // Then the fifteen grids of the western market with a figure: 46.9 TWh of wind and 36.2 of solar (Form EIA-930).
  "USA/wind": 0.88,
  "USA/solar": 0.66,
  // Alberta made 14.9 of Canada's 50.5 TWh in 2025 (Statistics Canada).
  "CAN/wind": 0.3,
  // Ontario Power Generation, about 35 TWh a year.
  "CAN/hydro": 0.1,
  // Northern Ireland. The rows for Great Britain show their output only.
  "GBR/solar": 0.02,
  // The nine provinces with a rate for their rivers. Ember's output by province for 2025.
  "CHN/hydro": 0.82,
  // The Argentine half of Salto Grande, about 4 TWh a year.
  "ARG/hydro": 0.17,
  // Ten farms on the grid, 1.19 TWh in the year to June 2025. The rest is mostly on roofs.
  "PAK/solar": 0.03,
  // The farm near Murmansk, 0.44 TWh in 2025.
  "RUS/wind": 0.11,
};

export interface OutputCoverage {
  /** Yearly output of all countries, in TWh. */
  worldTWh: number;
  /** The part of it that the rows with a loss figure stand for. */
  coveredTWh: number;
  /** The rest, by country, the largest first. */
  gaps: { country: string; twh: number }[];
}

const { countries } = JSON.parse(
  readFileSync(new URL("../../data/national-generation.json", import.meta.url), "utf-8"),
) as { countries: Record<string, unknown> };

/** "GBR/wind" and the like. The rows of several fuels that have a figure count wind and solar. */
const WITH_A_FIGURE = new Set(
  REGIONS.filter(({ id }) => !UNPUBLISHED_WASTE_IDS.has(id)).flatMap(({ country, kind }) =>
    (kind === "mixed" ? ["wind", "solar"] : [kind]).map((fuel) => `${country}/${fuel}`)),
);

export function outputCoverage(fuel: Fuel): OutputCoverage {
  const fleets = Object.keys(countries).map((country) => {
    const fleet = `${country}/${fuel}`;
    const twh = nationalOutput(country, fuel)?.twh ?? 0;
    return { country, twh, covered: WITH_A_FIGURE.has(fleet) ? twh * (PARTS[fleet] ?? 1) : 0 };
  });
  return {
    worldTWh: fleets.reduce((sum, { twh }) => sum + twh, 0),
    coveredTWh: fleets.reduce((sum, { covered }) => sum + covered, 0),
    gaps: fleets
      .map(({ country, twh, covered }) => ({ country, twh: twh - covered }))
      .filter(({ twh }) => twh > 0)
      .sort((a, b) => b.twh - a.twh),
  };
}
