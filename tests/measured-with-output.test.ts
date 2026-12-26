/**
 * California and the two balancing authorities of the Southwest Power Pool have
 * the operator's own count of what was cut, with the EIA's output beside it.
 * Until December 2026 an output times a rate stood in when the count of
 * California or SPP was out of reach, under the same label as the count.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { measuredWithOutput } from "../src/lib/eia-iso.js";
import type { CurtailmentPoint, RegionData } from "../src/lib/types.js";

const record = (regionId: string, extra: Partial<RegionData> = {}): RegionData => ({
  regionId, profile: Array(24).fill(0), latestProfile: null, totalTWh: 0, peakGW: 0,
  lastUpdated: "2026-12-24T00:00:00Z", lastSuccessAt: "2026-12-24T00:00:00Z", sourceNote: "", ...extra,
});
const count = {
  wind: record("grid-wind", { totalTWh: 0.9, sourceNote: "counted" }),
  solar: record("grid-solar", { totalTWh: 0.1, sourceNote: "counted" }),
};
/** Hourly points from 25 November 2026 on, one for each value. */
const hourly = (mw: number[]): CurtailmentPoint[] =>
  mw.map((value, i) => ({ utcTimestamp: new Date(Date.UTC(2026, 10, 25, i)).toISOString(), mw: value }));
const days = (n: number, mw: number): number[] => Array(n * 24).fill(mw);
const output = { wind: hourly(days(30, 12_000)), solar: hourly([]) };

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
      ...count.wind, generationProfile: Array(24).fill(12), generationTotalTWh: 8.64, generationBasis: "measured-independent",
    });
    // No output for solar, so no basis for a share either.
    expect(solar).toEqual(count.solar);
    expect(warned).toEqual(["Grid solar EIA-930 output has 0 of 720 hours, measured curtailment only"]);
  });

  it.each([
    ["the EIA is two days behind", days(28, 12_000)],
    ["two days in the middle are zeros", [...days(10, 12_000), ...days(2, 0), ...days(18, 12_000)]],
    ["its last day and the unfinished one after it are zeros", [...days(28, 12_000), ...days(1, 0), ...Array(6).fill(0)]],
  ])("brings the output to 30 days, as the loss is, when %s", async (_, mw) => {
    const { wind } = await measuredWithOutput("Grid", Promise.resolve(count), Promise.resolve({ ...output, wind: hourly(mw) }));
    expect(wind.generationTotalTWh).toBeCloseTo(8.64, 9);
    expect(wind.generationProfile).toEqual(Array(24).fill(12));
  });

  it("counts the hours after dark at the end of the window, which are zeros but no gap", async () => {
    const solar = hourly([...days(29, 6_000), ...Array(6).fill(0)]);
    const served = await measuredWithOutput("Grid", Promise.resolve(count), Promise.resolve({ ...output, solar }));
    // 30 times the mean day, whose first six hours have a zero among their 30 values.
    expect(served.solar.generationTotalTWh).toBeCloseTo((30 * (18 * 6 + 6 * 6 * (29 / 30))) / 1_000, 9);
  });

  it.each([
    ["has only ten days", days(10, 6_000), 240],
    ["has ten days, and zeros for the others", [...days(10, 6_000), ...days(20, 0)], 240],
    ["is a month of zeros", days(30, 0), 0],
  ])("serves the count alone when the output %s", async (_, mw, held) => {
    const served = await measuredWithOutput("Grid", Promise.resolve(count), Promise.resolve({ ...output, solar: hourly(mw) }));
    expect(served.solar).toEqual(count.solar);
    expect(warned).toEqual([`Grid solar EIA-930 output has ${held} of 720 hours, measured curtailment only`]);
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
