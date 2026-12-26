import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countedByYear, toCsv } from "../../scripts/research/counted-by-year";
import { readCountedSystems } from "../../src/lib/counted-by-year";
import { parseDelimitedRows } from "../../src/lib/csv";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const COMMITTED = read("data/historical/counted-by-year.csv");
const rows = parseDelimitedRows(COMMITTED);
const systems = readCountedSystems(COMMITTED);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The rows of the counted total for 2025 that make up each grid. */
const ROWS_OF_2025: Record<string, RegExp> = {
  "great-britain": /^gb-/,
  germany: /^germany-/,
  "eastern-australia": /^nem-/,
  spain: /^spain-/,
  california: /^caiso$/,
  ireland: /^(ireland-republic|northern-ireland)-/,
  italy: /^italy-(wind|solar)$/,
  "new-york": /^nyiso-/,
  "brazil-wind": /^brazil-.+-wind$/,
  chile: /^chile-/,
  france: /^france-/,
  alberta: /^alberta$/,
  poland: /^poland-/,
  netherlands: /^netherlands$/,
  "new-england": /^iso-ne-(wind|solar)$/,
  "brazil-hydro": /^(brazil-.+-hydro|paraguay)$/,
  "ontario-hydro": /^ontario-hydro$/,
};

describe("data/historical/counted-by-year.csv", () => {
  it("is what the script makes of the committed tables", () => {
    expect(COMMITTED).toBe(toCsv(countedByYear()));
  });

  it("says for every figure who counted it, what is counted and where it can be read", () => {
    for (const row of rows) {
      const at = `${row.system}, ${row.year}`;
      expect(Number(row.curtailed_gwh), at).toBeGreaterThan(0);
      expect(row.counted_by, at).not.toBe("");
      expect(row.source_name, at).not.toBe("");
      expect(row.source_url, at).toMatch(/^https:\/\//);
      expect(row.counts, at).toMatch(/\.$/);
      expect(["wind", "wind and solar", "renewables", "hydro"], at).toContain(row.energy);
    }
  });

  it("has a page for every figure that was read in a report, or a file whose name has the date", () => {
    const typed = rows.filter((row) => row.research_table.endsWith("-published-volumes-by-year.csv") && row.page === "");
    // Short pages and one-page tables: SMARD, California's daily and monthly sheets, a newspaper's article.
    expect(new Set(typed.map((row) => row.system))).toEqual(new Set(["germany", "california", "chile", "china"]));
  });

  it("has figures that are the sum of the parts they were read as", () => {
    const sums = rows.filter((row) => row.sum_of !== "");
    expect(sums.length).toBeGreaterThan(20);
    for (const row of sums) {
      const parts = sum(row.sum_of.split(" + ").map(Number));
      expect(Math.abs(parts - Number(row.curtailed_gwh)), `${row.system}, ${row.year}`).toBeLessThan(0.051);
    }
  });

  it("has no gap between a grid's first and last year", () => {
    for (const { id, gwh } of systems) {
      const years = [...gwh.keys()];
      expect(years, id).toEqual(years.map((_, i) => years[0] + i));
    }
  });

  it("agrees with the counted total for 2025", () => {
    const floor = parseDelimitedRows(read("data/source-verified-floor/2025.csv"));
    const of2025 = systems.filter(({ gwh }) => gwh.has(2025));
    expect(of2025.map(({ id }) => id).sort()).toEqual(Object.keys(ROWS_OF_2025).sort());
    for (const { id, gwh } of of2025) {
      const regions = floor.filter((row) => ROWS_OF_2025[id].test(row.region_id));
      expect(regions.length, id).toBeGreaterThan(0);
      const difference = gwh.get(2025)! - sum(regions.map((row) => Number(row.curtailed_energy_mwh))) / 1000;
      // Germany's yearly counts include biomass, gas and hydro, and a few turbines in Brazil stand in no region of the site.
      const known = { germany: 99, "brazil-wind": 1.9 }[id] ?? 0;
      expect(Math.abs(difference - known), id).toBeLessThan(0.1);
    }
  });
});
