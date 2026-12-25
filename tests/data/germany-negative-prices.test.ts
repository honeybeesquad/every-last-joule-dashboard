import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildGermanyRegions,
  JANUARY_TO_OCTOBER_2026,
  loadGermanyNegativePrices,
} from "../../src/data/germany-negative-prices.json.js";
import { SMARD_PRICES, SMARD_SERIES } from "../../src/lib/smard.js";

const HOUR = 3_600_000;
const NOW = new Date("2026-06-01T01:30:00Z");
const START = Date.parse("2026-05-02T00:00:00Z");

const steady = (value: number) => new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, value]));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the loss rates", () => {
  it("give back the volumes of the published estimate", () => {
    const regions = buildGermanyRegions({ wind: steady(1_000), solar: steady(1_000) }, steady(-1), NOW);
    for (const fuel of ["wind", "solar"] as const) {
      const { lost, output } = JANUARY_TO_OCTOBER_2026[fuel];
      expect(regions[`germany-negative-prices-${fuel}`].totalTWh * (output / 0.72)).toBeCloseTo(lost, 12);
    }
  });
});

describe("the loader", () => {
  /** SMARD with the same value in every hour of a series. */
  const smard = (values: Record<number, number>) => {
    const first = Date.parse("2026-04-26T22:00:00Z");
    vi.stubGlobal("fetch", async (url: string) => {
      const [, series, start] = /chart_data\/(\d+)\/[^/]+\/(?:index_hour|.*_hour_(\d+))\.json$/.exec(url)!;
      return Response.json(start === undefined
        ? { timestamps: Array.from({ length: 6 }, (_, i) => first + i * 168 * HOUR) }
        : { series: Array.from({ length: 168 }, (_, i) => [Number(start) + i * HOUR, values[Number(series)]]) });
    });
  };

  it("counts wind on land and at sea, for the 30 days up to yesterday", async () => {
    smard({
      [SMARD_PRICES.germany]: -10,
      [SMARD_SERIES.offshoreWind]: 2_000,
      [SMARD_SERIES.onshoreWind]: 9_000,
      [SMARD_SERIES.solar]: 7_000,
    });
    const regions = await loadGermanyNegativePrices(NOW);
    const { wind, solar } = JANUARY_TO_OCTOBER_2026;
    expect(regions["germany-negative-prices-wind"].generationTotalTWh).toBeCloseTo((720 * 11_000) / 1e6, 12);
    expect(regions["germany-negative-prices-wind"].totalTWh).toBeCloseTo((720 * 11_000 * wind.lost) / wind.output / 1e6, 12);
    expect(regions["germany-negative-prices-solar"].totalTWh).toBeCloseTo((720 * 7_000 * solar.lost) / solar.output / 1e6, 12);
    expect(regions["germany-negative-prices-solar"].lastUpdated).toBe("2026-05-31T23:00:00.000Z");
    expect(Object.values(regions).map((region) => region.annualWasteTWh)).toEqual([2.11, 0.63]);
  });
});
