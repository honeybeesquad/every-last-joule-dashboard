import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { buildErcotRows as build, differences, parseLossTable, type LossTable } from "../../src/data/ercot.json";
import type { Hours } from "../../src/lib/ercot-hours";
import type { CurtailmentPoint } from "../../src/lib/types";

const HOUR = 3_600_000;
const END = Date.parse("2026-12-28T00:00:00Z");
const DAYS_30 = 720;
const FILE = "data/historical/ercot-loss-by-month-hour.csv";

/** In every hour the West makes 600 MW and loses 60, and the East makes 400 and loses 20: 8% in all. 1% more is short without an order. */
const tableOf = (cell = "600,60,400,20,10"): LossTable =>
  parseLossTable(["fuel,month,utc_hour,west_made_mw,west_lost_mw,east_made_mw,east_lost_mw,short_mw",
    ...["wind", "solar"].flatMap((fuel) => Array.from({ length: 288 }, (_, i) => `${fuel},${Math.floor(i / 24) + 1},${i % 24},${cell}`)),
  ].join("\n"));

/** The hours before END, the oldest first. */
const hoursBack = (count: number) => Array.from({ length: count }, (_, i) => new Date(END - (count - i) * HOUR).toISOString());
const flat = (mw: number, count = DAYS_30): CurtailmentPoint[] => hoursBack(count).map((utcTimestamp) => ({ utcTimestamp, mw }));
const output = { wind: flat(10_000), solar: flat(5_000) };

/** ERCOT's own count for the last hours: 12,000 MW of wind of a possible 15,000, and 4,000 of solar of 4,500. */
const counted = (count: number, values = {}): Hours =>
  new Map(hoursBack(count).map((time) => [time.slice(0, 13), { wind_gen: "12000", wind_hsl: "15000", solar_gen: "4000", solar_hsl: "4500", ...values }]));

const buildErcotRows = (output: Parameters<typeof build>[0], own: Hours, table: LossTable) => build(output, own, table, new Date(END));

const GWh = (twh: number | undefined) => (twh ?? 0) * 1000;

