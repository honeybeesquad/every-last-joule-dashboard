import { describe, expect, it } from "vitest";
import { buildGbSolar, parseSolarGeneration, SCOTLAND_SOLAR_SHARE } from "../../src/data/gb-solar.json";
import type { CurtailmentPoint } from "../../src/lib/types";

const HEADER = "SETTLEMENT_DATE,SETTLEMENT_PERIOD,EMBEDDED_SOLAR_GENERATION,FORECAST_ACTUAL_INDICATOR";

/** 5 GW for the half hour from noon on each of `count` days up to 23 December 2026. */
const daysTo23December = (count: number): CurtailmentPoint[] =>
  Array.from({ length: count * 48 }, (_, i) => ({
    utcTimestamp: new Date(Date.parse("2026-12-24T00:00:00Z") - (count * 48 - i) * 1_800_000).toISOString(),
    mw: i % 48 === 24 ? 5_000 : 0,
    intervalHours: 0.5,
  }));
const NOW = new Date("2026-12-24T12:00:00Z");

describe("Great Britain solar", () => {
  it("reads measured half hours and leaves the forecasts out", () => {
    const points = parseSolarGeneration([HEADER, "2026-12-23,25,2100,A", "2026-12-23,26,,A", "2026-12-25,25,900,F"].join("\n"));
    expect(points).toEqual([{ utcTimestamp: "2026-12-23T12:00:00.000Z", mw: 2100, intervalHours: 0.5 }]);
  });

  it("carries generation and no waste, 4% of it in Scotland", () => {
    const rows = buildGbSolar(daysTo23December(53), NOW); // the file goes back to the first of last month
    const [scotland, englandWales] = [rows["gb-scotland-solar"], rows["gb-england-wales-solar"]];
    for (const row of [scotland, englandWales]) {
      expect(row).toMatchObject({ wasteStatus: "unpublished", totalTWh: 0, confidenceTier: "T3-modelled", sourceStatus: "cached" });
    }
    // 5 GW for half an hour on 30 days is 0.075 TWh.
    expect(scotland.generationTotalTWh! + englandWales.generationTotalTWh!).toBeCloseTo(0.075, 9);
    expect(scotland.generationTotalTWh! / 0.075).toBeCloseTo(SCOTLAND_SOLAR_SHARE, 9);
  });

  it("throws when days are missing, but not on 1 March, when the file holds 28", () => {
    const month = daysTo23December(30);
    const without = (days: number) => [...month.slice(0, 10 * 48), ...month.slice((10 + days) * 48)];
    expect(() => buildGbSolar(daysTo23December(28), NOW)).not.toThrow();
    expect(() => buildGbSolar(without(3), NOW)).not.toThrow();
    expect(() => buildGbSolar(without(4), NOW)).toThrow(/1248 half hours .* need 1296/);
    expect(() => buildGbSolar([], NOW)).toThrow(/0 half hours/);
  });

  it("says so once NESO has stopped writing the file", () => {
    const status = (now: string) => Object.values(buildGbSolar(daysTo23December(30), new Date(now))).map((row) => row.sourceStatus);
    expect(status("2026-12-26T12:00:00Z")).toEqual(["cached", "cached"]);
    expect(status("2026-12-27T12:00:00Z")).toEqual(["degraded", "degraded"]);
  });
});
