import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseOntarioXml } from "../../src/data/ontario.json";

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
