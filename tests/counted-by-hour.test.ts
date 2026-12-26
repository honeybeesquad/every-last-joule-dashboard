/**
 * The summary of the counted hours, which the history page draws, against the
 * yearly counts of the same grids. `scripts/build_counted_by_hour.py` makes the
 * summary and the Parquet file in one run; CI cannot read the latter.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readCountedSystems } from "../src/lib/counted-by-year";
import { parseDelimitedRows } from "../src/lib/csv";

interface HourlySystem {
  id: string;
  timeZone: string;
  /** Whole calendar years, in the operator's own time. */
  years: number[];
  gwh: number[];
  averageDayGw: number[][];
  latestYearByMonthGw: number[][];
}

const read = (path: string) => readFileSync(new URL(`../data/${path}`, import.meta.url), "utf8");
const systems = (JSON.parse(read("historical/counted-by-hour.json")) as { systems: HourlySystem[] }).systems;
const byYear = new Map(readCountedSystems(read("historical/counted-by-year.csv")).map((system) => [system.id, system.gwh]));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const daysIn = (year: number) => (year % 4 === 0 ? 366 : 365);

describe("the summary of the counted hours", () => {
  it("has the whole years of seven grids", () => {
    const since2020 = [2020, 2021, 2022, 2023, 2024, 2025];
    expect(Object.fromEntries(systems.map(({ id, years }) => [id, years]))).toEqual({
      "great-britain": since2020,
      spain: since2020,
      poland: [2025], // PSE's table begins on 24 September 2024
      "eastern-australia": since2020,
      "brazil-wind": [2022, 2023, 2024, 2025], // ONS's files begin in October 2021
      "brazil-solar": [2025], // and in April 2024
      "brazil-hydro": since2020,
    });
  });

  it("adds up to the yearly count of each grid", () => {
    for (const { id, years, gwh } of systems.filter(({ id }) => id !== "brazil-solar")) {
      years.forEach((year, i) => {
        const counted = byYear.get(id)!.get(year)!;
        // REE's archive lacks a part of four days of 2024. The rest of those days is in the yearly count alone.
        if (id === "spain" && year === 2024) expect(counted - gwh[i]).toBeCloseTo(8.8, 6);
        else expect(Math.abs(gwh[i] - counted), `${id} ${year}`).toBeLessThan(0.11);
      });
    }
  });

  it("adds up to the counted total of 2025 for Brazil's solar, which the yearly table does not have", () => {
    const floor = parseDelimitedRows(read("source-verified-floor/2025.csv")).filter(({ region_id }) => /^brazil-.*-solar$/.test(region_id));
    expect(floor).toHaveLength(8);
    const solar = systems.find(({ id }) => id === "brazil-solar")!;
    expect(solar.gwh[0]).toBeCloseTo(sum(floor.map(({ curtailed_energy_twh }) => Number(curtailed_energy_twh) * 1000)), 1);
  });

  it("has an average for each of the 24 hours, by year and by month", () => {
    for (const { id, years, gwh, averageDayGw, latestYearByMonthGw } of systems) {
      expect(averageDayGw).toHaveLength(years.length);
      expect(latestYearByMonthGw).toHaveLength(12);
      for (const day of [...averageDayGw, ...latestYearByMonthGw]) {
        expect(day).toHaveLength(24);
        expect(Math.min(...day)).toBeGreaterThanOrEqual(0);
      }
      // Five days of Spain's 2024 are missing, and the days when clocks change have 23 or 25 hours.
      years.forEach((year, i) => expect(Math.abs((sum(averageDayGw[i]) * daysIn(year)) / gwh[i] - 1), `${id} ${year}`).toBeLessThan(0.02));
      const months = latestYearByMonthGw.map((day, month) => sum(day) * new Date(Date.UTC(years.at(-1)!, month + 1, 0)).getUTCDate());
      expect(Math.abs(sum(months) / gwh.at(-1)! - 1), id).toBeLessThan(0.005);
    }
  });

  it("puts solar on the clock of its grid: nothing at midnight, the most near noon", () => {
    const solar = systems.find(({ id }) => id === "brazil-solar")!.averageDayGw[0];
    expect([...solar.slice(0, 5), ...solar.slice(19)]).toEqual(new Array(10).fill(0));
    for (const id of ["spain", "poland", "eastern-australia"]) {
      const day = systems.find((system) => system.id === id)!.averageDayGw.at(-1)!;
      expect([12, 13], id).toContain(day.indexOf(Math.max(...day)));
    }
  });
});
