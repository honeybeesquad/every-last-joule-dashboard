import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { yearlyTWh } from "../scripts/lib/yearly-twh.js";
import { buildStaticRegion, STATIC_REGIONS } from "../src/data/statics.json.js";
import { REGIONS } from "../src/lib/regions.js";
import { buildTypicalHydroSeasonalRegion, HYDRO_SEASONAL_SHARES } from "../src/lib/typical-profiles.js";

const anchors: Array<{ regionId: string; annualTWh: number }> = JSON.parse(readFileSync("data/china-anchors.json", "utf8")).anchors;
const anchor = (id: string) => anchors.find((a) => a.regionId === id)!.annualTWh;
const region = (id: string) => REGIONS.find((r) => r.id === id)!;

describe("yearlyTWh", () => {
  it("multiplies a 30-day total up to a year", () => {
    expect(yearlyTWh(region("ercot-west-wind"), { totalTWh: 3 })).toBeCloseTo(36.5, 10);
  });

  it("takes the year of China's wind and solar from the anchors, whatever the season", () => {
    expect(yearlyTWh(region("china-anhui-wind"), { totalTWh: 99 })).toBe(anchor("china-anhui-wind"));
    expect(yearlyTWh(region("china-jiangxi"), { totalTWh: 99 })).toBe(anchor("china-jiangxi-solar")); // the solar row only
    expect(yearlyTWh(region("china-tianjin"), { totalTWh: 99 })).toBeCloseTo(anchor("china-tianjin-wind") + anchor("china-tianjin-solar"), 10);
    for (const r of REGIONS.filter(({ country, kind }) => country === "CHN" && kind !== "hydro")) {
      expect(yearlyTWh(r, { totalTWh: NaN }), r.id).toBeGreaterThan(0);
    }
  });

  it("does not take a hydro row for its province's wind and solar", () => {
    expect(yearlyTWh(region("sichuan"), { totalTWh: 3 })).toBeCloseTo(36.5, 10);
  });

  it("takes the year of a seasonal estimate from its record, in the wet and in the dry season", () => {
    for (const month of ["2026-08-31", "2026-12-31"]) {
      const now = new Date(month);
      const seasonal = Object.entries(STATIC_REGIONS).filter(([, spec]) => spec.kind === "hydro-seasonal");
      expect(seasonal.length).toBeGreaterThan(0);
      for (const [id, spec] of seasonal) {
        expect(yearlyTWh(region(id), buildStaticRegion(id, spec, now)), id).toBe(spec.annualTWh);
      }
      const spill = buildTypicalHydroSeasonalRegion("ethiopia", 2.56, HYDRO_SEASONAL_SHARES.ethiopia, "test", "2024", now);
      expect(yearlyTWh(region("ethiopia"), spill)).toBe(2.56);
    }
  });
});
