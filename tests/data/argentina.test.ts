import { describe, expect, it } from "vitest";
import { argentinaGenerationTWh, buildArgentinaData, CAMMESA_INTERVAL_HOURS } from "../../src/data/argentina.json";
import type { CurtailmentPoint } from "../../src/lib/types";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { relayFreshness, RELAY_STALENESS_THRESHOLD_DAYS } from "../../src/lib/freshness";

// The abed relay appends to this file daily, so derive what the loader should
// say from the file instead of pinning the June 2026 week.
function csvWindow(): { last: string; spanDays: number } {
  const stamps = readFileSync(join(process.cwd(), "data/historical/argentina-cammesa.csv"), "utf8")
    .trim().split("\n").slice(1).map((l) => Date.parse(l.split(",")[0])).filter(Number.isFinite);
  const max = stamps.reduce((m, t) => (t > m ? t : m), -Infinity);
  const inWindow = stamps.filter((t) => t > max - 30 * 86_400_000);
  return {
    last: new Date(max).toISOString().replace(".000Z", "Z"),
    spanDays: (max - inWindow.reduce((m, t) => (t < m ? t : m), Infinity)) / 86_400_000,
  };
}

describe("argentina loader", () => {
  it("spreads the published loss of a year and has the output of 30 days from the relay file", async () => {
    const data = await buildArgentinaData();
    const win = csvWindow();
    expect(data.regionId).toBe("argentina");
    expect(data.profile).toHaveLength(24);
    expect(data.latestProfile).toBeNull();
    expect(data.totalTWh).toBeCloseTo((0.403 * 30) / 365, 6);
    expect(data.wasteStatus).toBeUndefined();
    expect(data.generationBasis).toBe("anchor-implied");
    expect(data.sourceNote).toMatch(/403 GWh of wind and solar output in 2023/);
    expect(data.sourceNote).toMatch(/In 2023 nearly all of it was wind/);
    expect(data.generationProfile).toHaveLength(24);
    expect(data.confidenceTier).toBe("T3-modelled");
    expect(data.lastUpdated).toBe(win.last);
    expect(data.sourceStatus).toBe(relayFreshness(win.last, new Date(), RELAY_STALENESS_THRESHOLD_DAYS));
    // Treating each 5-minute row as an hour counted the June week at about 4.3 TWh;
    // a full month of Argentine wind and solar is about 2.3 TWh.
    expect(data.generationTotalTWh!).toBeGreaterThan(0);
    expect(data.generationTotalTWh!).toBeLessThan(4);
    if (win.spanDays < 25) {
      const fromProfile = (data.generationProfile!.reduce((sum, gw) => sum + gw, 0) * 30) / 1000;
      expect(data.generationTotalTWh).toBeCloseTo(fromProfile, 6);
      expect(data.sourceNote).toMatch(/diurnal mean extended across 30 days/);
    } else {
      expect(data.sourceNote).not.toMatch(/diurnal mean extended/);
    }
  });

  it("puts the solar part of the loss in the daylight of Cuyo and spreads the wind part evenly", async () => {
    const { profile, fuelShare, fuelProfiles } = await buildArgentinaData();
    const { solar, wind } = fuelProfiles!;
    const day = (gw: number[]) => gw.reduce((sum, value) => sum + value, 0);
    expect(fuelShare!.solar! + fuelShare!.wind!).toBeCloseTo(1, 10);
    expect(day(solar!) / day(profile)).toBeCloseTo(fuelShare!.solar!, 10);
    expect(new Set(wind!).size).toBe(1);
    expect(solar!.indexOf(Math.max(...solar!))).toBe(16);
    expect(solar![4]).toBe(0);
    profile.forEach((gw, hour) => expect(gw).toBeCloseTo(solar![hour] + wind![hour], 12));
  });

  it("sums a 30-day window at 5 minutes, not as one hour per row", () => {
    const points: CurtailmentPoint[] = [];
    const start = Date.parse("2026-01-01T00:00:00Z");
    // 30 days of 5-minute rows at a flat 1,200 MW. True energy is 1,200 MW × 720 h.
    const steps = 30 * 24 * 12;
    for (let i = 0; i < steps; i++) {
      points.push({
        utcTimestamp: new Date(start + i * 5 * 60 * 1000).toISOString(),
        mw: 1200,
      });
    }
    const twh = argentinaGenerationTWh(points);
    const trueTwh = (1200 * 30 * 24) / 1_000_000;
    const hourMiscount = trueTwh / CAMMESA_INTERVAL_HOURS;
    expect(twh).toBeCloseTo(trueTwh, 4);
    expect(hourMiscount / twh).toBeCloseTo(12, 4);
  });
});
