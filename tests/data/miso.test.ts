import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { curtailedSplit, parseMiso } from "../../src/data/miso.json";
import type { EIAResponse } from "../../src/lib/eia-iso";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(__dirname, "../fixtures/miso-eia.json"), "utf8"));

/** Ten days of steady output from the given day. */
function steady(from: string, mw: number): EIAResponse {
  const data = Array.from({ length: 240 }, (_, h) => ({
    period: new Date(Date.parse(from) + (h + 1) * 3_600_000).toISOString().slice(0, 13),
    respondent: "MISO",
    fueltype: "WND",
    value: String(mw),
  }));
  return { response: { total: data.length, data } };
}

describe("miso rates", () => {
  // Curtailed over output in the market monitor's report for each quarter.
  it.each([
    ["winter", "2027-01-05", 0.0373, 0.0101],
    ["spring", "2027-04-05", 0.0578, 0.0259],
    ["summer", "2027-07-05", 0.0247, 0.0098],
    ["fall", "2026-10-05", 0.0428, 0.0119],
  ])("%s", (_quarter, from, windRate, solarRate) => {
    const { wind, solar } = parseMiso(steady(from, 10_000), steady(from, 5_000));
    expect(wind.totalTWh / wind.generationTotalTWh!).toBeCloseTo(windRate, 4);
    expect(solar.totalTWh / solar.generationTotalTWh!).toBeCloseTo(solarRate, 4);
  });

  it("changes with the hour's own month, and the note gives what it came to", () => {
    // Five days at the fall rate and five at the winter one.
    const { wind } = parseMiso(steady("2026-11-26", 10_000), steady("2026-11-26", 5_000));
    expect(wind.totalTWh / wind.generationTotalTWh!).toBeCloseTo((0.0428 + 0.0373) / 2, 4);
    expect(wind.sourceNote).toContain("EIA MISO wind × 4.0% calibrated curtailment");
    expect(wind.sourceNote).toContain("MISO market monitor's reports for fall 2025 to summer 2026");
  });
});

describe("miso curtailment split", () => {
  // Average MW of wind and solar curtailed in the quarter's report.
  it.each([
    ["January", 0, 512, 27],
    ["May", 4, 798, 138],
    ["June", 5, 187, 67],
    ["November", 10, 460, 41],
  ])("%s", (_name, month, wind, solar) => {
    expect(curtailedSplit(month).solar / curtailedSplit(month).wind).toBeCloseTo(solar / wind, 10);
    expect(curtailedSplit(month).solar + curtailedSplit(month).wind).toBeCloseTo(1, 10);
  });
});

describe("miso parser (EIA proxy)", () => {
  it("returns wind and solar RegionData with 24-hour profiles", () => {
    const result = parseMiso(fixture.wind, fixture.solar);
    expect(result.wind.regionId).toBe("miso-wind");
    expect(result.solar.regionId).toBe("miso-solar");
    expect(result.wind.profile.length).toBe(24);
    expect(result.solar.profile.length).toBe(24);
    expect(result.wind.profile.every((gw) => Number.isFinite(gw) && gw >= 0)).toBe(true);
    expect(result.solar.profile.every((gw) => Number.isFinite(gw) && gw >= 0)).toBe(true);
    expect(result.wind.peakGW).toBeCloseTo(Math.max(...result.wind.profile), 3);
    expect(result.solar.peakGW).toBeCloseTo(Math.max(...result.solar.profile), 3);
    expect(result.wind.totalTWh).toBeGreaterThan(0);
    expect(result.solar.totalTWh).toBeGreaterThan(0);
    expect(result.wind.fuelShare).toBeUndefined();
    expect(result.solar.fuelShare).toBeUndefined();
  });
});
