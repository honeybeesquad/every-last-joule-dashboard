#!/usr/bin/env tsx
/**
 * Puts together data/historical/counted-by-year.csv: the wind, solar and water
 * power that grid operators, regulators and market monitors counted as lost, by
 * grid and calendar year. The history page draws it.
 *
 * Nothing here is estimated. A figure comes from one of three places:
 *
 * - the files of NESO, REE, PSE and AEMO, added up by operator-calendar-year.ts;
 * - ONS's files for Brazil and CEN's for Chile, added up by
 *   brazil-ons-calendar-year.mjs, brazil-ons-hydro-spill.ts and
 *   chile-cen-annual-floor.ts;
 * - a total for the year that an official body printed, typed with its page into
 *   docs/research/2026-12-26-published-volumes-by-year.csv.
 *
 * What each grid counts, and why others are missing:
 * docs/methodology/counted-by-year.md.
 *
 * Usage: npx tsx scripts/research/counted-by-year.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { CountedEnergy } from "../../src/lib/counted-by-year.js";
import { parseDelimitedRows } from "../../src/lib/csv.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = "data/historical/counted-by-year.csv";
const RESEARCH = "docs/research/";
const STAMP = "2026-12-26";
const PRINTED = `${RESEARCH}${STAMP}-published-volumes-by-year.csv`;
const BRAZIL_WIND = (year: number) => `${RESEARCH}2026-12-30-brazil-ons-calendar-year-${year}.csv`;
const BRAZIL_SPILL = `${RESEARCH}2026-12-24-brazil-ons-usable-hydro-spill.csv`;
const CHILE_2025 = `${RESEARCH}2026-05-08-chile-cen-annual-floor-2025.csv`;
const FIRST_YEAR = 2020;
const LAST_YEAR = 2025;
const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

interface System {
  name: string;
  energy: CountedEnergy;
  /** What the count takes in, and what it leaves out. */
  counts: string;
}

/** In the order of the file: the largest loss of 2025 first, in each of the page's three groups. */
const SYSTEMS: Record<string, System> = {
  "great-britain": {
    name: "Great Britain",
    energy: "wind",
    counts: "Wind farms that the grid operator paid to make less. Not the cuts of the local networks, nor stops at negative prices.",
  },
  germany: {
    name: "Germany",
    energy: "renewables",
    counts: "Output turned down for limits in the transmission and distribution grids. Wind and solar, with some 1% of biomass, gas and hydro. Not the hours in which owners stop at negative prices.",
  },
  "eastern-australia": {
    name: "Eastern Australia",
    energy: "wind and solar",
    counts: "What the weather allowed less what the plants were told to make, for limits in the grid and at offers above the price. Without Western Australia and the Northern Territory.",
  },
  spain: {
    name: "Spain",
    energy: "wind and solar",
    counts: "Mainland output turned down for limits in the grid, the day before or in real time. Not what plants gave back for balance, nor offers that found no buyer.",
  },
  california: {
    name: "California",
    energy: "wind and solar",
    counts: "Output that the market's dispatch turned down, by price or by order.",
  },
  ireland: {
    name: "Ireland and Northern Ireland",
    energy: "wind and solar",
    counts: "Output dispatched down, for the system as a whole or for a limit in the grid.",
  },
  italy: {
    name: "Italy",
    energy: "wind and solar",
    counts: "Plants on the high-voltage grids that the grid operator ordered down.",
  },
  "new-york": {
    name: "New York",
    energy: "wind and solar",
    counts: "Forecast output less the limit that the market's dispatch set. Large plants only.",
  },
  "brazil-wind": {
    name: "Brazil, wind",
    energy: "wind",
    counts: "Expected output less real output in the half hours in which the grid operator set a limit, by the operator's final figure. Its reference covers more plants each year, 61% of their output in 2022 and 89% in 2025, and since August 2025 it counts more of the loss at plants that ran well below their limit. So a part of the rise is only better counting.",
  },
  chile: {
    name: "Chile",
    energy: "wind and solar",
    counts: "Output that the grid operator ordered down. The figures of 2022 to 2024 are as a study and a newspaper printed them.",
  },
  france: {
    name: "France",
    energy: "wind and solar",
    counts: "Plants that stopped, mostly by their owners' choice at negative prices. The grid operator's estimate, rounded.",
  },
  alberta: {
    name: "Alberta",
    energy: "wind and solar",
    counts: "Output held back by limits in the grid: potential less dispatch, by plant and hour.",
  },
  poland: {
    name: "Poland",
    energy: "wind and solar",
    counts: "Output that the grid operator ordered down. Not the cuts of the distribution companies, nor stops at negative prices.",
  },
  netherlands: {
    name: "The Netherlands",
    energy: "wind and solar",
    counts: "Output offered in the day-ahead market at a price from -500 to 0 EUR/MWh and not taken, because the price was lower. The grid operator calls it a proxy.",
  },
  "new-england": {
    name: "New England",
    energy: "wind and solar",
    counts: "Plants that take a do-not-exceed limit from the dispatch.",
  },
  china: {
    name: "China",
    energy: "wind and solar",
    counts: "Output that the grid could not take, as the energy regulator counted it.",
  },
  "brazil-hydro": {
    name: "Brazil, with all of Itaipu",
    energy: "hydro",
    counts: "Water spilled while turbines that could have used it stood idle. Not the water that full turbines could not have used.",
  },
  "ontario-hydro": {
    name: "Ontario",
    energy: "hydro",
    counts: "Output given up at the regulated stations of the largest producer, because supply was larger than demand.",
  },
};

