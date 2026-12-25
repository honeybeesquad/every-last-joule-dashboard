import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildIndiaGridIndiaFromCsvs } from "../../src/data/india-grid-india.json";

const DAY_MS = 86_400_000;

/** A sheet with 40 days of output, the last of them `lastDate`. */
function sheet(lastDate: string): string {
  const last = Date.parse(`${lastDate}T00:00:00Z`);
  const days = Array.from({ length: 40 }, (_, i) => new Date(last - (39 - i) * DAY_MS).toISOString().slice(0, 10));
  return ["date,wind_gwh,solar_gwh", ...days.map((day) => `${day},10,50`)].join("\n");
}

describe("india-grid-india CEA CSVs", () => {
  it("sums in-repo state sheets as unpublished VRE generation", () => {
    const row = buildIndiaGridIndiaFromCsvs();
    expect(row.regionId).toBe("india-grid-india");
    expect(row.wasteStatus).toBe("unpublished");
    expect(row.profile.every((v) => v === 0)).toBe(true);
    expect(row.totalTWh).toBe(0);
    expect(row.generationTotalTWh).toBeGreaterThan(0);
    expect(row.generationProfile).toHaveLength(24);
    expect(row.confidenceTier).toBe("T3-modelled");
    expect(row.sourceNote).toMatch(/not a substitute for SLDC/);
    expect(row.sourceNote).toMatch(/19 of 19/);
  });

  it("carries the last day that every sheet reaches, not the day of the build", () => {
    const dir = mkdtempSync(join(tmpdir(), "grid-india-"));
    try {
      writeFileSync(join(dir, "india-gujarat-gen-daily.csv"), sheet("2026-10-15"));
      writeFileSync(join(dir, "india-rajasthan-gen-daily.csv"), sheet("2026-10-13"));
      writeFileSync(join(dir, "india-kerala-gen-daily.csv"), sheet("2026-10-14"));

      const soonAfter = buildIndiaGridIndiaFromCsvs(dir, new Date("2026-10-17T06:00:00Z"));
      expect(soonAfter.lastUpdated).toBe("2026-10-13T00:00:00.000Z");
      expect(soonAfter.lastSuccessAt).toBe(soonAfter.lastUpdated);
      expect(soonAfter.sourceNote).toContain("in the 30 days to 2026-10-13");
      expect(soonAfter.sourceStatus).toBe("cached");

      const tenWeeksLater = buildIndiaGridIndiaFromCsvs(dir, new Date("2026-12-25T06:00:00Z"));
      expect(tenWeeksLater.lastUpdated).toBe(soonAfter.lastUpdated);
      expect(tenWeeksLater.sourceStatus).toBe("degraded");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
