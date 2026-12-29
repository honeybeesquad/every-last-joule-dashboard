import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildGreekRow, fuelPoints, isDark, loadGreece, LOST_GWH, newestByDay, newestDays, ROWS, surplusPoints, WIND_SHARE_BY_DAY, type Plan,
} from "../../src/data/greece.json.js";
import { REGIONS } from "../../src/lib/regions.js";
import type { CurtailmentPoint } from "../../src/lib/types.js";
import { addDays } from "../../src/lib/zoned-days.js";

const NOW = new Date("2026-12-28T22:00:00Z");

/** A plan's first sheet: a heading, then the surplus by quarter-hour and its total, as the operator writes it. */
function plan(quarters: number, mw: (quarter: number) => number): Map<number, Map<number, string>> {
  const values = Array.from({ length: quarters }, (_, i) => mw(i));
  const total = values.reduce((sum, v) => sum + v / 4, 0);
  return new Map([
    [2, new Map([[0, "Energy Surplus"], [1, ""]])],
    [14, new Map([[0, "Energy Surplus "], ...[...values, total].map((v, i): [number, string] => [i + 1, String(v)])])],
  ]);
}

const gwh = (points: CurtailmentPoint[]) => points.reduce((sum, p) => sum + p.mw * p.intervalHours!, 0) / 1000;

describe("the grid operator's plans", () => {
  it("give the second plan's morning and the third one's afternoon, and leave out the total", () => {
    const second = surplusPoints(plan(96, () => -400), "ISP2", "2026-12-01");
    const third = surplusPoints(plan(48, () => -100), "ISP3", "2026-12-01");
    expect([second.length, third.length]).toEqual([48, 48]);
    expect(gwh([...second, ...third])).toBeCloseTo(12 * 0.4 + 12 * 0.1, 12);
    expect(second[0]).toEqual({ utcTimestamp: "2026-11-30T23:00:00.000Z", mw: 400, intervalHours: 0.25 });
    expect(third[0].utcTimestamp).toBe("2026-12-01T11:00:00.000Z");
  });

  it("go by the market's clock, also on the days it changes", () => {
    for (const [day, quarters, morning] of [["2026-10-25", 100, 52], ["2026-03-29", 92, 44]] as const) {
      const second = surplusPoints(plan(quarters, () => -4), "ISP2", day);
      const third = surplusPoints(plan(48, () => -4), "ISP3", day);
      expect(second, day).toHaveLength(morning);
      expect(Date.parse(third[0].utcTimestamp) - Date.parse(second.at(-1)!.utcTimestamp), day).toBe(900_000);
    }
  });

  it("count a shortage as no loss", () => {
    expect(gwh(surplusPoints(plan(48, (i) => (i < 24 ? 500 : -100)), "ISP3", "2026-12-01"))).toBeCloseTo(0.6, 12);
  });

  it("are refused when a quarter-hour is missing, so that a gap is not a quiet day", () => {
    const refuse = (rows: Map<number, Map<number, string>>, which: Plan) => expect(() => surplusPoints(rows, which, "2026-12-01"));
    refuse(plan(95, () => 0), "ISP2").toThrow(/95 quarter-hours, not 96/);
    const hole = plan(48, () => 0);
    hole.get(14)!.set(5, "");
    refuse(hole, "ISP3").toThrow(/no number for quarter-hour 5/);
    refuse(new Map([[2, new Map([[0, "Energy Surplus"], [1, ""]])]]), "ISP2").toThrow(/no row/);
  });

  it("are read in their newest version", () => {
    const file = (n: string, published: string) => ({ file_path: n, file_fromdate: "02.01.2027", file_published: published });
    expect(newestByDay([file("b", "02.01.2027 09:00"), file("a", "31.12.2026 23:00")])).toEqual(new Map([["2027-01-02", "b"]]));
  });
});

describe("the newest thirty days", () => {
  const dayOf = (day: string) => [...surplusPoints(plan(96, () => -1000), "ISP2", day), ...surplusPoints(plan(48, () => -1000), "ISP3", day)];

  it("reach back past a day without a plan and one that cannot be read, and are still thirty", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listed = Array.from({ length: 36 }, (_, i) => addDays("2026-11-23", i)).filter((day) => day !== "2026-12-10");
    const points = await newestDays(listed, 30, async (day) => {
      if (day === "2026-12-20") throw new Error("HTTP 404");
      return dayOf(day);
    });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    const days = [...new Set(points.map((p) => new Date(Date.parse(p.utcTimestamp) + 3_600_000).toISOString().slice(0, 10)))];
    expect([days.length, days[0], days.at(-1)]).toEqual([30, "2026-11-27", "2026-12-28"]);
    const rows = Object.keys(ROWS).map((id) => buildGreekRow(id, points, undefined, NOW));
    expect(rows[0].totalTWh + rows[1].totalTWh).toBeCloseTo(0.72, 9);
  });
});

