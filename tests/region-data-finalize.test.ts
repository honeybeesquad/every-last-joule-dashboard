import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { recordsById } from "../scripts/lib/regions-table";
import { solarShareAtHour } from "../src/lib/fuel";
import { finalizeRegionData } from "../src/lib/region-data-finalize";
import { REGIONS } from "../src/lib/regions";
import type { Region, RegionData } from "../src/lib/types";

// Minimal valid fixtures — only the fields the finalize pipeline touches.
function mkRegion(over: Partial<Region> & Pick<Region, "id" | "kind" | "tier">): Region {
  return {
    name: over.id,
    country: "XXX",
    lat: 0,
    lon: 0,
    source: "test",
    sourceUrl: "https://example.test",
    ...over,
  };
}

function mkData(over: Partial<RegionData> & Pick<RegionData, "regionId">): RegionData {
  return {
    profile: new Array(24).fill(1),
    latestProfile: null,
    totalTWh: 1,
    peakGW: 1,
    lastUpdated: "2026-01-01T00:00:00Z",
    lastSuccessAt: "2026-01-01T00:00:00Z",
    ...over,
  };
}

const sum = (hours: readonly number[]) => hours.reduce((total, value) => total + value, 0);

describe("finalizeRegionData", () => {
  beforeEach(() => {
    // The defensive uncertainty back-fill warns for any region without a
    // confidenceTier; silence it so test output stays pristine.
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("drops regions whose file did not load, and reports them", () => {
    // loadDataFiles() hands the page `{}` for a lost file, so `feeds.x` is `{}`
    // and `feeds.x.wind` is undefined by the time they get here.
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const regions = ["kept", "lost-file", "lost-half"].map((id) => mkRegion({ id, kind: "wind", tier: "live" }));
    const data = {
      kept: mkData({ regionId: "kept" }),
      "lost-file": {},
      "lost-half": undefined,
    } as unknown as Record<string, RegionData>;
    expect(Object.keys(finalizeRegionData(data, regions))).toEqual(["kept"]);
    expect(String(error.mock.calls[0]?.[1])).toMatch(/malformed: lost-file, lost-half/);
  });

  it("does not throw when regionData does not match REGIONS — it logs instead (propagates the #224 non-fatal integrity check)", () => {
    const regions = [mkRegion({ id: "a", kind: "wind", tier: "live" })];
    const regionData: Record<string, RegionData> = {}; // missing "a"
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => finalizeRegionData(regionData, regions)).not.toThrow();
    expect(errorSpy).toHaveBeenCalled();
  });

  it("masks a peaked solar profile at night and leaves a flat solar profile alone", () => {
    const peaked = Array.from({ length: 24 }, (_, hour) => (hour >= 8 && hour <= 16 ? 2 : 0.2));
    const flat = new Array(24).fill(2);
    const regions = [
      mkRegion({ id: "sun", kind: "solar", tier: "estimated", lon: 0 }),
      mkRegion({ id: "flat", kind: "solar", tier: "anchored", lon: 70 }),
      mkRegion({ id: "wnd", kind: "wind", tier: "estimated", lon: 0 }),
    ];
    const regionData: Record<string, RegionData> = {
      sun: mkData({ regionId: "sun", profile: peaked, peakGW: 2 }),
      flat: mkData({ regionId: "flat", profile: [...flat], peakGW: 2 }),
      wnd: mkData({ regionId: "wnd", profile: [...flat], peakGW: 2 }),
    };

    finalizeRegionData(regionData, regions);

    expect(regionData.sun.profile.flatMap((v, hour) => (v === 0 ? [hour] : []))).toEqual([0, 1, 2, 3, 4, 5, 19, 20, 21, 22, 23]);
    // The total counts the night's 2.2 GWh, so the daylight hours get it: 18 + 4 x 0.2 become 21.
    expect(regionData.sun.profile[12]).toBeCloseTo((2 * 21) / 18.8, 10);
    expect(regionData.sun.profile[18]).toBeCloseTo((0.2 * 21) / 18.8, 10);
    expect(sum(regionData.sun.profile)).toBeCloseTo(sum(peaked), 10);
    expect(regionData.sun.peakGW).toBe(Math.max(...regionData.sun.profile));
    // Uniform profile: the loader has energy and no hours. Do not invent a solar day.
    expect(regionData.flat.profile).toEqual(flat);
    expect(regionData.flat.peakGW).toBe(2);
    expect(regionData.wnd.profile).toEqual(flat);
  });

  it("masks the last day by itself, and leaves a day alone that has nothing at night", () => {
    const night = Array.from({ length: 24 }, (_, hour) => (hour >= 8 && hour <= 16 ? 2 : 0.2));
    const day = Array.from({ length: 24 }, (_, hour) => (hour >= 8 && hour <= 16 ? 0.7 : 0));
    const region = mkRegion({ id: "sun", kind: "solar", tier: "estimated", lon: 0 });
    const regionData = { sun: mkData({ regionId: "sun", profile: [...day], latestProfile: night }) };
    finalizeRegionData(regionData, [region]);
    expect(regionData.sun.profile).toEqual(day);
    expect(regionData.sun.latestProfile![2]).toBe(0);
    expect(sum(regionData.sun.latestProfile!)).toBeCloseTo(sum(night), 10);
  });

  it("blanks a solar row that has all its energy at night: there is no daylight hour to give it to", () => {
    const night = Array.from({ length: 24 }, (_, hour) => (hour < 4 ? 1 : 0));
    const region = mkRegion({ id: "sun", kind: "solar", tier: "estimated", lon: 0 });
    const regionData = { sun: mkData({ regionId: "sun", profile: night }) };
    finalizeRegionData(regionData, [region]);
    expect(regionData.sun.profile).toEqual(new Array(24).fill(0));
  });

  it.each([
    // In December the sun is up before 05:00 solar time in New South Wales.
    ["is measured by the grid operator", mkRegion({ id: "sun", kind: "solar", tier: "live", lon: 0 }), undefined],
    // Spain's solar thermal plants run after dark from stored heat.
    ["has the operator's own cut volumes", mkRegion({ id: "sun", kind: "solar", tier: "live-domestic-anchored", lon: 0 }), "measured"],
  ] as const)("keeps the early and late hours of a solar row that %s", (_name, region, wasteStatus) => {
    const counted = Array.from({ length: 24 }, (_, hour) => (hour >= 8 && hour <= 16 ? 2 : 0.2));
    const regionData = { sun: mkData({ regionId: "sun", profile: [...counted], peakGW: 2, wasteStatus }) };
    finalizeRegionData(regionData, [region]);
    expect(regionData.sun.profile).toEqual(counted);
    expect(solarShareAtHour(region, 2, regionData.sun)).toBe(1);
    // An estimate with the same hours is dark at night, in the profile and in the share of solar.
    const estimate = { ...region, tier: "live-domestic-anchored" as const };
    expect(solarShareAtHour(estimate, 2, { ...regionData.sun, wasteStatus: undefined })).toBe(0);
  });

  it("keeps the sum of the hours of every committed record, because the 30-day total stays", () => {
    const folder = "data/snapshots/last-good";
    const files = readdirSync(folder).filter((file) => file.endsWith(".json"));
    const records = recordsById(files.map((file) => JSON.parse(readFileSync(join(folder, file), "utf8"))));
    const rows = REGIONS.flatMap(({ id }) => (records.has(id) ? [[id, { ...records.get(id)! }] as const] : []));
    expect(rows.length).toBeGreaterThan(200);
    const shown = finalizeRegionData(Object.fromEntries(rows), REGIONS);
    for (const [id] of rows) {
      const before = sum(records.get(id)!.profile);
      expect(Math.abs(sum(shown[id].profile) - before), id).toBeLessThanOrEqual(1e-9 * before);
    }
  });

  it("back-fills a missing confidenceTier from regionTier", () => {
    const regions = [mkRegion({ id: "a", kind: "wind", tier: "estimated" })];
    const regionData: Record<string, RegionData> = { a: mkData({ regionId: "a" }) };

    finalizeRegionData(regionData, regions);

    expect(regionData.a.confidenceTier).toBe("T3-modelled");
  });

  it("preserves a confidenceTier already set by the loader", () => {
    const regions = [mkRegion({ id: "a", kind: "wind", tier: "live" })];
    const regionData: Record<string, RegionData> = {
      a: mkData({ regionId: "a", confidenceTier: "T1a-live-tso" }),
    };

    finalizeRegionData(regionData, regions);

    expect(regionData.a.confidenceTier).toBe("T1a-live-tso");
  });
});