describe("Texas", () => {
  it("has a row for each fuel in the West and in the East, without a mix of fuels", () => {
    const rows = buildErcotRows(output, new Map(), tableOf());
    expect(Object.keys(rows)).toEqual(["ercot-west-wind", "ercot-east-wind", "ercot-west-solar", "ercot-east-solar"]);
    for (const [id, row] of Object.entries(rows)) {
      expect(row.regionId).toBe(id);
      expect(row.profile).toHaveLength(24);
      expect(row.generationProfile).toHaveLength(24);
      expect(row.fuelShare).toBeUndefined();
    }
  });

  it("takes the EIA's output and the share of the year before for hours that ERCOT's files no longer have", () => {
    const rows = buildErcotRows(output, new Map(), tableOf());
    expect(GWh(rows["ercot-west-wind"].totalTWh)).toBeCloseTo(7200 * 0.08 * 0.75, 6);
    expect(GWh(rows["ercot-east-wind"].totalTWh)).toBeCloseTo(7200 * 0.08 * 0.25, 6);
    expect(GWh(rows["ercot-west-solar"].generationTotalTWh)).toBeCloseTo(3600 * 0.6, 6);
    expect(rows["ercot-west-wind"].generationBasis).toBe("derived-from-generation");
    expect(rows["ercot-west-wind"].sourceNote).toContain("0 of the 720 hours are from ERCOT's own files");
    expect(rows["ercot-west-wind"].sourceNote).toContain("The other hours are the EIA's output");
  });

  it("puts ERCOT's own count in the place of the estimate, hour by hour", () => {
    const { "ercot-west-wind": west, "ercot-east-wind": east } = buildErcotRows(output, counted(240), tableOf());
    expect(GWh(west.totalTWh) + GWh(east.totalTWh)).toBeCloseTo(240 * (3 - 0.12) + 480 * 0.8, 6);
    expect(GWh(west.generationTotalTWh) + GWh(east.generationTotalTWh)).toBeCloseTo(240 * 12 + 480 * 10, 6);
    expect(west.sourceNote).toContain("240 of the 720 hours are from ERCOT's own files: what its wind farms could have made, less what they made and the little that they fall short by");
  });

  it("needs no estimate, and says nothing of one, once ERCOT's hours fill the 30 days", () => {
    const rows = buildErcotRows({ wind: [], solar: [] }, counted(DAYS_30), tableOf());
    expect(GWh(rows["ercot-west-solar"].totalTWh)).toBeCloseTo(720 * (0.5 - 0.04) * 0.75, 6);
    expect(rows["ercot-west-solar"].generationBasis).toBe("derived-from-generation");
    expect(rows["ercot-west-solar"].sourceNote).not.toContain("EIA");
  });

  it("ends the 30 days with the newest hour of either", () => {
    const early = output.wind.slice(0, -30);
    const rows = buildErcotRows({ wind: early, solar: early }, counted(240), tableOf());
    expect(rows["ercot-east-wind"].lastUpdated).toBe("2026-12-27T23:00:00.000Z");
  });

  it("leaves an hour without a value to the EIA, and never counts less than nothing", () => {
    const blank = buildErcotRows(output, counted(240, { wind_hsl: "" }), tableOf());
    expect(blank["ercot-west-wind"].sourceNote).toContain("0 of the 720 hours");
    const above = buildErcotRows(output, counted(DAYS_30, { wind_hsl: "11990", solar_gen: "-5" }), tableOf());
    expect(above["ercot-west-wind"].totalTWh).toBe(0);
    expect(above["ercot-west-solar"].generationTotalTWh).toBe(0);
  });

  it("loses nothing in an hour in which the table has no output", () => {
    const rows = buildErcotRows(output, new Map(), tableOf("0,0,0,0,0"));
    for (const row of Object.values(rows)) expect(row.totalTWh).toBe(0);
  });

  it("has zeros for a fuel with too few hours for a 30-day total", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const own of [counted(240), new Map()]) {
      const rows = buildErcotRows({ ...output, solar: [] }, own, tableOf());
      expect(rows["ercot-west-solar"].generationTotalTWh).toBe(0);
      expect(rows["ercot-west-wind"].generationTotalTWh).toBeGreaterThan(0);
    }
    expect(() => buildErcotRows({ wind: [], solar: [] }, counted(240), tableOf())).toThrow("too few recent hours of both fuels");
    vi.restoreAllMocks();
  });

  it("has zeros for a fuel without an hour of the last four days, however many are kept", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const rows = (days: number) => build({ wind: [], solar: [] }, counted(DAYS_30), tableOf(), new Date(END + days * 24 * HOUR));
    expect(rows(3)["ercot-west-wind"].totalTWh).toBeGreaterThan(0);
    expect(() => rows(5)).toThrow("too few recent hours of both fuels");
    vi.restoreAllMocks();
  });

  it("does not count the limit of solar that is late at sunset, as it was at sunrise", () => {
    // Output and limit of 27 December 2026 from 13:00 UTC on, a day without cuts.
    const day = [[815, 329], [13_611, 10_546], [29_300, 28_077], [30_300, 30_700], [30_000, 30_200], [29_448, 30_139], [16_851, 20_165], [1_680, 3_123]];
    const own: Hours = new Map(day.map(([gen, hsl], i) => [`2026-12-27T${13 + i}`, { wind_gen: "", wind_hsl: "", solar_gen: String(gen), solar_hsl: String(hsl) }]));
    const over = differences("solar", own).map((hour) => Math.max(0, hour.over));
    expect(over).toEqual([0, 0, 0, 400, 200, 691, 0, 0]);
    // Before the evening of the newest day there is nothing to take it from.
    const sofar = differences("solar", new Map([...own].slice(0, 5))).map((hour) => Math.max(0, hour.over));
    expect(sofar).toEqual([0, 0, 0, 400, 200]);
  });

  it("keeps the sum of a day with cuts, and leaves out a day with a faulty limit", () => {
    // 26 December 2026, 13:00 to 23:00 UTC, in round numbers.
    const over = [-400, -1_027, 6_626, 7_674, 6_850, 6_968, 7_664, 9_113, 11_025, 7_914, 1_526];
    const made = [700, 8_000, 13_000, 14_000, 13_800, 13_500, 13_600, 13_700, 13_482, 9_236, 1_294];
    const own = (limits: number[]): Hours => new Map(made.map((gen, i) =>
      [`2026-12-26T${13 + i}`, { wind_gen: "", wind_hsl: "", solar_gen: String(gen), solar_hsl: String(limits[i]) }]));
    const limits = made.map((gen, i) => gen + over[i]);
    const lost = (hours: Hours) => differences("solar", hours).reduce((sum, hour) => sum + Math.max(0, hour.over), 0);
    expect(lost(own(limits))).toBe(over.reduce((sum, mw) => sum + mw, 0));
    expect(differences("solar", own(limits.map((mw, i) => (i === 1 ? 0 : mw))))).toEqual([]);
    // The newest hour can lack its limit for a while.
    const newest = own(limits);
    newest.set("2026-12-26T23", { wind_gen: "1", wind_hsl: "2", solar_gen: "1294", solar_hsl: "" });
    expect(differences("solar", newest)).toHaveLength(10);
    expect(differences("wind", newest)).toHaveLength(1);
  });

  it("refuses a table with a line missing", () => {
    expect(() => parseLossTable("fuel,month,utc_hour,west_made_mw,west_lost_mw,east_made_mw,east_lost_mw,short_mw\nwind,1,0,1,1,1,1,1")).toThrow("1 lines");
  });
});

describe("the table of the last twelve months", () => {
  it("has every hour of the day in every month, and no share above a quarter over a month", () => {
    expect(existsSync(FILE)).toBe(true);
    const table = parseLossTable(readFileSync(FILE, "utf8"));
    for (const fuel of ["wind", "solar"]) {
      for (let month = 1; month <= 12; month++) {
        const cells = Array.from({ length: 24 }, (_, hour) => table.get(`${fuel}|${month}|${hour}`)!);
        const sum = (what: "made" | "lost") => cells.reduce((all, { west, east }) => all + west[what] + east[what], 0);
        expect(cells.flatMap(({ west, east }) => [west.made, west.lost, east.made, east.lost]).every((mw) => mw >= 0)).toBe(true);
        expect(sum("lost") / sum("made")).toBeGreaterThan(0);
        expect(sum("lost") / sum("made")).toBeLessThan(0.25);
      }
    }
  });
});
