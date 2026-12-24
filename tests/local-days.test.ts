import { describe, expect, it } from "vitest";

import { completeLocalDays, localMonthsInWindow } from "../src/lib/local-days";

describe("completeLocalDays", () => {
  it("ends yesterday in the local zone, oldest first", () => {
    // 04:00 UTC on the 18th is 22:00 on the 17th at UTC−6, so "yesterday" is the 16th.
    expect(completeLocalDays(new Date("2026-11-18T04:00:00Z"), -6, 3)).toEqual(["2026-11-14", "2026-11-15", "2026-11-16"]);
    // 06:00 UTC on the 18th is 00:00 on the 18th at UTC−6, so the 17th is complete.
    expect(completeLocalDays(new Date("2026-11-18T06:00:00Z"), -6, 1)).toEqual(["2026-11-17"]);
  });

  it("crosses month and year boundaries", () => {
    expect(completeLocalDays(new Date("2027-01-02T12:00:00Z"), -4, 3)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });

  it("works east of Greenwich", () => {
    // 20:00 UTC on the 17th is 08:00 on the 18th at UTC+12.
    expect(completeLocalDays(new Date("2026-11-17T20:00:00Z"), 12, 1)).toEqual(["2026-11-17"]);
  });

  it("rejects a non-positive or fractional day count", () => {
    expect(() => completeLocalDays(new Date(), -6, 0)).toThrow(/positive integer/);
    expect(() => completeLocalDays(new Date(), -6, 1.5)).toThrow(/positive integer/);
  });

  it("rejects a non-finite or out-of-range offset", () => {
    expect(() => completeLocalDays(new Date(), Number.NaN, 1)).toThrow(/±14/);
    expect(() => completeLocalDays(new Date(), -20, 1)).toThrow(/±14/);
  });
});

describe("localMonthsInWindow", () => {
  it("names each month once on the 31st, whatever the month before holds", () => {
    // Regression: on 31 October 2026 Brazil read October twice and its 30-day total doubled.
    expect(localMonthsInWindow(new Date("2026-10-31T12:00:00Z"), -3, 30)).toEqual(["2026-10"]);
    expect(localMonthsInWindow(new Date("2026-12-31T12:00:00Z"), -3, 30)).toEqual(["2026-12"]);
  });

  it("covers the whole window at the turn of a month", () => {
    expect(localMonthsInWindow(new Date("2026-12-15T12:00:00Z"), -3, 30)).toEqual(["2026-11", "2026-12"]);
    expect(localMonthsInWindow(new Date("2027-01-02T12:00:00Z"), -3, 30)).toEqual(["2026-12", "2027-01"]);
    // February is shorter than the window, so 1 March still needs the end of January.
    expect(localMonthsInWindow(new Date("2027-03-01T12:00:00Z"), -3, 30)).toEqual(["2027-01", "2027-02", "2027-03"]);
  });

  it("uses the local month, not the UTC one", () => {
    // 01:00 UTC on 1 January is 22:00 on 31 December at UTC−3.
    expect(localMonthsInWindow(new Date("2027-01-01T01:00:00Z"), -3, 30)).toEqual(["2026-12"]);
    // 01:00 UTC on 31 December is 22:00 on the 30th, and 30 days earlier is 30 November.
    expect(localMonthsInWindow(new Date("2026-12-31T01:00:00Z"), -3, 30)).toEqual(["2026-11", "2026-12"]);
  });

  it("never repeats a month and always reaches both ends, on every day of four years", () => {
    for (let t = Date.UTC(2024, 0, 1, 12); t < Date.UTC(2028, 0, 1); t += 86_400_000) {
      const months = localMonthsInWindow(new Date(t), 0, 30);
      expect(new Set(months).size).toBe(months.length);
      expect(months[0]).toBe(new Date(t - 30 * 86_400_000).toISOString().slice(0, 7));
      expect(months.at(-1)).toBe(new Date(t).toISOString().slice(0, 7));
    }
  });
});
