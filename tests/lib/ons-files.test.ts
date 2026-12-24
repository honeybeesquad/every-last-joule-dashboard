import { describe, expect, it } from "vitest";
import { onsMonthlyFiles } from "../../src/lib/ons-files.js";

describe("onsMonthlyFiles", () => {
  const files = (iso: string) => onsMonthlyFiles("ONS_", new Date(iso)).map(({ url, required }) => [url, required]);

  it("reads the two months the window crosses, and needs both", () => {
    expect(files("2026-12-24T12:00:00Z")).toEqual([["ONS_2026_11.csv", true], ["ONS_2026_12.csv", true]]);
  });

  it("reads each month once on the 31st (regression: 31 October 2026 showed twice the curtailment)", () => {
    expect(files("2026-12-31T12:00:00Z")).toEqual([["ONS_2026_11.csv", true], ["ONS_2026_12.csv", true]]);
  });

  it("does without the new month's file for its first three days, and no longer", () => {
    expect(files("2027-01-02T12:00:00Z")).toEqual([
      ["ONS_2026_11.csv", true], ["ONS_2026_12.csv", true], ["ONS_2027_01.csv", false],
    ]);
    expect(files("2027-01-04T12:00:00Z")).toEqual([["ONS_2026_12.csv", true], ["ONS_2027_01.csv", true]]);
  });

  it("crosses the month in Brasília, not in UTC", () => {
    // 02:00 UTC on 1 January is still 31 December there.
    expect(files("2027-01-01T02:00:00Z").at(-1)).toEqual(["ONS_2026_12.csv", true]);
  });
});
