import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parseMiso, runMiso } from "../../src/data/miso.json";
import type { EIAResponse } from "../../src/lib/eia-iso";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(__dirname, "../fixtures/miso-eia.json"), "utf8"));

const HOURS = 240;

/** Ten days of steady output from the given day. */
function steady(from: string, mw: number): EIAResponse {
  const data = Array.from({ length: HOURS }, (_, h) => ({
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

describe("miso solar while the EIA's solar output is all zeros", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  /** A build right after the ten days from `from`: steady wind, and solar rows without output. */
  async function withSolarGap(from: string) {
    vi.useFakeTimers({ now: Date.parse(from) + HOURS * 3_600_000, toFake: ["Date"] });
    vi.stubEnv("EIA_API_KEY", "test");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(steady(from, new URL(url).searchParams.get("facets[fueltype][]") === "WND" ? 10_000 : 0)),
    );
    return runMiso();
  }

  // Average MW of wind and solar curtailed in the quarter's report.
  it.each([
    ["winter", "2027-01-05", 512, 27],
    ["spring", "2027-04-05", 798, 138],
    ["summer", "2027-07-05", 187, 67],
    ["fall", "2026-10-05", 460, 41],
  ])("is sized from wind by the ratio of the quarter's report: %s", async (_quarter, from, windMw, solarMw) => {
    const { wind, solar } = await withSolarGap(from);
    expect(solar.totalTWh / wind.totalTWh).toBeCloseTo(solarMw / windMw, 10);
    expect(solar.sourceNote).toContain(`via a ${((100 * solarMw) / (windMw + solarMw)).toFixed(0)}% fallback split`);
  });

  it("follows each hour's own month, not the month of the build", async () => {
    // Five days of February and five of March.
    const { wind, solar } = await withSolarGap("2027-02-24");
    const [winter, spring] = [512 / 13_721, 798 / 13_796];
    expect(wind.totalTWh).toBeCloseTo((120 * 10_000 * (winter + spring)) / 1e6, 10);
    expect(solar.totalTWh).toBeCloseTo((120 * 10_000 * ((winter * 27) / 512 + (spring * 138) / 798)) / 1e6, 10);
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
