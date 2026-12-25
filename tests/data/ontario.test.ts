import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseOntarioXml, splitLegacyOntarioCache } from "../../src/data/ontario.json";
import type { RegionData } from "../../src/lib/types";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = readFileSync(join(__dirname, "../fixtures/ontario-sample.xml"), "utf8");

describe("ontario parser (IESO proxy)", () => {
  it("returns hourly points plus per-fuel MW totals", () => {
    const result = parseOntarioXml(fixture);
    expect(result.points.length).toBeGreaterThan(0);
    expect(result.windPoints.length + result.solarPoints.length).toBeGreaterThan(0);
    expect(result.points.length).toBeLessThanOrEqual(24);
    expect(result.windMwTotal).toBeGreaterThanOrEqual(0);
    expect(result.solarMwTotal).toBeGreaterThanOrEqual(0);
  });

  it("produces non-negative curtailed MW values", () => {
    const result = parseOntarioXml(fixture);
    for (const point of [...result.windPoints, ...result.solarPoints]) {
      expect(point.mw).toBeGreaterThanOrEqual(0);
    }
  });

  it("captures a real profile rather than all zeros", () => {
    const result = parseOntarioXml(fixture);
    expect(result.points.some((point) => point.mw > 0)).toBe(true);
  });

  it("keeps wind and solar point streams separate", () => {
    const result = parseOntarioXml(fixture);
    expect(result.points.reduce((sum, point) => sum + point.mw, 0))
      .toBeCloseTo(
        result.windPoints.reduce((sum, point) => sum + point.mw, 0) +
        result.solarPoints.reduce((sum, point) => sum + point.mw, 0),
        6,
      );
  });

  it("reads the report's hours as Eastern Standard Time, in summer too", () => {
    // The fixture holds hours 1 to 19 of 22 April 2026, when clocks in Ontario
    // show daylight time.
    const { windPoints, solarPoints } = parseOntarioXml(fixture);
    expect(windPoints[0].utcTimestamp).toBe("2026-04-22T05:00:00.000Z");
    expect(windPoints.at(-1)!.utcTimestamp).toBe("2026-04-22T23:00:00.000Z");
    // Solar noon in southern Ontario (80 to 83° W) is 17:20 to 17:30 UTC.
    const solarMw = solarPoints.reduce((sum, point) => sum + point.mw, 0);
    const centre = solarPoints.reduce(
      (sum, point) => sum + point.mw * (new Date(point.utcTimestamp).getUTCHours() + 0.5),
      0,
    ) / solarMw;
    expect(centre).toBeGreaterThan(17);
    expect(centre).toBeLessThan(18);
  });
});

describe("a stored copy of Ontario", () => {
  const earlier: RegionData = {
    regionId: "ontario-wind", profile: Array(24).fill(0.1), latestProfile: null, totalTWh: 0.07, peakGW: 0.2,
    lastUpdated: "2026-12-20T00:00:00Z", lastSuccessAt: "2026-12-20T00:00:00Z",
    sourceNote: "IESO hourly wind generation capability × 4% calibrated curtailment proxy",
  };

  it("says that the rate is assumed, whatever the build that made it said", () => {
    const { "ontario-wind": wind, "ontario-solar": solar } =
      splitLegacyOntarioCache({ "ontario-wind": earlier, "ontario-solar": { ...earlier, regionId: "ontario-solar" } });
    expect(wind.sourceNote).toMatch(/^IESO hourly wind output × 4%\. The share is assumed/);
    expect(solar.sourceNote).toMatch(/^IESO hourly solar output × 2%\. The share is assumed/);
    expect({ ...wind, sourceNote: earlier.sourceNote }).toEqual(earlier);
  });
});
