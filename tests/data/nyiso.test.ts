import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { NYISO_WIND_PARTS, parseNyiso } from "../../src/data/nyiso.json";
import type { EIAResponse } from "../../src/lib/eia-iso";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(__dirname, "../fixtures/nyiso-eia.json"), "utf8"));
const outputTWh = (raw: EIAResponse) => raw.response.data.reduce((sum, row) => sum + Number(row.value), 0) / 1e6;

describe("nyiso parser (EIA proxy)", () => {
  it("returns two parts of the wind and the solar, by region id, with 24-hour profiles", () => {
    const rows = parseNyiso(fixture.wind, fixture.solar);
    expect(Object.keys(rows)).toEqual(["nyiso-zones-d-e", "nyiso-rest-wind", "nyiso-rest-solar"]);
    for (const [id, row] of Object.entries(rows)) {
      expect(row.regionId).toBe(id);
      expect(row.profile.length).toBe(24);
      expect(row.profile.every((gw) => Number.isFinite(gw) && gw >= 0)).toBe(true);
      expect(row.peakGW).toBeCloseTo(Math.max(...row.profile), 3);
      expect(row.totalTWh).toBeGreaterThanOrEqual(0);
      expect(row.fuelShare).toBeUndefined();
    }
  });

  it("uses the state's curtailment in 2025, 1.1% of wind and 2.1% of solar", () => {
    const rows = parseNyiso(fixture.wind, fixture.solar);
    const wind = rows["nyiso-zones-d-e"].totalTWh + rows["nyiso-rest-wind"].totalTWh;
    expect(wind).toBeCloseTo(outputTWh(fixture.wind) * 0.011, 10);
    expect(rows["nyiso-rest-solar"].sourceNote).toContain("solar × 2.1% calibrated curtailment");
    expect(rows["nyiso-rest-solar"].sourceNote).toContain("Rate: NYISO, 2025 NYCA Renewables");
  });

  it("places 34% of the lost wind in zones D and E, and 52% of the output", () => {
    const rows = parseNyiso(fixture.wind, fixture.solar);
    const [north, rest] = [rows["nyiso-zones-d-e"], rows["nyiso-rest-wind"]];
    expect(north.totalTWh / (north.totalTWh + rest.totalTWh)).toBeCloseTo(0.34, 10);
    expect(north.generationTotalTWh).toBeCloseTo(outputTWh(fixture.wind) * 0.52, 10);
    expect(rest.generationTotalTWh).toBeCloseTo(outputTWh(fixture.wind) * 0.48, 10);
    // NYISO, 2025 NYCA Renewables, slides 30, 6 and 7.
    expect((21.22 + 3.85) / (1.53 + 47.82 + 21.22 + 3.85)).toBeCloseTo(NYISO_WIND_PARTS[0].wasteShare, 2);
    expect((679 + 806) / 2_861).toBeCloseTo(NYISO_WIND_PARTS[0].outputShare, 2);
  });
});
