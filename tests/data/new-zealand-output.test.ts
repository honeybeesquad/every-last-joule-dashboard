import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  buildNewZealandOutput,
  newestThirtyDays,
  nzTradingPeriodUtc,
  parseEmiGenerationCsv,
} from "../../src/data/new-zealand-output.json";

const __dirname = dirname(fileURLToPath(import.meta.url));
const csv = readFileSync(join(__dirname, "../fixtures/new-zealand-sample.csv"), "utf8");

describe("parseEmiGenerationCsv", () => {
  it("adds up the half hours of each fuel by UTC hour, without the hydro plants", () => {
    const { wind, solar, geo } = parseEmiGenerationCsv(csv);
    // 00:00 on 1 April is still daylight time, UTC+13.
    expect(wind[0]).toEqual({ utcTimestamp: "2026-03-31T11:00:00.000Z", mw: 3 });
    expect(geo[0].mw).toBe(10);
    expect(solar.every((point) => point.mw === 0)).toBe(true);
  });

  it("keeps each fuel's own hours, with zero where a fuel did not generate", () => {
    const output = parseEmiGenerationCsv(
      [
        "Fuel_Code,Trading_Date,TP1,TP2,TP25,TP26",
        "Wind,2026-07-01,1000,1000,1000,1000",
        "Solar,2026-07-01,0,0,2000,2000",
        "Geo,2026-07-01,3000,3000,3000,3000",
      ].join("\n"),
    );
    // Midnight and noon on standard time, UTC+12.
    const hours = ["2026-06-30T12:00:00.000Z", "2026-07-01T00:00:00.000Z"];
    for (const points of Object.values(output)) expect(points.map((p) => p.utcTimestamp)).toEqual(hours);
    expect(output.solar.map((p) => p.mw)).toEqual([0, 4]);
    expect(output.wind.map((p) => p.mw)).toEqual([2, 2]);
  });
});

describe("newestThirtyDays", () => {
  /** A monthly file with the same output (kWh) in every half hour. */
  const month = (yearMonth: string, days: number, kwh: { wind: number; solar: number; geo: number }) => {
    const periods = Array.from({ length: 48 }, (_, i) => `TP${i + 1}`);
    const rows = Array.from({ length: days }, (_, i) => {
      const date = `${yearMonth}-${String(i + 1).padStart(2, "0")}`;
      return Object.entries(kwh).map(([fuel, value]) =>
        [fuel[0].toUpperCase() + fuel.slice(1), date, ...periods.map(() => value)].join(","));
    });
    return parseEmiGenerationCsv([["Fuel_Code", "Trading_Date", ...periods].join(","), ...rows.flat()].join("\n"));
  };
  const october = month("2026-10", 31, { wind: 9_000, solar: 9_000, geo: 9_000 });
  const november = month("2026-11", 30, { wind: 500_000, solar: 100_000, geo: 400_000 });
  const now = new Date("2026-12-24T22:00:00Z");

  it("counts 30 days of the two monthly files, not all 61", () => {
    const { wind, solar, geo } = buildNewZealandOutput(newestThirtyDays([october, november]), now);
    // 720 h × 1, 0.2 and 0.8 GW, with nothing left of October.
    expect(wind.generationTotalTWh).toBeCloseTo(0.72, 9);
    expect(solar.generationTotalTWh).toBeCloseTo(0.144, 9);
    expect(geo.generationTotalTWh).toBeCloseTo(0.576, 9);
    expect(geo.lastUpdated).toBe("2026-11-30T10:00:00.000Z");
    // Read just now, although the newest hour is weeks old.
    expect(geo.lastSuccessAt).toBe(now.toISOString());
  });

  it("serves no waste", () => {
    for (const region of Object.values(buildNewZealandOutput(newestThirtyDays([october, november]), now))) {
      expect(region).toMatchObject({ wasteStatus: "unpublished", totalTWh: 0, peakGW: 0, confidenceTier: "T3-modelled" });
    }
  });

  it("is out of date once a month's file is overdue", () => {
    const wind = (at: string) => buildNewZealandOutput(newestThirtyDays([october, november]), new Date(at)).wind;
    expect(wind("2027-02-20T00:00:00Z").sourceStatus).toBe("cached");
    expect(wind("2027-02-25T00:00:00Z")).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: "2026-11-30T10:00:00.000Z" });
  });

  it("stops, so the last good snapshot is served, when the files hold too few days", () => {
    expect(() => newestThirtyDays([month("2026-11", 20, { wind: 1, solar: 1, geo: 1 })])).toThrow(/480 hours of data in 30 days/);
    expect(() => newestThirtyDays([])).toThrow(/0 hours of data/);
    expect(() => newestThirtyDays([month("2026-11", 30, { wind: 1, solar: 0, geo: 1 })])).toThrow(/no solar output/);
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
