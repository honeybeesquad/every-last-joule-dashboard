import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  readFileSync(join(__dirname, "../fixtures/ercot-eia-wind.json"), "utf8")
);

let parseErcotPerFuel: typeof import("../../src/data/ercot.json").parseErcotPerFuel;
let ERCOT_PARTS: typeof import("../../src/data/ercot.json").ERCOT_PARTS;

describe("ercot parser (EIA proxy)", () => {
  beforeAll(async () => {
    process.env.EIA_API_KEY = "dummy-key-for-tests";
    const module = await import("../../src/data/ercot.json");
    ({ parseErcotPerFuel, ERCOT_PARTS } = module);
  });

  it("returns four split regions with 24-hour profiles", () => {
    const result = parseErcotPerFuel(fixture, fixture);
    expect(result["ercot-west-wind"].profile.length).toBe(24);
    expect(result["ercot-west-solar"].profile.length).toBe(24);
    expect(result["ercot-east-wind"].profile.length).toBe(24);
    expect(result["ercot-east-solar"].profile.length).toBe(24);
  });

  it("uses the expected per-fuel region ids", () => {
    const result = parseErcotPerFuel(fixture, fixture);
    expect(result["ercot-west-wind"].regionId).toBe("ercot-west-wind");
    expect(result["ercot-west-solar"].regionId).toBe("ercot-west-solar");
    expect(result["ercot-east-wind"].regionId).toBe("ercot-east-wind");
    expect(result["ercot-east-solar"].regionId).toBe("ercot-east-solar");
  });

  it("produces non-negative GW values", () => {
    const result = parseErcotPerFuel(fixture, fixture);
    for (const gw of [
      ...result["ercot-west-wind"].profile,
      ...result["ercot-west-solar"].profile,
      ...result["ercot-east-wind"].profile,
      ...result["ercot-east-solar"].profile,
    ]) {
      expect(gw).toBeGreaterThanOrEqual(0);
    }
  });

  it("peakGW equals max of profile for each region", () => {
    const result = parseErcotPerFuel(fixture, fixture);
    expect(result["ercot-west-wind"].peakGW).toBeCloseTo(Math.max(...result["ercot-west-wind"].profile), 3);
    expect(result["ercot-west-solar"].peakGW).toBeCloseTo(Math.max(...result["ercot-west-solar"].profile), 3);
    expect(result["ercot-east-wind"].peakGW).toBeCloseTo(Math.max(...result["ercot-east-wind"].profile), 3);
    expect(result["ercot-east-solar"].peakGW).toBeCloseTo(Math.max(...result["ercot-east-solar"].profile), 3);
  });

  it("loses 5.7 TWh of wind and 4.1 of solar on the output of 2025", () => {
    const result = parseErcotPerFuel(fixture, fixture);
    const wind = result["ercot-west-wind"].totalTWh + result["ercot-east-wind"].totalTWh;
    const solar = result["ercot-west-solar"].totalTWh + result["ercot-east-solar"].totalTWh;
    // The same output for both fuels, so the totals are in the ratio of the rates.
    expect(solar / wind).toBeCloseTo((4.1 / 67.5) / (5.7 / 114.8), 10);
    expect(result["ercot-west-wind"].sourceNote).toContain("wind × 5.0% calibrated curtailment");
    expect(result["ercot-east-solar"].sourceNote).toContain("solar × 6.1% calibrated curtailment");
    expect(result["ercot-east-solar"].sourceNote).toContain("Rate: TWh lost in 2025 (S&P Global, from ERCOT's data)");
  });

  it("divides the loss and the output of each fuel by their own shares", () => {
    const result = parseErcotPerFuel(fixture, fixture);
    for (const fuel of ["wind", "solar"] as const) {
      const [west, east] = ERCOT_PARTS[fuel];
      expect(west.wasteShare + east.wasteShare).toBeCloseTo(1, 12);
      expect(west.outputShare + east.outputShare).toBeCloseTo(1, 12);
      expect(result[west.regionId].totalTWh / result[east.regionId].totalTWh).toBeCloseTo(west.wasteShare / east.wasteShare, 10);
      expect(result[west.regionId].generationTotalTWh! / result[east.regionId].generationTotalTWh!).toBeCloseTo(west.outputShare / east.outputShare, 10);
    }
    // Half of the lost solar in the west, on 37% of the output.
    expect(result["ercot-west-solar"].totalTWh).toBeCloseTo(result["ercot-east-solar"].totalTWh, 12);
    expect(result["ercot-west-solar"].sourceNote).toContain("about half of the grid's lost solar in 2025 (Berkeley Lab), and 37% of its output");
  });

  it("puts the output beside the loss, and claims no share from the pair", () => {
    // The loss is a rate times this output.
    for (const row of Object.values(parseErcotPerFuel(fixture, fixture))) {
      expect(row.generationProfile).toHaveLength(24);
      expect(row.generationBasis).toBe("derived-from-generation");
    }
  });

  it("does not attach a country-level fuelShare to per-fuel regions", () => {
    // Per-fuel regions must derive colour/attribution from region.kind, not
    // from a shared country mix — see tests/fuel-attribution.test.ts.
    const result = parseErcotPerFuel(fixture, fixture);
    expect(result["ercot-west-wind"].fuelShare).toBeUndefined();
    expect(result["ercot-west-solar"].fuelShare).toBeUndefined();
    expect(result["ercot-east-wind"].fuelShare).toBeUndefined();
    expect(result["ercot-east-solar"].fuelShare).toBeUndefined();
  });
});