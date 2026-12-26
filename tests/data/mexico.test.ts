import { describe, expect, it } from "vitest";
import { buildMexicoData, buildMexicoPoints, STALE_AFTER_DAYS } from "../../src/data/mexico.json";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { relayFreshness } from "../../src/lib/freshness";

const CSV_PATH = join(process.cwd(), "data/historical/mexico-generacion.csv");

// The abed relay appends to this file, so derive the expected freshness from its
// last row instead of pinning the 2026-05-31 snapshot's "degraded".
function csvLastTimestamp(): string {
  const [date, hour] = readFileSync(CSV_PATH, "utf8").trim().split("\n").at(-1)!.split(",");
  return new Date(`${date}T${hour.padStart(2, "0")}:00:00-06:00`).toISOString(); // central time, without daylight saving
}

describe("mexico loader", () => {
  it("emits unpublished waste and measured CENACE generation", async () => {
    const data = await buildMexicoData();
    for (const [fuel, id] of [
      ["solar", "mexico-solar"],
      ["wind", "mexico-wind"],
    ] as const) {
      const r = data[fuel];
      expect(r.regionId).toBe(id);
      expect(r.profile).toHaveLength(24);
      expect(r.profile.every((v) => v === 0)).toBe(true);
      expect(r.totalTWh).toBe(0);
      expect(r.wasteStatus).toBe("unpublished");
      expect(r.generationProfile).toHaveLength(24);
      expect(r.generationTotalTWh).toBeGreaterThan(0);
      expect(r.confidenceTier).toBe("T3-modelled");
      const last = csvLastTimestamp();
      expect(r.lastUpdated).toBe(last);
      expect(r.sourceStatus).toBe(relayFreshness(last, new Date(), STALE_AFTER_DAYS));
      expect(r.sourceProvenance).toBe("official-lead");
    }
    expect(data.solar.generationTotalTWh).toBeGreaterThan(0);
  });

  it("calls the file late only when a month is missing", () => {
    // November 2026 came on 17 December.
    const october = "2026-11-01T05:00:00.000Z";
    expect(relayFreshness(october, new Date("2026-12-17T12:00:00Z"), STALE_AFTER_DAYS)).toBe("live");
    expect(relayFreshness(october, new Date("2026-12-31T12:00:00Z"), STALE_AFTER_DAYS)).toBe("degraded");
  });

  it("puts the output in UTC, so that solar peaks around noon in Mexico", async () => {
    const output = (await buildMexicoData()).solar.generationProfile!;
    expect([17, 18, 19]).toContain(output.indexOf(Math.max(...output))); // 11:00 to 14:00 there
    expect(output.slice(4, 12).every((gw) => gw < 0.1)).toBe(true); // 22:00 to 06:00
  });

  it("throws (does not silently zero the region) on a degenerate zero-area shape", async () => {
    expect(() => buildMexicoPoints([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0.8)).toThrow();
  });

  it("has a committed CENACE relay CSV", () => {
    expect(existsSync(CSV_PATH)).toBe(true);
    const lines = readFileSync(CSV_PATH, "utf8").trim().split("\n");
    expect(lines.length).toBeGreaterThan(168);
  });
});
