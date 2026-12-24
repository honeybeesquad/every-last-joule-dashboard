import { describe, expect, it } from "vitest";

import { addDays, zonedDay, zonedDayStartMs } from "../src/lib/zoned-days";

const startIso = (day: string, zone: string) => new Date(zonedDayStartMs(day, zone)).toISOString();
const hours = (day: string, zone: string) => (zonedDayStartMs(addDays(day, 1), zone) - zonedDayStartMs(day, zone)) / 3_600_000;

describe("zonedDayStartMs", () => {
  it("follows the clocks in summer and winter", () => {
    expect(startIso("2026-07-01", "Europe/London")).toBe("2026-06-30T23:00:00.000Z");
    expect(startIso("2026-12-24", "Europe/London")).toBe("2026-12-24T00:00:00.000Z");
    expect(startIso("2026-07-01", "Europe/Warsaw")).toBe("2026-06-30T22:00:00.000Z");
    expect(startIso("2026-12-24", "Europe/Madrid")).toBe("2026-12-23T23:00:00.000Z");
  });

  it("gives the days on which the clocks change 23 and 25 hours", () => {
    for (const zone of ["Europe/London", "Europe/Madrid", "Europe/Warsaw"]) {
      expect(hours("2026-03-29", zone)).toBe(23);
      expect(hours("2026-10-25", zone)).toBe(25);
      expect(hours("2026-10-26", zone)).toBe(24);
    }
  });

  it("rejects something that is not a day", () => {
    expect(() => zonedDayStartMs("24/12/2026", "Europe/London")).toThrow(/not a calendar day/);
  });
});

describe("zonedDay", () => {
  it("is already tomorrow in Madrid when it is 23:30 in London", () => {
    const instant = Date.parse("2026-12-24T23:30:00Z");
    expect(zonedDay(instant, "Europe/London")).toBe("2026-12-24");
    expect(zonedDay(instant, "Europe/Madrid")).toBe("2026-12-25");
  });

  it("is the inverse of zonedDayStartMs, on the days the clocks change too", () => {
    for (const day of ["2026-03-29", "2026-03-30", "2026-10-25", "2026-10-26", "2027-01-01"]) {
      const start = zonedDayStartMs(day, "Europe/London");
      expect(zonedDay(start, "Europe/London")).toBe(day);
      expect(zonedDay(start - 1, "Europe/London")).toBe(addDays(day, -1));
    }
  });
});

describe("addDays", () => {
  it("crosses the ends of months and years both ways", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2026-12-24", -30)).toBe("2026-11-24");
  });
});