export interface CountedRow extends System {
  system: string;
  year: number;
  gwh: number;
  sum_of: string;
  counted_by: string;
  source_name: string;
  source_url: string;
  page: string;
  research_table: string;
  notes: string;
}
type Figure = Omit<CountedRow, keyof System>;

const read = (path: string) => parseDelimitedRows(readFileSync(`${ROOT}${path}`, "utf8"));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The systems whose own files were added up, by their country in the table of operator-calendar-year.ts. */
const OPERATORS: Record<string, Pick<Figure, "system" | "counted_by" | "source_name" | "source_url">> = {
  GBR: {
    system: "great-britain",
    counted_by: "NESO",
    source_name: "Bids and offers accepted from wind farms, by half hour",
    source_url: "https://www.neso.energy/data-portal/wind-bmu-boa-volumes",
  },
  ESP: {
    system: "spain",
    counted_by: "REE",
    source_name: "Redispatch by technology, by quarter hour (I3DIA)",
    source_url: "https://www.esios.ree.es/en/downloads",
  },
  POL: {
    system: "poland",
    counted_by: "PSE",
    source_name: "Non-market redispatch of wind farms and solar plants, by quarter hour",
    source_url: "https://raporty.pse.pl/",
  },
  AUS: {
    system: "eastern-australia",
    counted_by: "AEMO",
    source_name: "Dispatch by state, by 5 minutes (DISPATCHREGIONSUM)",
    source_url: "https://nemweb.com.au/Data_Archive/Wholesale_Electricity/MMSDM/",
  },
};

/** The grids whose files were added up by region and month. A day with a gap in the operator's file is named. */
function operatorFigures(year: number): Figure[] {
  const table = `${RESEARCH}${STAMP}-operator-calendar-year-${year}.csv`;
  const rows = read(table);
  return Object.entries(OPERATORS).flatMap(([country, operator]) => {
    const own = rows.filter((row) => row.country === country);
    if (own.length === 0) return [];
    const months = new Map(own.map((row) => [row.month, Number(row.days_in_month) - Number(row.days_read)]));
    if (months.size !== 12) throw new Error(`${operator.system}, ${year}: ${months.size} months`);
    const gaps = sum([...months.values()]);
    return [{
      ...operator,
      year,
      gwh: sum(own.map((row) => Number(row.curtailed_mwh))) / 1000,
      sum_of: "",
      page: "",
      research_table: table,
      notes: gaps === 0 ? "" : `${gaps} ${gaps === 1 ? "day is" : "days are"} missing from the operator's files, whole or in part.`,
    }];
  });
}

