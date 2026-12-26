import { describe, expect, it } from "vitest";
import {
  solarProfile,
  windLossProfile,
  windProfile,
  hydroProfile,
  buildTypicalSolarRegion,
  buildTypicalWindRegion,
  buildTypicalHydroRegion,
  seasonalScaleFactor,
  hydroSeasonalProfile,
  HYDRO_SEASONAL_SHARES,
} from "../src/lib/typical-profiles";

describe("typical profiles", () => {
  it("scales solar profile area to the requested annual TWh", () => {
    const profile = solarProfile(16.5, 5.9);
    const annualTWh = (profile.reduce((sum, gw) => sum + gw, 0) * 365) / 1000;
    expect(annualTWh).toBeCloseTo(5.9, 6);
  });

  it("peaks around the configured UTC solar noon", () => {
    const profile = solarProfile(16.5, 5.9);
    const peakHour = profile.indexOf(Math.max(...profile));
    expect(peakHour).toBe(16);
  });

  it("builds a RegionData payload for the Atacama fallback", () => {
    const region = buildTypicalSolarRegion("atacama", 16.5, 5.9, "test source");
    expect(region.regionId).toBe("atacama");
    expect(region.profile).toHaveLength(24);
    expect(region.totalTWh).toBeCloseTo((5.9 * 30) / 365, 6);
    expect(region.peakGW).toBeGreaterThan(0);
  });

  it("scales wind and hydro profiles to annual TWh", () => {
    const wind = windProfile(3, 0.5);
    const hydro = hydroProfile(10);
    expect((wind.reduce((sum, gw) => sum + gw, 0) * 365) / 1000).toBeCloseTo(0.5, 6);
    expect((hydro.reduce((sum, gw) => sum + gw, 0) * 365) / 1000).toBeCloseTo(10, 6);
  });

  it("puts a share of the lost wind around solar noon and the rest when the wind blows", () => {
    const year = (profile: number[]) => (profile.reduce((sum, gw) => sum + gw, 0) * 365) / 1000;
    const day = windLossProfile(15, 5, 0.55, 2);
    expect(year(day)).toBeCloseTo(2, 10);
    // Noon at 05:00 is the edge of two hours, and the wind is weakest at 03:00.
    expect(day.indexOf(Math.max(...day))).toBe(5);
    // At night only the part that follows the wind is left.
    expect(day[15]).toBeCloseTo(0.45 * windProfile(15, 2)[15], 10);
    expect(windLossProfile(15, 5, 0, 2)).toEqual(windProfile(15, 2));
    expect(windLossProfile(15, 5, 1, 2)).toEqual(solarProfile(5, 2));
  });

  it("builds wind and hydro RegionData payloads with null latest profiles", () => {
    const wind = buildTypicalWindRegion("argentina", 3, 0.5, "test source");
    const hydro = buildTypicalHydroRegion("china-hunan-hydro", 10, "test source");
    expect(wind.profile).toHaveLength(24);
    expect(hydro.profile).toHaveLength(24);
    expect(wind.latestProfile).toBeNull();
    expect(hydro.latestProfile).toBeNull();
    expect(hydro.profile.every((v) => v === hydro.profile[0])).toBe(true);
  });

  describe("overnight (geothermal) profile", () => {
    it("is zero outside the window and non-zero inside", async () => {
      const { overnightProfile } = await import("../src/lib/typical-profiles");
      const p = overnightProfile(23.5, 2.5, 0.669);
      // Hours outside [21, 02] should all be zero.
      for (const hr of [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]) {
        expect(p[hr]).toBe(0);
      }
      // Hours inside the window should have positive values.
      expect(p[23]).toBeGreaterThan(0);
      expect(p[0]).toBeGreaterThan(0);
    });

    it("scales the full 24-hour profile to the requested annual TWh", async () => {
      const { overnightProfile } = await import("../src/lib/typical-profiles");
      const p = overnightProfile(23.5, 2.5, 0.669);
      const annual = (p.reduce((s, v) => s + v, 0) * 365) / 1000;
      expect(annual).toBeCloseTo(0.669, 3);
    });
  });

  describe("seasonal hydro", () => {
    it("HYDRO_SEASONAL_SHARES all sum to approximately 1.0", () => {
      for (const [key, shares] of Object.entries(HYDRO_SEASONAL_SHARES)) {
        const sum = shares.reduce((a, b) => a + b, 0);
        expect(sum, `${key} shares sum`).toBeCloseTo(1.0, 2);
      }
    });

    it("Sichuan factor is < 1 in January (dry season) and > 1 in July (peak monsoon)", () => {
      const jan = seasonalScaleFactor(HYDRO_SEASONAL_SHARES.sichuan, new Date(Date.UTC(2026, 0, 15)));
      const jul = seasonalScaleFactor(HYDRO_SEASONAL_SHARES.sichuan, new Date(Date.UTC(2026, 6, 15)));
      expect(jan).toBeLessThan(1);
      expect(jul).toBeGreaterThan(1);
      expect(jul).toBeGreaterThan(jan);
    });

    it("Sichuan's season lies between the regulator's spill volumes for 2020 and 2021", () => {
      const share = (from: number, to: number) => HYDRO_SEASONAL_SHARES.sichuan.slice(from, to).reduce((a, b) => a + b, 0);
      // NEA, TWh. 2020: 3.7 to June, 16.3 to September, 20.2 in the year.
      // 2021: 1.2 to June, 10.2 to September, and at most 2.1 more, the national figure for the fourth quarter.
      const year2021 = 10.17 + 2.11;
      expect(share(0, 6)).toBeGreaterThan(1.16 / year2021);
      expect(share(0, 6)).toBeLessThan(3.68 / 20.2);
      expect(share(6, 9)).toBeGreaterThan((16.3 - 3.68) / 20.2);
      expect(share(6, 9)).toBeLessThan((10.17 - 1.16) / year2021);
      expect(share(9, 12)).toBeGreaterThan(0);
      expect(share(9, 12)).toBeLessThan((20.2 - 16.3) / 20.2);
    });

    it("Peru (SH) factor is > 1 in January and < 1 in July (inverted vs NH)", () => {
      const jan = seasonalScaleFactor(HYDRO_SEASONAL_SHARES.peru, new Date(Date.UTC(2026, 0, 15)));
      const jul = seasonalScaleFactor(HYDRO_SEASONAL_SHARES.peru, new Date(Date.UTC(2026, 6, 15)));
      expect(jan).toBeGreaterThan(1);
      expect(jul).toBeLessThan(1);
    });

    it("hydroSeasonalProfile produces a flat 24h shape scaled by seasonal factor", () => {
      const now = new Date(Date.UTC(2026, 6, 15));
      const profile = hydroSeasonalProfile(30, HYDRO_SEASONAL_SHARES.sichuan, now);
      expect(profile).toHaveLength(24);
      expect(profile.every((v) => v === profile[0])).toBe(true);
      // July = monsoon peak, should exceed flat annual of 30000/8760 ≈ 3.42 GW.
      expect(profile[0]).toBeGreaterThan(5);
    });
  });
});
