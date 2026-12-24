import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { buildPeruRegions, parseCoesGeneration, parseDailySolarGenerationMwh } from "../../src/data/peru.json";
import { declaredPlantsDailyMwh } from "../../src/data/peru-per-plant.json";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  readFileSync(join(__dirname, "../fixtures/peru-sample.json"), "utf8"),
);

describe("peru parser (COES proxy)", () => {
  it("returns non-empty hydro+solar+wind points", () => {
    const result = parseCoesGeneration(fixture);
    const total = result.hydroPoints.length + result.solarPoints.length + result.windPoints.length;
    expect(total).toBeGreaterThan(0);
    expect(result.solarPoints).toHaveLength(24);
  });

  it("produces non-negative curtailed MW values across all fuels", () => {
    const result = parseCoesGeneration(fixture);
    for (const pt of result.hydroPoints) expect(pt.mw).toBeGreaterThanOrEqual(0);
    for (const pt of result.solarPoints) expect(pt.mw).toBeGreaterThanOrEqual(0);
    for (const pt of result.windPoints) expect(pt.mw).toBeGreaterThanOrEqual(0);
  });

  it("contains some non-zero renewable signal across at least one fuel", () => {
    const result = parseCoesGeneration(fixture);
    const hasSignal =
      result.hydroPoints.some((p) => p.mw > 0) ||
      result.solarPoints.some((p) => p.mw > 0) ||
      result.windPoints.some((p) => p.mw > 0);
    expect(hasSignal).toBe(true);
  });

  it("extracts daily solar generation from COES company detail totals", () => {
    expect(parseDailySolarGenerationMwh(fixture)).toBeGreaterThan(0);
  });

  it("redistributes Peru solar curtailment into daylight-only local hours", () => {
    const result = parseCoesGeneration(fixture);
    const localHour = (iso: string) => {
      const utcHour = new Date(iso).getUTCHours();
      return (utcHour + 24 - 5) % 24;
    };

    expect(result.solarPoints.some((p) => p.mw > 0)).toBe(true);
    for (const pt of result.solarPoints) {
      const hour = localHour(pt.utcTimestamp);
      if (hour < 6 || hour >= 19) expect(pt.mw).toBe(0);
    }
  });
});

describe("the plants with a region of their own", () => {
  /** One day of a flat output, as points at the loader's 2% rate. */
  const day = (mw: number) => Array.from({ length: 24 }, (_, hour) => ({
    utcTimestamp: new Date(Date.UTC(2026, 11, 23, hour)).toISOString(), mw: mw * 0.02, intervalHours: 1,
  }));

  it("are taken off the national solar and wind rows, so none counts twice", () => {
    const national = { hydroPoints: day(3_000), solarPoints: day(400), windPoints: day(500) };
    const regions = buildPeruRegions(national, { solar: 7_200, wind: 9_000 });
    // 9,600 MWh of solar less 7,200, and 12,000 MWh of wind less 9,000, at 2%.
    expect(regions["peru-solar"].totalTWh).toBeCloseTo(0.000048, 12);
    expect(regions["peru-solar"].profile[12]).toBeCloseTo(0.002, 12);
    expect(regions["peru-solar"].sourceNote).toContain("(75% of the output) are left out");
    expect(regions["peru-wind"].totalTWh).toBeCloseTo(0.00006, 12);
    expect(regions["peru-hydro"].totalTWh).toBeCloseTo(0.00144, 12);
    expect(regions["peru-hydro"].sourceNote).not.toContain("left out");
  });

  it("never take off more than there is", () => {
    const regions = buildPeruRegions({ hydroPoints: [], solarPoints: day(100), windPoints: [] }, { solar: 7_200, wind: 0 });
    expect(regions["peru-solar"].totalTWh).toBe(0);
  });

  it("are the ones in the relay file, by their average day", () => {
    const row = (id: string, kind: string, days: number, mwh: number) =>
      [id, kind, "2026-06-24", "2026-08-01", days, mwh, ...Array(24).fill(0)].join(",");
    const header = ["plant_id", "kind", "window_start", "window_end", "n_days", "total_gen_mwh",
      ...Array.from({ length: 24 }, (_, h) => `h${String(h).padStart(2, "0")}`)].join(",");
    const csv = [header, row("solar-sunny", "solar", 38, 3_800), row("solar-majes", "solar", 40, 400),
      row("wind-wayra", "wind", 39, 780), row("not-a-region", "solar", 1, 1_000_000)].join("\n");
    expect(declaredPlantsDailyMwh(csv)).toEqual({ solar: 110, wind: 20 });
  });
});
