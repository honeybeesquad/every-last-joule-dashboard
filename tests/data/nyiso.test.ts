import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseNyisoRestPerFuel } from "../../src/data/nyiso.json";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(__dirname, "../fixtures/nyiso-eia.json"), "utf8"));

describe("nyiso parser (EIA proxy)", () => {
  it("returns wind and solar RegionData with 24-hour profiles", () => {
    const result = parseNyisoRestPerFuel(fixture.wind, fixture.solar);
    expect(result.wind.regionId).toBe("nyiso-rest-wind");
    expect(result.solar.regionId).toBe("nyiso-rest-solar");
    expect(result.wind.profile.length).toBe(24);
    expect(result.solar.profile.length).toBe(24);
    expect(result.wind.profile.every((gw) => Number.isFinite(gw) && gw >= 0)).toBe(true);
    expect(result.solar.profile.every((gw) => Number.isFinite(gw) && gw >= 0)).toBe(true);
    expect(result.wind.peakGW).toBeCloseTo(Math.max(...result.wind.profile), 3);
    expect(result.solar.peakGW).toBeCloseTo(Math.max(...result.solar.profile), 3);
    expect(result.wind.totalTWh).toBeGreaterThanOrEqual(0);
    expect(result.solar.totalTWh).toBeGreaterThanOrEqual(0);
    expect(result.wind.fuelShare).toBeUndefined();
    expect(result.solar.fuelShare).toBeUndefined();
  });

  it("uses the state's curtailment in 2025, 1.1% of wind and 2.1% of solar", () => {
    const { wind, solar } = parseNyisoRestPerFuel(fixture.wind, fixture.solar);
    expect(wind.totalTWh / wind.generationTotalTWh!).toBeCloseTo(0.011, 10);
    expect(solar.sourceNote).toContain("solar × 2.1% calibrated curtailment");
    expect(solar.sourceNote).toContain("Rate: NYISO, 2025 NYCA Renewables");
  });
});
