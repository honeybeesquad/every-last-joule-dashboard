import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildMalaysiaOutput, collectDays, gsoSolarPoints } from "../../src/data/malaysia-output.json";

/** 30 days of readings every ten minutes, 600 MW from 08:00 to 18:00 local time, up to 23:50 on `lastDay`. */
function readings(lastDay: string) {
  const end = Date.parse(`${lastDay}T23:50:00Z`);
  return Array.from({ length: 30 * 144 }, (_, i) => {
    const local = new Date(end - (30 * 144 - 1 - i) * 600_000);
    const hour = local.getUTCHours();
    return { DT: local.toISOString().slice(0, 19), Solar: hour >= 8 && hour < 18 ? 600 : 0 };
  });
}

describe("gsoSolarPoints", () => {
  it("reads local time (UTC+8) and counts a reading as ten minutes", () => {
    expect(gsoSolarPoints([{ DT: "2026-06-18T00:10:00", Solar: 600 }])).toEqual([
      { utcTimestamp: "2026-06-17T16:10:00.000Z", mw: 600, intervalHours: 1 / 6 },
    ]);
  });

  it("leaves out readings without a time or a value", () => {
    expect(gsoSolarPoints([{ DT: "", Solar: 5 }, { DT: "2026-06-18T00:10:00", Solar: null }])).toEqual([]);
  });

  it("counts a reading below zero as a time without output", () => {
    expect(gsoSolarPoints([{ DT: "2026-06-18T00:10:00", Solar: -0.4 }])).toMatchObject([{ mw: 0 }]);
  });
});

describe("collectDays", () => {
  // 01:00 on 25 December in Kuala Lumpur.
  const now = new Date("2026-12-24T17:00:00Z");
  const point = (day: string) => ({ utcTimestamp: `${day}T00:00:00.000Z`, mw: 1 });
  const without = (...failed: string[]) => vi.fn(async (day: string) => {
    if (failed.includes(day)) throw new Error("HTTP 500");
    return [point(day)];
  });

  beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it("reads today and the 30 days before it, the oldest first", async () => {
    const days = (await collectDays(now, without())).map((p) => p.utcTimestamp.slice(0, 10));
    expect([days.length, days[0], days.at(-1)]).toEqual([31, "2026-11-25", "2026-12-25"]);
  });

  it("goes on without a day that fails, today included", async () => {
    const days = await collectDays(now, without("2026-12-25", "2026-12-10"));
    expect(days).toHaveLength(29);
  });

  it("gives up when the two latest days fail", async () => {
    const fetchOne = without("2026-12-25", "2026-12-24");
    await expect(collectDays(now, fetchOne)).rejects.toThrow("HTTP 500");
    expect(fetchOne).toHaveBeenCalledTimes(2);
  });
});

describe("buildMalaysiaOutput", () => {
  const points = gsoSolarPoints(readings("2026-11-23"));

  it("serves the output and no waste", () => {
    const data = buildMalaysiaOutput(points, new Date("2026-11-24T00:00:00Z"));
    expect(data).toMatchObject({
      regionId: "malaysia", wasteStatus: "unpublished", totalTWh: 0, peakGW: 0,
      confidenceTier: "T3-modelled", sourceStatus: "cached",
      lastUpdated: "2026-11-23T15:50:00.000Z", lastSuccessAt: "2026-11-24T00:00:00.000Z",
    });
    // 600 MW × 10 h × 30 days, not six times that.
    expect(data.generationTotalTWh).toBeCloseTo(0.18, 9);
    // 08:00 to 18:00 in Kuala Lumpur is 00:00 to 10:00 UTC.
    expect(data.generationProfile!.map((gw) => Number(gw.toFixed(6)))).toEqual([...Array(10).fill(0.6), ...Array(14).fill(0)]);
  });

  it("says when the readings are old, and refuses a window with long gaps", () => {
    expect(buildMalaysiaOutput(points, new Date("2026-12-25T00:00:00Z")).sourceStatus).toBe("degraded");
    expect(() => buildMalaysiaOutput(points.slice(-20 * 144), new Date("2026-11-24T00:00:00Z"))).toThrow(/hours of data in 30 days/);
  });
});
