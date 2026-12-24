import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { yearlyTWh } from "../scripts/lib/yearly-twh.js";
import { REGIONS } from "../src/lib/regions.js";

const anchors: Array<{ regionId: string; annualTWh: number }> = JSON.parse(readFileSync("data/china-anchors.json", "utf8")).anchors;
const anchor = (id: string) => anchors.find((a) => a.regionId === id)!.annualTWh;
const region = (id: string) => REGIONS.find((r) => r.id === id)!;

describe("yearlyTWh", () => {
  it("multiplies a 30-day total up to a year", () => {
    expect(yearlyTWh(region("ercot-west-wind"), 3)).toBeCloseTo(36.5, 10);
  });

  it("takes the year of China's wind and solar from the anchors, whatever the season", () => {
    expect(yearlyTWh(region("china-anhui-wind"), 99)).toBe(anchor("china-anhui-wind"));
    expect(yearlyTWh(region("china-jiangxi"), 99)).toBe(anchor("china-jiangxi-solar")); // the solar row only
    expect(yearlyTWh(region("china-tianjin"), 99)).toBeCloseTo(anchor("china-tianjin-wind") + anchor("china-tianjin-solar"), 10);
    for (const r of REGIONS.filter(({ country, kind }) => country === "CHN" && kind !== "hydro")) {
      expect(yearlyTWh(r, NaN), r.id).toBeGreaterThan(0);
    }
  });

  it("does not take a hydro row for its province's wind and solar", () => {
    expect(yearlyTWh(region("sichuan"), 3)).toBeCloseTo(36.5, 10);
  });
});
