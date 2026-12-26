/**
 * The energy that grid operators, regulators and market monitors counted as
 * lost, by grid and calendar year: data/historical/counted-by-year.csv, which
 * scripts/research/counted-by-year.ts puts together. The history page is built
 * on it.
 *
 * Imports end in `.ts` because a page loader runs this module under plain Node.
 */
import { parseDelimitedRows } from "./csv.ts";

/** "renewables" is wind and solar with a little biomass, gas and hydro that the count does not split off. */
export type CountedEnergy = "wind" | "wind and solar" | "renewables" | "hydro";

export interface CountedSource {
  year: number;
  name: string;
  url: string;
  page: string;
}

export interface CountedSystem {
  id: string;
  name: string;
  energy: CountedEnergy;
  /** What the count takes in, and what it leaves out. */
  counts: string;
  countedBy: string;
  /** GWh by calendar year. A year without a count is not in it. */
  gwh: Map<number, number>;
  sources: CountedSource[];
}

export function readCountedSystems(csv: string): CountedSystem[] {
  const systems = new Map<string, CountedSystem>();
  for (const row of parseDelimitedRows(csv)) {
    const system: CountedSystem = systems.get(row.system) ?? {
      id: row.system,
      name: row.name,
      energy: row.energy as CountedEnergy,
      counts: row.counts,
      countedBy: row.counted_by,
      gwh: new Map(),
      sources: [],
    };
    systems.set(row.system, system);
    system.gwh.set(Number(row.year), Number(row.curtailed_gwh));
    system.sources.push({ year: Number(row.year), name: row.source_name, url: row.source_url, page: row.page });
  }
  return [...systems.values()];
}

export interface CountedGroups {
  years: number[];
  /** Wind and solar with a count for every one of `years`. Only these can be added up and compared by year. */
  everyYear: CountedSystem[];
  /** Wind and solar counted from a later year on. */
  later: CountedSystem[];
  hydro: CountedSystem[];
}

/** The systems by what can be done with them. One with a single year has nothing to be compared with, and is in no group. */
export function groupCountedSystems(systems: CountedSystem[]): CountedGroups {
  const all = systems.flatMap(({ gwh }) => [...gwh.keys()]);
  const years = Array.from({ length: Math.max(...all) - Math.min(...all) + 1 }, (_, i) => Math.min(...all) + i);
  const windAndSolar = systems.filter(({ energy, gwh }) => energy !== "hydro" && gwh.size > 1);
  const complete = ({ gwh }: CountedSystem) => years.every((year) => gwh.has(year));
  return {
    years,
    everyYear: windAndSolar.filter(complete),
    later: windAndSolar.filter((system) => !complete(system)),
    hydro: systems.filter(({ energy }) => energy === "hydro"),
  };
}

/** GWh of all systems together in a year. */
export function countedTotal(systems: CountedSystem[], year: number): number {
  return systems.reduce((sum, { id, gwh }) => {
    const value = gwh.get(year);
    if (value === undefined) throw new Error(`${id} has no count for ${year}`);
    return sum + value;
  }, 0);
}
