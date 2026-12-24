import { describe, it, expect } from "vitest";
import { timeOfDayAverageGW, totalTWh30d, peakGW, trailingDays, zeroFilledPoints } from "../src/lib/profile";
import type { CurtailmentPoint } from "../src/lib/types";

function pointsAt(hour: number, mw: number, days = 30): CurtailmentPoint[] {
  // Emits one point at HH:00 UTC on each of the last `days` days.
  const now = new Date("2026-04-22T00:00:00Z");
  const out: CurtailmentPoint[] = [];
  for (let d = 0; d < days; d++) {
    const dt = new Date(now);
    dt.setUTCDate(now.getUTCDate() - d);
    dt.setUTCHours(hour, 0, 0, 0);
    out.push({ utcTimestamp: dt.toISOString(), mw });
  }
  return out;
}

describe("timeOfDayAverageGW", () => {
  it("returns 24 values", () => {
    const profile = timeOfDayAverageGW([]);
    expect(profile.length).toBe(24);
  });

  it("empty input yields all-zero profile", () => {
    const profile = timeOfDayAverageGW([]);
    expect(profile.every(v => v === 0)).toBe(true);
  });

  it("constant-MW at one hour yields matching GW only at that hour", () => {
    const points = pointsAt(12, 3000); // 3000 MW at 12:00 UTC, 30 days
    const profile = timeOfDayAverageGW(points);
    expect(profile[12]).toBeCloseTo(3.0, 3); // 3000 MW = 3 GW
    expect(profile[0]).toBe(0);
    expect(profile[23]).toBe(0);
  });

  it("averages across days correctly", () => {
    // 30 days, values alternating 1000 MW and 2000 MW at 12:00
    const points: CurtailmentPoint[] = [];
    for (let d = 0; d < 30; d++) {
      const dt = new Date("2026-04-22T12:00:00Z");
      dt.setUTCDate(dt.getUTCDate() - d);
      points.push({ utcTimestamp: dt.toISOString(), mw: d % 2 === 0 ? 1000 : 2000 });
    }
    const profile = timeOfDayAverageGW(points);
    expect(profile[12]).toBeCloseTo(1.5, 3); // avg of 1000 and 2000 = 1500 MW = 1.5 GW
  });
});

describe("totalTWh30d", () => {
  it("constant 1000 MW for 30 days at one hour each day ≈ 0.03 TWh", () => {
    const points = pointsAt(12, 1000); // 1 GW * 1 hour * 30 days = 30 GWh = 0.03 TWh
    const result = totalTWh30d(points);
    expect(result).toBeCloseTo(0.03, 3);
  });

  it("empty input yields 0", () => {
    expect(totalTWh30d([])).toBe(0);
  });

  it("integrates four PT15M observations to the same TWh as one PT1H observation at the same MW", () => {
    const pt15m: CurtailmentPoint[] = [0, 15, 30, 45].map((minute) => ({
      utcTimestamp: `2026-04-22T12:${String(minute).padStart(2, "0")}:00.000Z`,
      mw: 1000,
      intervalHours: 0.25,
    }));
    const hourly: CurtailmentPoint[] = [{
      utcTimestamp: "2026-04-22T12:00:00.000Z",
      mw: 1000,
      intervalHours: 1,
    }];

    expect(totalTWh30d(pt15m)).toBeCloseTo(totalTWh30d(hourly), 12);
  });

  it("does not over-count a constant 30-day PT15M series by treating points as hourly", () => {
    const points: CurtailmentPoint[] = [];
    const start = new Date("2026-03-24T00:00:00.000Z");
    for (let i = 0; i < 30 * 24 * 4; i++) {
      const dt = new Date(start.getTime() + i * 15 * 60 * 1000);
      points.push({
        utcTimestamp: dt.toISOString(),
        mw: 1000,
        intervalHours: 0.25,
      });
    }

    expect(totalTWh30d(points)).toBeCloseTo(0.72, 12);
  });
});

describe("peakGW", () => {
  it("returns max across profile", () => {
    const points = [
      ...pointsAt(0, 1000),
      ...pointsAt(12, 5000),
      ...pointsAt(18, 3000)
    ];
    expect(peakGW(points)).toBeCloseTo(5.0, 3);
  });

  it("empty input yields 0", () => {
    expect(peakGW([])).toBe(0);
  });
});

describe("trailingDays", () => {
  const at = (iso: string, mw = 1): CurtailmentPoint => ({ utcTimestamp: iso, mw });

  it("keeps points within the window ending at the latest timestamp", () => {
    const pts = [
      at("2026-06-15T00:00:00Z"), // months earlier: dropped
      at("2026-10-18T00:00:00Z"), // exactly 30 days before the latest: dropped (exclusive start)
      at("2026-10-18T00:05:00Z"),
      at("2026-11-17T00:00:00Z"),
    ];
    expect(trailingDays(pts, 30).map((p) => p.utcTimestamp)).toEqual([
      "2026-10-18T00:05:00Z",
      "2026-11-17T00:00:00Z",
    ]);
  });

  it("does not depend on input order", () => {
    const pts = [at("2026-11-17T00:00:00Z"), at("2026-06-15T00:00:00Z"), at("2026-11-01T00:00:00Z")];
    expect(trailingDays(pts).map((p) => p.utcTimestamp)).toEqual(["2026-11-17T00:00:00Z", "2026-11-01T00:00:00Z"]);
  });

  it("stops an appended file from inflating the 30-day total", () => {
    const hourly = (startIso: string, hours: number) =>
      Array.from({ length: hours }, (_, i) => at(new Date(Date.parse(startIso) + i * 3_600_000).toISOString(), 1000));
    const year = hourly("2025-11-17T00:00:00Z", 365 * 24);
    expect(totalTWh30d(year)).toBeCloseTo(8.76, 2);
    expect(totalTWh30d(trailingDays(year))).toBeCloseTo(0.72, 2);
  });

  it("returns nothing for empty or unparseable input", () => {
    expect(trailingDays([])).toEqual([]);
    expect(trailingDays([at("not a date")])).toEqual([]);
  });
});

describe("zeroFilledPoints", () => {
  const start = Date.parse("2026-12-01T00:00:00Z");
  const day = 86_400_000;

  it("gives every interval in the window a point, at zero where nothing was cut", () => {
    const points = zeroFilledPoints(new Map([[start + 1_800_000, 300]]), start, start + 2 * 3_600_000, 0.5);
    expect(points.map((point) => point.mw)).toEqual([0, 300, 0, 0]);
    expect(points[1]).toEqual({ utcTimestamp: "2026-12-01T00:30:00.000Z", mw: 300, intervalHours: 0.5 });
  });

  it("makes the profile of a rare cut agree with its total", () => {
    // One half hour at 600 MW in ten days. Without the zeros the 00:00 hour
    // would average 600 MW, 20 times the energy.
    const cuts = new Map([[start, 600]]);
    const points = zeroFilledPoints(cuts, start, start + 10 * day, 0.5);
    expect(totalTWh30d(points)).toBeCloseTo(0.0003, 12);
    const profileTWh = (timeOfDayAverageGW(points).reduce((sum, gw) => sum + gw, 0) * 10) / 1000;
    expect(profileTWh).toBeCloseTo(0.0003, 12);
  });

  it("leaves out what falls outside the window", () => {
    const outside = new Map([[start - 1_800_000, 100], [start + day, 100]]);
    expect(totalTWh30d(zeroFilledPoints(outside, start, start + day, 0.5))).toBe(0);
  });
});
