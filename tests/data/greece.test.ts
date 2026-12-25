import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildGreekRow, loadGreece, LOST_GWH, ROWS } from "../../src/data/greece.json.js";
import { REGIONS } from "../../src/lib/regions.js";

const CHRISTMAS = new Date("2026-12-25T01:30:00Z");

describe("Greece's cuts", () => {
  it("have a volume for each month, and the two rows share it", () => {
    expect(Object.keys(LOST_GWH).map((month) => month.slice(5)).sort())
      .toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")));
    expect(Object.values(ROWS).reduce((sum, { share }) => sum + share, 0)).toBe(1);
    for (const id of Object.keys(ROWS)) expect(REGIONS.find((r) => r.id === id)?.tier, id).toBe("estimated");
  });

  it("are an even share of the month's latest volume, by day", () => {
    // Six days of November and 24 of December.
    const lost = (25.5 / 30) * 6 + (4.2 / 31) * 24;
    const wind = buildGreekRow("greece-wind", undefined, CHRISTMAS);
    const solar = buildGreekRow("greece-solar", undefined, CHRISTMAS);
    expect(wind.totalTWh).toBeCloseTo((lost * 0.25) / 1000, 12);
    expect(solar.totalTWh).toBeCloseTo((lost * 0.75) / 1000, 12);
    // The bulletins' ten months of 2026 come to 2,313.5 GWh, and the last two of 2025 to 29.7.
    expect(wind.annualWasteTWh! + solar.annualWasteTWh!).toBeCloseTo(2.343, 3);
    expect(solar.sourceNote).toContain("75% of it goes to this row");
    expect(solar.sourceNote).toContain("at the rate of 2025-11 and 2025-12.");
  });

  it("fall in the middle of the day", () => {
    const { profile, peakGW } = buildGreekRow("greece-solar", undefined, CHRISTMAS);
    // 9 a.m. to 3 p.m. in summer is 06:00 to 12:00 UTC.
    const share = profile.slice(6, 12).reduce((sum, gw) => sum + gw, 0) / profile.reduce((sum, gw) => sum + gw, 0);
    expect(share).toBeGreaterThan(0.7);
    expect([profile[2], profile[15]]).toEqual([0, 0]);
    expect(profile[9]).toBe(peakGW);
  });

  it("stand beside ENTSO-E's output", () => {
    const output = { profile: Array(24).fill(2), totalTWh: 1.44, upTo: "2026-12-24" };
    const wind = buildGreekRow("greece-wind", output, CHRISTMAS);
    expect(wind).toMatchObject({ generationTotalTWh: 1.44, generationBasis: "anchor-implied" });
    expect(wind.sourceNote).toMatch(/Output from ENTSO-E, up to 2026-12-24\.$/);
  });
});

describe("a build that ENTSO-E does not answer", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "greece-"));
    // The loader looks for an earlier build's record under the working directory.
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    vi.stubEnv("ENTSOE_API_TOKEN", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("still has the cuts", async () => {
    const rows = await loadGreece(CHRISTMAS);
    expect(Object.keys(rows)).toEqual(["greece-wind", "greece-solar"]);
    expect(rows["greece-solar"].totalTWh).toBeGreaterThan(0);
    expect(rows["greece-solar"].generationTotalTWh).toBeUndefined();
  });
});
