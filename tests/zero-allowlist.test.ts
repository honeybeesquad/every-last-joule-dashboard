import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  LOADER_CHECKED_ZERO,
  ZERO_ALLOWLIST,
  zeroAllowlistIds,
  expiredZeroAllowlistEntries,
  isPublishedZero,
} from "../scripts/lib/zero-allowlist.js";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

describe("zero-allowlist structure", () => {
  it("every entry has well-formed ISO dates and a note", () => {
    for (const e of ZERO_ALLOWLIST) {
      expect(e.regionId, e.regionId).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(e.addedDate, e.regionId).toMatch(ISO_DATE);
      expect(e.reviewBy, e.regionId).toMatch(ISO_DATE);
      expect(e.note.length, e.regionId).toBeGreaterThan(10);
    }
  });

  it("reviewBy is strictly after addedDate", () => {
    for (const e of ZERO_ALLOWLIST) {
      expect(
        new Date(e.reviewBy).getTime(),
        e.regionId,
      ).toBeGreaterThan(new Date(e.addedDate).getTime());
    }
  });

  it("regionIds are unique", () => {
    const ids = ZERO_ALLOWLIST.map((e) => e.regionId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("zeroAllowlistIds returns a Set covering every entry", () => {
    const ids = zeroAllowlistIds();
    expect(ids.size).toBe(ZERO_ALLOWLIST.length);
    expect(ids.has("aemo-tas-solar")).toBe(true);
    expect(ids.has("japan-okinawa")).toBe(true);
  });
});

describe("expiry logic", () => {
  it("entries are not expired one day before reviewBy", () => {
    for (const e of ZERO_ALLOWLIST) {
      const dayBefore = new Date(`${e.reviewBy}T00:00:00Z`);
      dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
      expect(
        expiredZeroAllowlistEntries(dayBefore).map((x) => x.regionId),
        e.regionId,
      ).not.toContain(e.regionId);
    }
  });

  it("all entries expired far in the future", () => {
    expect(
      expiredZeroAllowlistEntries(new Date("2099-01-01T00:00:00Z")).length,
    ).toBe(ZERO_ALLOWLIST.length);
  });

  it("expiry boundary is inclusive of the reviewBy date", () => {
    const first = ZERO_ALLOWLIST[0];
    const onTheDay = new Date(`${first.reviewBy}T00:00:00Z`);
    expect(
      expiredZeroAllowlistEntries(onTheDay).map((e) => e.regionId),
    ).toContain(first.regionId);
  });
});

describe("isPublishedZero", () => {
  const basin = {
    wasteStatus: "measured-zero",
    generationBasis: "measured-independent",
    generationTotalTWh: 1.9,
  };

  it("accepts a zero the operator published beside generation above zero", () => {
    expect(isPublishedZero(basin)).toBe(true);
  });

  it("does not excuse a zero that nothing else in the record backs up", () => {
    expect(isPublishedZero({ ...basin, generationTotalTWh: 0 })).toBe(false);
    expect(isPublishedZero({ ...basin, generationTotalTWh: undefined })).toBe(false);
    expect(isPublishedZero({ ...basin, generationBasis: "derived-from-generation" })).toBe(false);
    expect(isPublishedZero({ ...basin, wasteStatus: "measured" })).toBe(false);
    expect(isPublishedZero({})).toBe(false);
  });

  it("takes the word of a loader that checks for a stopped feed itself, and only its measured zero", () => {
    const dry = { regionId: "colombia", sourceStatus: "live", wasteStatus: "measured-zero" };
    expect(isPublishedZero(dry)).toBe(true);
    expect(isPublishedZero({ ...dry, sourceStatus: "degraded" })).toBe(false);
    expect(isPublishedZero({ ...dry, wasteStatus: undefined })).toBe(false);
    expect(isPublishedZero({ ...dry, regionId: "poland-solar" })).toBe(false);
  });

  it("accepts a published volume that has no part in the window, while the plants generate", () => {
    const winter = { regionId: "france-wind", annualWasteTWh: 1.44, generationTotalTWh: 4.8 };
    expect(isPublishedZero(winter)).toBe(true);
    expect(isPublishedZero({ ...winter, generationTotalTWh: 0 })).toBe(false);
    expect(isPublishedZero({ ...winter, annualWasteTWh: undefined })).toBe(false);
  });

  it("asks a row on prices alone, without an output, only that its feed works", () => {
    const winter = { regionId: "netherlands-solar", annualWasteTWh: 2.77, sourceStatus: "cached" };
    expect(isPublishedZero(winter)).toBe(true);
    expect(isPublishedZero({ ...winter, sourceStatus: "degraded" })).toBe(false);
  });

  it("has the list of those loaders in the health check too", () => {
    const [, list] = readFileSync(".github/workflows/health-check.yml", "utf8").match(/LOADER_CHECKED_ZERO = \{([^}]*)\}/)!;
    expect([...list.matchAll(/"([^"]+)"/g)].map(([, id]) => id)).toEqual([...LOADER_CHECKED_ZERO]);
  });
});
