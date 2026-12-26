import { describe, expect, it } from "vitest";
import { brasiliaHour, wholeHours } from "../../scripts/research/counted-by-hour";

const at = (utc: string) => Date.parse(`${utc}:00Z`);

describe("the hours of a year", () => {
  const year = (regions: Parameters<typeof wholeHours>[1]["regions"], days: string[], hours: Record<string, Record<string, number>>) => ({
    regions,
    timeZone: "Europe/London",
    days: new Set(days),
    hours: new Map(Object.entries(hours).map(([id, own]) => [id, new Map(Object.entries(own).map(([hour, mwh]) => [at(hour), mwh]))])),
  });
  const wind = { id: "gb-scotland-wind", country: "GBR", kind: "wind" as const };

  it("have a row for every hour of a whole day, with a zero where the file names no cut", () => {
    const rows = wholeHours(2025, year([wind], ["2025-01-01"], { [wind.id]: { "2025-01-01T05:00": 12.5 } }));
    expect(rows).toHaveLength(24);
    expect(rows[0]).toEqual({ region: wind.id, kind: "wind", hour: at("2025-01-01T00:00"), mwh: 0 });
    expect(rows.filter(({ mwh }) => mwh > 0)).toEqual([{ region: wind.id, kind: "wind", hour: at("2025-01-01T05:00"), mwh: 12.5 }]);
  });

  it("follow the operator's clock, with 23 and 25 hours when it changes", () => {
    const rows = wholeHours(2025, year([wind], ["2025-03-30", "2025-10-26"], { [wind.id]: { "2025-03-30T00:00": 1 } }));
    const ofDay = (from: string, to: string) => rows.filter(({ hour }) => hour >= at(from) && hour < at(to)).length;
    expect(ofDay("2025-03-30T00:00", "2025-03-30T23:00")).toBe(23);
    expect(ofDay("2025-10-25T23:00", "2025-10-27T00:00")).toBe(25);
    expect(rows).toHaveLength(48);
  });

  it("leave out days that the files do not cover, and days of another year", () => {
    const cuts = { "2025-01-01T05:00": 1, "2025-01-02T05:00": 2, "2024-12-31T05:00": 3 };
    const rows = wholeHours(2025, year([wind], ["2024-12-31", "2025-01-01"], { [wind.id]: cuts }));
    expect(rows.map(({ mwh }) => mwh).filter(Boolean)).toEqual([1]);
  });

  it("have a region only in the months in which the operator's file has it", () => {
    const mixed = { id: "nem-sa-mixed", country: "AUS", kind: "mixed" as const, to: "2020-08" };
    const split = { id: "nem-sa-wind", country: "AUS", kind: "wind" as const, from: "2020-09" };
    const rows = wholeHours(2020, year([mixed, split], ["2020-08-01", "2020-09-01"], { "nem-sa-mixed": { "2020-08-01T01:00": 1 }, "nem-sa-wind": { "2020-09-01T01:00": 1 } }));
    const atNoon = rows.map(({ region, hour }) => `${region} ${new Date(hour).toISOString().slice(0, 13)}`).filter((row) => row.endsWith("T12"));
    expect(atNoon).toEqual(["nem-sa-mixed 2020-08-01T12", "nem-sa-wind 2020-09-01T12"]);
  });

  it("have no rows for a region without a plant, which is one without a cut all year", () => {
    const tasmania = { id: "nem-tas-solar", country: "AUS", kind: "solar" as const };
    expect(wholeHours(2025, year([tasmania], ["2025-01-01"], { "nem-tas-solar": { "2025-01-01T01:00": 0 } }))).toEqual([]);
    expect(wholeHours(2025, year([tasmania], ["2025-01-01"], {}))).toEqual([]);
  });
});

describe("a half hour in ONS's files", () => {
  it("is Brasília time, three hours behind UTC all year", () => {
    expect(new Date(brasiliaHour("2025-01-31 23:30:00")).toISOString()).toBe("2025-02-01T02:00:00.000Z");
    expect(new Date(brasiliaHour("2025-07-01 00:00:00")).toISOString()).toBe("2025-07-01T03:00:00.000Z");
  });
});
