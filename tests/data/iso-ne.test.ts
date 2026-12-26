import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { ISO_NE_WIND_PARTS, parseIsoNe } from "../../src/data/iso-ne.json";
import type { EIAResponse } from "../../src/lib/eia-iso";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(__dirname, "../fixtures/iso-ne-eia.json"), "utf8"));
const outputTWh = (raw: EIAResponse) => raw.response.data.reduce((sum, row) => sum + Number(row.value), 0) / 1e6;

describe("iso-ne parser (EIA proxy)", () => {
  it("returns two parts of the wind and the solar, by region id, with 24-hour profiles", () => {
    const rows = parseIsoNe(fixture.wind, fixture.solar);
    expect(Object.keys(rows)).toEqual(["iso-ne-maine-vermont", "iso-ne-rest-wind", "iso-ne-rest-solar"]);
    for (const [id, row] of Object.entries(rows)) {
      expect(row.regionId).toBe(id);
      expect(row.profile.length).toBe(24);
      expect(row.profile.every((gw) => Number.isFinite(gw) && gw >= 0)).toBe(true);
      expect(row.peakGW).toBeCloseTo(Math.max(...row.profile), 3);
      expect(row.totalTWh).toBeGreaterThan(0);
      expect(row.fuelShare).toBeUndefined();
    }
  });

  it("places 93% of the lost wind in Maine and Vermont, and 72% of the output", () => {
    const rows = parseIsoNe(fixture.wind, fixture.solar);
    const [north, rest] = [rows["iso-ne-maine-vermont"], rows["iso-ne-rest-wind"]];
    expect(north.totalTWh + rest.totalTWh).toBeCloseTo(outputTWh(fixture.wind) * (94 / 4_531), 10);
    expect(north.totalTWh / (north.totalTWh + rest.totalTWh)).toBeCloseTo(0.93, 10);
    expect(north.generationTotalTWh).toBeCloseTo(outputTWh(fixture.wind) * 0.72, 10);
    expect(rest.generationTotalTWh).toBeCloseTo(outputTWh(fixture.wind) * 0.28, 10);
    // Maine's and Vermont's output in 2025 (EIA, by state) over New England's (EIA-930), TWh.
    expect((2.874 + 0.384) / 4.531).toBeCloseTo(ISO_NE_WIND_PARTS[0].outputShare, 2);
  });
});
