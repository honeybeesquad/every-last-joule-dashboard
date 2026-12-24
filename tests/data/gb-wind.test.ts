import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublishedZero } from "../../scripts/lib/zero-allowlist";
import { boaYears, buildGbWind, parseBoaCsv, type BoaRow, type NesoResource } from "../../src/data/gb-wind.json";
import { ENGLAND_WALES_WIND_UNITS, SCOTLAND_WIND_UNITS } from "../../src/data/gb-wind-units";
import { addDays } from "../../src/lib/zoned-days";

const NOW = new Date("2026-12-24T12:00:00Z");
const LAST_DAY = "2026-12-23"; // so the window is 24 November to 23 December
const cut = (day: string, period: number, unit: string, mw: number): BoaRow => ({ day, period, unit, mw });
/** A farm turned up for half an hour on every day of the window but these: a row, and no cut. */
const everyDayBut = (...quiet: string[]) =>
  Array.from({ length: 30 }, (_, i) => cut(addDays("2026-11-24", i), 20, "SGRWO-9", 10)).filter((row) => !quiet.includes(row.day));
const build = (rows: BoaRow[]) => buildGbWind([...everyDayBut(), ...rows], LAST_DAY, NOW);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("NESO wind BOA volumes", () => {
  it("counts the average MW of a half hour as half as many MWh", () => {
    const { "gb-scotland-wind": scotland } = build([cut("2026-12-23", 1, "SGRWO-1", -600)]);
    expect(scotland.totalTWh).toBeCloseTo(300 / 1e6, 12);
    // Midnight UTC has 60 half hours in 30 days; the other 59 are zeros.
    expect(scotland.profile[0]).toBeCloseTo(0.6 / 60, 12);
    expect(scotland.profile.slice(1)).toEqual(Array(23).fill(0));
  });

  it("adds a unit's rows for one half hour before telling a cut from an increase", () => {
    const { "gb-scotland-wind": scotland } = build([
      cut("2026-12-23", 1, "SGRWO-1", -50),
      cut("2026-12-23", 1, "SGRWO-1", -30),
      cut("2026-12-23", 1, "SGRWO-1", 20), // net 60 MW down
      cut("2026-12-23", 1, "SGRWO-2", 40), // turned up: no waste, and none of SGRWO-1's cut undone
    ]);
    expect(scotland.totalTWh).toBeCloseTo(30 / 1e6, 12);
  });

  it("places each farm in Scotland or in England and Wales", () => {
    const rows = build([cut("2026-12-23", 1, "SGRWO-1", -100), cut("2026-12-23", 1, "HOWAO-1", -40)]);
    expect(rows["gb-scotland-wind"].totalTWh).toBeCloseTo(50 / 1e6, 12);
    expect(rows["gb-england-wales-wind"].totalTWh).toBeCloseTo(20 / 1e6, 12);
    expect([...ENGLAND_WALES_WIND_UNITS].filter((unit) => SCOTLAND_WIND_UNITS.has(unit))).toEqual([]);
  });

  it("counts a farm it does not know in Scotland, and says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rows = build([cut("2026-12-23", 1, "NEWFW-1", -100), cut("2026-12-23", 1, "SGRWO-1", -100)]);
    expect(rows["gb-scotland-wind"].totalTWh).toBeCloseTo(100 / 1e6, 12);
    expect(rows["gb-scotland-wind"].sourceNote).toContain("NEWFW-1");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("NEWFW-1"));
  });

  it("throws when most of the volume is at farms it does not know, because the names have changed", () => {
    expect(() => build([cut("2026-12-23", 1, "E_SGRWO-1", -110), cut("2026-12-23", 1, "HOWAO-1", -90)])).toThrow(/55% of the cuts .*E_SGRWO-1/);
  });

  it("numbers settlement periods from midnight in Britain, through a clock change", () => {
    // On 25 October 2026 the clocks go back at 01:00 UTC, so period 50 is 23:30 UTC and there are 50.
    const rows = buildGbWind([cut("2026-10-25", 50, "SGRWO-1", -100), cut("2026-10-25", 1, "SGRWO-1", -40)], "2026-10-25", NOW);
    const { profile } = rows["gb-scotland-wind"];
    expect(profile[23]).toBeGreaterThan(0); // period 1 starts at 23:00 UTC on the 24th, period 50 at 23:30 on the 25th
    expect(profile.slice(0, 23)).toEqual(Array(23).fill(0));
  });

  it("reports a calm month as a measured zero, not as missing data", () => {
    const englandWales = build([cut("2026-12-20", 1, "SGRWO-1", -100)])["gb-england-wales-wind"];
    expect(englandWales).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero", sourceStatus: "live" });
    expect(isPublishedZero(englandWales)).toBe(true);
  });

  it("throws when the file has stopped filling, so that the last good data stays up", () => {
    const lastFour = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"];
    expect(buildGbWind(everyDayBut(...lastFour), LAST_DAY, NOW)["gb-scotland-wind"].sourceStatus).toBe("live");
    expect(() => buildGbWind(everyDayBut("2026-12-19", ...lastFour), LAST_DAY, NOW)).toThrow(/newest row is 2026-12-18/);
    expect(() => buildGbWind([], LAST_DAY, NOW)).toThrow(/newest row is missing/);
  });

  it("does not call a month live with more days in a row missing than a calm spell has ever had", () => {
    const rows = everyDayBut("2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05");
    const { "gb-scotland-wind": scotland, "gb-england-wales-wind": englandWales } = buildGbWind(rows, LAST_DAY, NOW);
    expect(scotland).toMatchObject({ sourceStatus: "degraded", sourceNote: expect.stringContaining("some may be missing") });
    expect(isPublishedZero(englandWales)).toBe(false);
  });

  it("parses the file and skips a row it cannot read", () => {
    const csv = [
      "Date,Settlement_Period,Generator_Name,Generator_Full_Name,BOA_Volume",
      "2026-12-20,1,EDINW-1,Edinbane,-12.000",
      "2026-12-20,,EDINW-1,Edinbane,-12.000",
      "2026-12-20,3,EDINW-1,Edinbane,",
      "2026-12-20,51,EDINW-1,Edinbane,-12.000",
    ].join("\n");
    expect(parseBoaCsv(csv)).toEqual([{ day: "2026-12-20", period: 1, unit: "EDINW-1", mw: -12 }]);
    expect(() => parseBoaCsv("Date,Volume\n2026-12-20,5")).toThrow(/unexpected columns Date, Volume/);
    for (const column of ["Date", "Settlement_Period", "Generator_Name", "BOA_Volume"]) {
      expect(() => parseBoaCsv(csv.replace(column, "Renamed"))).toThrow(/unexpected columns .*Renamed/);
    }
  });

  it("reads the year each file covers from its name", () => {
    const file = (name: string, last_modified: string | null = "2026-12-24T09:00:16.267289"): NesoResource => ({ name, url: name, last_modified });
    const years = boaYears([
      file("Wind BOA Volumes 2026/27"),
      file("Wind BOA Volumes 2025/26"),
      file("Wind BOA Volumes 2024/25", null),
      file("Notes"),
    ]);
    expect(years.map(({ firstDay, lastDay }) => [firstDay, lastDay])).toEqual([
      ["2025-04-01", "2026-03-31"],
      ["2026-04-01", "2027-03-31"],
    ]);
    expect(new Date(years[1].modifiedMs).toISOString()).toBe("2026-12-24T09:00:16.000Z");
  });

  it("goes on with the old year's file until the new one has a full day in it", () => {
    const newest = (newFileWritten: string) =>
      boaYears([
        { name: "Wind BOA Volumes 2026/27", url: "old", last_modified: "2027-04-01T08:00:12.667452" },
        { name: "Wind BOA Volumes 2027/28", url: "new", last_modified: newFileWritten },
      ]).at(-1)?.url;
    expect(newest("2027-03-10T09:00:00.000000")).toBe("old"); // listed early
    expect(newest("2027-04-01T08:00:44.289167")).toBe("old");
    expect(newest("2027-04-02T08:00:44.289167")).toBe("new");
  });
});