/** Totals that an official body printed. */
function printedFigures(): Figure[] {
  return read(PRINTED).map(({ system, year, curtailed_gwh, sum_of, counted_by, source_name, source_url, page, notes }) => ({
    system,
    year: Number(year),
    gwh: Number(curtailed_gwh),
    sum_of,
    counted_by,
    source_name,
    source_url,
    page,
    research_table: PRINTED,
    notes,
  }));
}

/** ONS's files have whole years of wind since 2022, and of solar since 2025 only. */
function brazilianWind(): Figure[] {
  return YEARS.filter((year) => year >= 2022).map((year) => {
    const table = BRAZIL_WIND(year);
    return {
      system: "brazil-wind",
      year,
      gwh: sum(read(table).filter((row) => row.fuel === "wind").map((row) => Number(row.curtailed_energy_twh))) * 1000,
      sum_of: "",
      counted_by: "ONS",
      source_name: "Constrained-off wind output, by half hour (restricao_coff_eolica_tm)",
      source_url: "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/",
      page: "",
      research_table: table,
      notes: "",
    };
  });
}

function brazilianSpill(): Figure[] {
  const rows = read(BRAZIL_SPILL);
  return YEARS.map((year) => {
    const own = rows.filter((row) => row.month.startsWith(`${year}-`));
    const months = new Set(own.map((row) => row.month)).size;
    if (months !== 12) throw new Error(`brazil-hydro, ${year}: ${months} months`);
    return {
      system: "brazil-hydro",
      year,
      gwh: sum(own.map((row) => Number(row.usable_spill_twh))) * 1000,
      sum_of: "",
      counted_by: "ONS",
      source_name: "Usable hydro spill, by plant and hour (energia vertida turbinável)",
      source_url: "https://dados.ons.org.br/dataset/energia-vertida-turbinavel",
      page: "",
      research_table: BRAZIL_SPILL,
      notes: "",
    };
  });
}

function chile2025(): Figure {
  const rows = read(CHILE_2025);
  return {
    system: "chile",
    year: 2025,
    gwh: sum(rows.map((row) => Number(row.curtailed_energy_twh))) * 1000,
    sum_of: "",
    counted_by: "Coordinador Eléctrico Nacional",
    source_name: rows[0].source_name,
    source_url: rows[0].source_url,
    page: "",
    research_table: CHILE_2025,
    notes: "",
  };
}

/** Every figure there is, in the order of SYSTEMS and then by year. */
export function countedByYear(): CountedRow[] {
  const figures = [...YEARS.flatMap(operatorFigures), ...printedFigures(), ...brazilianWind(), ...brazilianSpill(), chile2025()];
  const order = Object.keys(SYSTEMS);
  const seen = new Set<string>();
  for (const { system, year, gwh } of figures) {
    const key = `${system}, ${year}`;
    if (!order.includes(system)) throw new Error(`${key}: SYSTEMS does not say what is counted`);
    if (seen.has(key)) throw new Error(`${key}: two figures`);
    if (!(gwh > 0)) throw new Error(`${key}: ${gwh} GWh`);
    seen.add(key);
  }
  return figures
    .sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system) || a.year - b.year)
    .map((figure) => ({ ...SYSTEMS[figure.system], ...figure }));
}

const COLUMNS = [
  "system", "name", "energy", "year", "curtailed_gwh", "sum_of", "counted_by",
  "source_name", "source_url", "page", "research_table", "counts", "notes",
] as const;

export function toCsv(rows: CountedRow[]): string {
  const cell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));
  const lines = rows.map((row) => COLUMNS.map((column) => cell(column === "curtailed_gwh" ? row.gwh.toFixed(1) : row[column])).join(","));
  return [COLUMNS.join(","), ...lines].join("\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = countedByYear();
  writeFileSync(`${ROOT}${OUT}`, toCsv(rows));
  console.error(`wrote ${rows.length} rows to ${OUT}`);
}