describe("Greece's two rows", () => {
  /** Thirty days with 1,000 MW too much in every quarter-hour. */
  const surplus = Array.from({ length: 30 }, (_, i) => addDays("2026-11-29", i)).flatMap((day) => [
    ...surplusPoints(plan(96, () => -1000), "ISP2", day), ...surplusPoints(plan(48, () => -1000), "ISP3", day),
  ]);
  const [wind, solar] = Object.keys(ROWS).map((id) => buildGreekRow(id, surplus, undefined, NOW));

  it("share the surplus between them, and in the dark all of it is wind", () => {
    expect(wind.totalTWh + solar.totalTWh).toBeCloseTo(0.72, 9);
    // Midnight and 11:00 UTC.
    expect([wind.profile[0], solar.profile[0]]).toEqual([1, 0]);
    expect(wind.profile[11]).toBeCloseTo(WIND_SHARE_BY_DAY, 9);
    expect(wind.sourceStatus).toBe("live");
    const july = { utcTimestamp: "2026-07-01T04:00:00.000Z", mw: 1, intervalHours: 0.25 };
    expect([isDark(july), isDark({ ...july, utcTimestamp: "2026-12-20T04:00:00.000Z" })]).toEqual([false, true]);
    expect(fuelPoints([july], true)[0].mw).toBe(WIND_SHARE_BY_DAY);
  });

  it("have a quarter and three quarters of the last twelve months", () => {
    expect(Object.keys(LOST_GWH).map((month) => month.slice(5)).sort())
      .toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")));
    expect(wind.annualWasteTWh! + solar.annualWasteTWh!).toBeCloseTo(2.3945, 9);
    expect(solar.annualWasteTWh! / wind.annualWasteTWh!).toBeCloseTo(3, 9);
    expect(WIND_SHARE_BY_DAY).toBeCloseTo(0.236, 3);
    expect(wind.sourceNote).toContain("24% of it by day and all of it in the dark, which makes 25% of a year");
    for (const id of Object.keys(ROWS)) expect(REGIONS.find((r) => r.id === id)?.tier, id).toBe("live-domestic-anchored");
  });

  it("go stale when the plans stop, and stand beside ENTSO-E's output", () => {
    const output = { profile: Array(24).fill(2), totalTWh: 1.44, upTo: "2026-12-24" };
    const late = buildGreekRow("greece-wind", surplus, output, new Date("2027-01-10T00:00:00Z"));
    expect(late).toMatchObject({ sourceStatus: "degraded", generationTotalTWh: 1.44, generationBasis: "anchor-implied" });
    expect(late.sourceNote).toMatch(/Output from ENTSO-E, up to 2026-12-24\.$/);
  });

  it("are not made from less than 30 days", () => {
    expect(() => buildGreekRow("greece-wind", surplus.slice(0, 96 * 20), undefined, NOW)).toThrow(/480 hours of plans/);
  });
});

describe("a build", () => {
  let dir: string;
  const days = (last: string) => async () => Array.from({ length: 30 }, (_, i) => addDays(last, i - 29)).flatMap((day) => [
    ...surplusPoints(plan(96, () => -1000), "ISP2", day), ...surplusPoints(plan(48, () => -1000), "ISP3", day),
  ]);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "greece-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    vi.stubEnv("ENTSOE_API_TOKEN", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("does without ENTSO-E, and does not go back behind an earlier one", async () => {
    const rows = await loadGreece(NOW, days("2026-12-28"));
    expect(Object.keys(rows)).toEqual(["greece-wind", "greece-solar"]);
    expect(rows["greece-solar"].generationTotalTWh).toBeUndefined();

    mkdirSync(join(dir, "data/snapshots/last-good"), { recursive: true });
    writeFileSync(join(dir, "data/snapshots/last-good/greece-schedules.json"), JSON.stringify(rows));
    await expect(loadGreece(NOW, days("2026-12-26"))).rejects.toThrow(/its last-good record up to 2026-12-28/);
    await expect(loadGreece(NOW, days("2026-12-28"))).resolves.toBeDefined();
  });
});
