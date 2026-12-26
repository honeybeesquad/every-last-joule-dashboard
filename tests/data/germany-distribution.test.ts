import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildDistributionRegions,
  loadGermanyDistribution,
  lossRates,
  QUARTERS,
} from "../../src/data/germany-distribution.json.js";
import { SMARD_SERIES } from "../../src/lib/smard.js";

const HOUR = 3_600_000;
const NOW = new Date("2026-12-25T01:30:00Z");

/** The same output in every hour from `from` until `to`, for wind, and from 08:00 to 14:00 for solar. */
function steadyOutput(from: string, to: string) {
  const wind = new Map<number, number>();
  const solar = new Map<number, number>();
  for (let t = Date.parse(from); t < Date.parse(to); t += HOUR) {
    const hour = new Date(t).getUTCHours();
    wind.set(t, 10_000);
    solar.set(t, hour >= 8 && hour < 14 ? 5_000 : 0);
  }
  return { wind, solar };
}

describe("the loss rates", () => {
  it("give back the volume that the regulator counted in each quarter", () => {
    const volumes = QUARTERS.map((q) => {
      const rates = lossRates(q);
      return rates.wind * q.output.wind * 1000 + rates.solar * q.output.solar * 1000;
    });
    expect(volumes.map(Math.round)).toEqual([753, 1093, 989, 740]);
  });

  it("put most of it on solar in the summer and on wind in the winter", () => {
    const solarShare = QUARTERS.map((q) => (lossRates(q).solar * q.output.solar * 1000) / q.distributionCut);
    expect(solarShare.map((s) => Math.round(s * 100))).toEqual([25, 72, 65, 13]);
  });
});

describe("Germany's distribution grids", () => {
  it("lose the share of the same quarter, hour by hour", () => {
    const regions = buildDistributionRegions(steadyOutput("2026-11-25T00:00:00Z", "2026-12-25T00:00:00Z"), NOW);
    const [, , , fourth] = QUARTERS.map(lossRates);
    const wind = regions["germany-distribution-wind"];
    const solar = regions["germany-distribution-solar"];
    expect(wind.totalTWh).toBeCloseTo((720 * 10_000 * fourth.wind) / 1e6, 9);
    expect(wind.profile[3]).toBeCloseTo(10 * fourth.wind, 9);
    expect(solar.totalTWh).toBeCloseTo((180 * 5_000 * fourth.solar) / 1e6, 9);
    expect(solar.profile[3]).toBe(0);
    expect(solar.profile[11]).toBeCloseTo(5 * fourth.solar, 9);
    expect(wind).toMatchObject({ sourceStatus: "live", lastUpdated: "2026-12-24T23:00:00.000Z" });
    expect(wind.sourceNote).toContain("1.8% in quarter 4 of 2025");
  });

  it("carry the output they are worked out from, which is no measure of the share lost", () => {
    const { "germany-distribution-solar": solar } =
      buildDistributionRegions(steadyOutput("2026-11-25T00:00:00Z", "2026-12-25T00:00:00Z"), NOW);
    expect(solar.generationBasis).toBe("derived-from-generation");
    expect(solar.generationTotalTWh).toBeCloseTo((180 * 5_000) / 1e6, 9);
    expect(solar.generationProfile?.[11]).toBeCloseTo(5, 9);
    expect(solar.generationProfile?.[3]).toBe(0);
  });

  it("change the rate where a new quarter starts", () => {
    const [first, , , fourth] = QUARTERS.map(lossRates);
    const { "germany-distribution-solar": solar } = buildDistributionRegions(
      steadyOutput("2026-12-15T00:00:00Z", "2027-01-14T00:00:00Z"),
      new Date("2027-01-14T01:30:00Z"),
    );
    expect(solar.totalTWh).toBeCloseTo((6 * 5_000 * (17 * fourth.solar + 13 * first.solar)) / 1e6, 9);
    expect(solar.sourceNote).toContain("1.2% in quarter 4 of 2025, 1.6% in quarter 1 of 2026");
  });

  it("refuse a short window, and say so when SMARD has stopped", () => {
    expect(() => buildDistributionRegions(steadyOutput("2026-12-05T00:00:00Z", "2026-12-25T00:00:00Z"), NOW))
      .toThrow("a 30-day total needs 660");
    const late = buildDistributionRegions(
      steadyOutput("2026-11-20T00:00:00Z", "2026-12-20T00:00:00Z"),
      NOW,
    );
    expect(late["germany-distribution-wind"].sourceStatus).toBe("degraded");
  });
});

describe("the loader", () => {
  const asked: string[] = [];
  /** SMARD's weekly files, with 1 GW in each hour, and no solar from `solarEnd` on. */
  function stubSmard(solarEnd = Infinity) {
    const week = Date.parse("2026-10-25T23:00:00Z");
    const weeks = Array.from({ length: 10 }, (_, i) => week + i * 168 * HOUR);
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      const start = Number(/_hour_(\d+)\.json$/.exec(url)?.[1]);
      const isSolar = url.includes(`/${SMARD_SERIES.solar}/`);
      const hours = Array.from({ length: 168 }, (_, i) => start + i * HOUR);
      const body = url.endsWith("index_hour.json")
        ? { timestamps: weeks }
        : { series: hours.map((t) => [t, isSolar && t >= solarEnd ? null : 1_000]) };
      return new Response(JSON.stringify(body), { status: 200 });
    });
  }
  afterEach(() => {
    asked.length = 0;
    vi.unstubAllGlobals();
  });

  it("reads Germany as a whole for the 30 days up to yesterday", async () => {
    stubSmard();
    const { "germany-distribution-wind": wind } = await loadGermanyDistribution(NOW);
    expect(asked.every((url) => url.includes("/DE/"))).toBe(true);
    expect(wind.lastUpdated).toBe("2026-12-24T23:00:00.000Z");
    expect(wind.totalTWh).toBeCloseTo((720 * 1_000 * lossRates(QUARTERS[3]).wind) / 1e6, 9);
  });

  it("still has 30 days of solar when SMARD is a day late with it", async () => {
    stubSmard(Date.parse("2026-12-24T00:00:00Z"));
    const { "germany-distribution-solar": solar } = await loadGermanyDistribution(NOW);
    expect(solar.lastUpdated).toBe("2026-12-23T23:00:00.000Z");
    expect(solar.generationTotalTWh).toBeCloseTo(0.72, 9);
    expect(solar.totalTWh).toBeCloseTo((solar.profile.reduce((sum, gw) => sum + gw, 0) * 30) / 1000, 9);
  });
});
