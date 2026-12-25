/**
 * California and the two balancing authorities of the Southwest Power Pool have
 * the operator's own count of what was cut, with the EIA's output beside it.
 * Until December 2026 an output times a rate stood in when the count of
 * California or SPP was out of reach, under the same label as the count.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { measuredWithOutput } from "../src/lib/eia-iso.js";
import type { RegionData } from "../src/lib/types.js";

const record = (regionId: string, extra: Partial<RegionData> = {}): RegionData => ({
  regionId, profile: Array(24).fill(0), latestProfile: null, totalTWh: 0, peakGW: 0,
  lastUpdated: "2026-12-24T00:00:00Z", lastSuccessAt: "2026-12-24T00:00:00Z", sourceNote: "", ...extra,
});
const count = {
  wind: record("grid-wind", { totalTWh: 0.9, sourceNote: "counted" }),
  solar: record("grid-solar", { totalTWh: 0.1, sourceNote: "counted" }),
};
const output = {
  wind: record("grid-wind", { generationProfile: Array(24).fill(12), generationTotalTWh: 9.2, wasteStatus: "unpublished", sourceNote: "output" }),
  solar: record("grid-solar"),
};

let warned: string[];
beforeEach(() => {
  warned = [];
  vi.spyOn(console, "warn").mockImplementation((text: string) => void warned.push(text));
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("measuredWithOutput", () => {
  it("sets the output beside the count, and takes nothing else from it", async () => {
    const { wind, solar } = await measuredWithOutput("Grid", Promise.resolve(count), Promise.resolve(output));
    expect(wind).toEqual({
      ...count.wind, generationProfile: Array(24).fill(12), generationTotalTWh: 9.2, generationBasis: "measured-independent",
    });
    // No output for solar, so no basis for a share either.
    expect(solar).toEqual(count.solar);
    expect(warned).toEqual([]);
  });

  it("takes a month without any output for a gap in the feed, not for an output of zero", async () => {
    const gap = { ...output, solar: record("grid-solar", { generationProfile: Array(24).fill(0), generationTotalTWh: 0 }) };
    const { solar } = await measuredWithOutput("Grid", Promise.resolve(count), Promise.resolve(gap));
    expect(solar).toEqual(count.solar);
  });

  it("serves the count alone when the output is out of reach, and says so", async () => {
    const served = await measuredWithOutput("Grid", Promise.resolve(count), Promise.reject(new Error("no key")));
    expect(served).toEqual(count);
    expect(warned).toEqual(["Grid EIA-930 output unavailable, measured curtailment only: no key"]);
  });

  it("throws when the count is out of reach, so that the last count is served", async () => {
    await expect(measuredWithOutput("Grid", Promise.reject(new Error("404")), Promise.resolve(output)))
      .rejects.toThrow("Grid measured curtailment unavailable: 404");
  });
});
