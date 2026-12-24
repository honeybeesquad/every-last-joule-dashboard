import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  buildNewZealandData,
  buildNewZealandPerFuelData,
  nzTradingPeriodUtc,
  parseEmiGenerationCsv,
} from "../../src/data/new-zealand.json";

const __dirname = dirname(fileURLToPath(import.meta.url));
const csv = readFileSync(join(__dirname, "../fixtures/new-zealand-sample.csv"), "utf8");

describe("new zealand parser", () => {
  it("aggregates wind/solar/geothermal trading periods and applies 1.3%", () => {
    const { points } = parseEmiGenerationCsv(csv);
    expect(points[0].utcTimestamp).toBe("2026-03-31T11:00:00.000Z");
    expect(points[0].mw).toBeCloseTo(((1000 + 2000 + 5000 + 5000) / 1000) * 0.013, 6);
  });

  it("builds RegionData", () => {
    expect(buildNewZealandData(parseEmiGenerationCsv(csv)).regionId).toBe("new-zealand");
  });

  it("emits per-fuel MW totals", () => {
    const { windMwTotal, solarMwTotal, geoMwTotal } = parseEmiGenerationCsv(csv);
    expect(windMwTotal).toBeGreaterThanOrEqual(0);
    expect(solarMwTotal).toBeGreaterThanOrEqual(0);
    expect(geoMwTotal).toBeGreaterThanOrEqual(0);
    expect(windMwTotal + solarMwTotal + geoMwTotal).toBeGreaterThan(0);
  });

  it("keeps each fuel's own hours, with zero where a fuel did not generate", () => {
    const parsed = parseEmiGenerationCsv(
      [
        "Fuel_Code,Trading_Date,TP1,TP2,TP25,TP26",
        "Wind,2026-07-01,1000,1000,1000,1000",
        "Solar,2026-07-01,0,0,2000,2000",
        "Geo,2026-07-01,3000,3000,3000,3000",
      ].join("\n"),
    );
    // Midnight and noon on standard time, UTC+12.
    const hours = ["2026-06-30T12:00:00.000Z", "2026-07-01T00:00:00.000Z"];
    for (const points of [parsed.windPoints, parsed.solarPoints, parsed.geoPoints]) {
      expect(points.map((p) => p.utcTimestamp)).toEqual(hours);
    }
    expect(parsed.solarPoints[0].mw).toBe(0);
    expect(parsed.solarPoints[1].mw).toBeCloseTo(4 * 0.013, 9);

    const { wind, solar } = buildNewZealandPerFuelData(parsed);
    expect(solar.profile[12]).toBe(0);
    expect(solar.profile[0]).toBeGreaterThan(0);
    expect(wind.profile[12]).toBeCloseTo(wind.profile[0], 12);
  });
});

describe("EMI trading periods", () => {
  it("start at local midnight, on standard and on daylight time", () => {
    expect(nzTradingPeriodUtc("2026-07-01", 1)).toBe("2026-06-30T12:00:00.000Z");
    expect(nzTradingPeriodUtc("2026-12-24", 1)).toBe("2026-12-23T11:00:00.000Z");
    expect(nzTradingPeriodUtc("24/12/2026", 48)).toBe("2026-12-24T10:30:00.000Z");
  });

  it("run on without a gap across both clock changes", () => {
    // 5 April 2026 has 25 hours and 27 September 2026 has 23.
    expect(nzTradingPeriodUtc("2026-04-05", 50)).toBe("2026-04-05T11:30:00.000Z");
    expect(nzTradingPeriodUtc("2026-04-06", 1)).toBe("2026-04-05T12:00:00.000Z");
    expect(nzTradingPeriodUtc("2026-09-27", 46)).toBe("2026-09-27T10:30:00.000Z");
    expect(nzTradingPeriodUtc("2026-09-28", 1)).toBe("2026-09-27T11:00:00.000Z");
  });
});
