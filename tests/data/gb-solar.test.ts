import { describe, expect, it } from "vitest";
import { buildGbSolar, parseSolarGeneration, SCOTLAND_SOLAR_SHARE } from "../../src/data/gb-solar.json";
import type { CurtailmentPoint } from "../../src/lib/types";

const HEADER = "SETTLEMENT_DATE,SETTLEMENT_PERIOD,EMBEDDED_SOLAR_GENERATION,FORECAST_ACTUAL_INDICATOR";

describe("Great Britain solar", () => {
  it("reads measured half hours and leaves the forecasts out", () => {
    const points = parseSolarGeneration([HEADER, "2026-12-23,25,2100,A", "2026-12-23,26,,A", "2026-12-25,25,900,F"].join("\n"));
    expect(points).toEqual([{ utcTimestamp: "2026-12-23T12:00:00.000Z", mw: 2100, intervalHours: 0.5 }]);
  });

  it("carries generation and no waste, 4% of it in Scotland", () => {
    const points: CurtailmentPoint[] = Array.from({ length: 30 * 48 }, (_, i) => ({
      utcTimestamp: new Date(Date.parse("2026-11-24T00:00:00Z") + i * 1_800_000).toISOString(),
      mw: i % 48 === 24 ? 5_000 : 0,
      intervalHours: 0.5,
    }));
    const rows = buildGbSolar(points);
    const [scotland, englandWales] = [rows["gb-scotland-solar"], rows["gb-england-wales-solar"]];
    for (const row of [scotland, englandWales]) {
      expect(row).toMatchObject({ wasteStatus: "unpublished", totalTWh: 0, confidenceTier: "T3-modelled" });
    }
    // 5 GW for half an hour on 30 days is 0.075 TWh.
    expect(scotland.generationTotalTWh! + englandWales.generationTotalTWh!).toBeCloseTo(0.075, 9);
    expect(scotland.generationTotalTWh! / 0.075).toBeCloseTo(SCOTLAND_SOLAR_SHARE, 9);
  });
});
