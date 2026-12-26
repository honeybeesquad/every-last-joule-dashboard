#!/usr/bin/env tsx
/**
 * What every country and territory makes a year from sun, wind, water and heat,
 * from Ember's yearly electricity data (CC BY 4.0). Writes
 * data/national-generation.json, which three things read:
 *
 *   src/lib/national-generation.ts: the yearly output that a row without a
 *   waste figure shows;
 *   tests/data/national-fleets.test.ts: every country that makes such power has
 *   a row, and so has every large fleet;
 *   tests/data/statics-anchor-vs-generation.test.ts: a modelled waste anchor
 *   cannot claim more curtailment than the country generated from that fuel.
 *
 * Per fuel, the value is the latest year up to MAX_YEAR that has one. A zero
 * that follows non-zero years counts as missing, and the latest non-zero value
 * is used instead: such a zero is usually a break in the series, not a shutdown.
 * Treating it as a gap can only make the checks more lenient.
 *
 * Ember's solar includes its estimates of small systems, so in many countries it
 * is far above what the grid operator counts.
 *
 * Usage: npx tsx scripts/research/national-generation.ts
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseCsvLine } from "../../src/lib/csv.js";
import { REGIONS } from "../../src/lib/regions.js";

const EMBER_URL =
  "https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_generation_yearly_global.csv";
const MAX_YEAR = 2025;
const SOURCES = {
  solar: "Solar",
  wind: "Wind",
  hydro: "Hydro",
  otherRenewables: "Other renewables",
  bioenergy: "Bioenergy",
} as const;
type Fuel = keyof typeof SOURCES;
const FUELS = Object.keys(SOURCES) as Fuel[];

/**
 * Figures that cannot be right, by country and fuel, from which year on. Kuwait
 * has 10 MW of wind in the same file, which can make 0.09 TWh a year at most.
 */
const IMPOSSIBLE_SINCE: Record<string, number> = { "KWT/wind": 2022 };

export interface FuelValue {
  twh: number;
  year: number;
}

export type CountryGeneration = Record<Fuel, FuelValue | null>;

/** Latest usable value per fuel from one country's { year → TWh or null } series. */
export function pickValue(series: Map<number, number | null>, maxYear = MAX_YEAR): FuelValue | null {
  const years = [...series.keys()].filter((y) => y <= maxYear).sort((a, b) => a - b);
  let latest: FuelValue | null = null;
  let latestNonZero: FuelValue | null = null;
  for (const year of years) {
    const twh = series.get(year);
    if (twh == null) continue;
    latest = { twh, year };
    if (twh > 0) latestNonZero = { twh, year };
  }
  if (latest && latest.twh === 0 && latestNonZero) return latestNonZero;
  return latest;
}

/** Ember's file as one entry for each country and territory, by its ISO code. Its regions of the world have none. */
export function countriesFrom(csv: string, maxYear = MAX_YEAR): Record<string, CountryGeneration> {
  const lines = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const header = parseCsvLine(lines[0]);
  const [code, year, source, twh] = ["ISO 3 code", "Year", "Electricity source", "Generation (TWh)"].map((name) => {
    const column = header.indexOf(name);
    if (column < 0) throw new Error(`Ember's file has no column ${name}`);
    return column;
  });
  const fuelOf = new Map<string, Fuel>(FUELS.map((fuel) => [SOURCES[fuel], fuel]));
  const series = new Map<string, Map<Fuel, Map<number, number | null>>>();
  for (const line of lines.slice(1)) {
    const cells = parseCsvLine(line);
    const fuel = fuelOf.get(cells[source]);
    const country = cells[code];
    if (!fuel || !country) continue;
    const at = Number(cells[year]);
    if (at >= (IMPOSSIBLE_SINCE[`${country}/${fuel}`] ?? Infinity)) continue;
    if (!series.has(country)) series.set(country, new Map(FUELS.map((name) => [name, new Map()])));
    series.get(country)!.get(fuel)!.set(at, cells[twh] === "" ? null : Number(cells[twh]));
  }
  return Object.fromEntries(
    [...series].sort(([a], [b]) => a.localeCompare(b)).map(([country, fuels]) => [
      country,
      Object.fromEntries(FUELS.map((fuel) => [fuel, pickValue(fuels.get(fuel)!, maxYear)])) as CountryGeneration,
    ]),
  );
}

async function main(): Promise<void> {
  const res = await fetch(EMBER_URL);
  if (!res.ok) throw new Error(`Ember's file: HTTP ${res.status}`);
  const countries = countriesFrom(await res.text());
  const missing = [...new Set(REGIONS.map((r) => r.country))].filter((c) => !countries[c]).sort();
  const meta = {
    source: "Ember, yearly electricity data (CC BY 4.0)",
    url: EMBER_URL,
    released: res.headers.get("last-modified") && new Date(res.headers.get("last-modified")!).toISOString().slice(0, 10),
    fetched: new Date().toISOString().slice(0, 10),
    unit: "TWh",
    rule: `Per fuel, the latest year up to ${MAX_YEAR} with a value; a zero after non-zero years is treated as a gap and the latest non-zero value is used.`,
    leftOut: Object.entries(IMPOSSIBLE_SINCE).map(([fleet, year]) => `${fleet} since ${year}`),
    countriesWithoutData: missing,
  };
  const path = join(process.cwd(), "data", "national-generation.json");
  // One country per line, so a refresh reviews as a line diff per country.
  const head = JSON.stringify(meta, null, 2).replace(/\n}$/, ",\n");
  const rows = Object.entries(countries).map(([code, fuels]) => `    ${JSON.stringify(code)}: ${JSON.stringify(fuels)}`);
  writeFileSync(path, `${head}  "countries": {\n${rows.join(",\n")}\n  }\n}\n`);
  console.log(`wrote ${path}: ${rows.length} countries and territories; none for ${missing.length} of the site's (${missing.join(", ")})`);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
