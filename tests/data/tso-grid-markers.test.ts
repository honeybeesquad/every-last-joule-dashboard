import { describe, expect, it } from "vitest";
import { buildTsoGridMarkers, TSO_GRID_MARKERS } from "../../src/data/tso-grid-markers.json";
import { REGIONS } from "../../src/lib/regions";
import { showsWastePillar } from "../../src/lib/waste-status";

describe("TSO grid markers", () => {
  it("emits unpublished empty generation for every marker id", () => {
    const data = buildTsoGridMarkers();
    expect(Object.keys(data).sort()).toEqual([...TSO_GRID_MARKERS.map((m) => m.id)].sort());
    for (const marker of TSO_GRID_MARKERS) {
      const row = data[marker.id];
      expect(row.wasteStatus).toBe("unpublished");
      expect(row.generationProfile).toHaveLength(24);
      expect(row.profile.every((v) => v === 0)).toBe(true);
      expect(showsWastePillar(row)).toBe(false);
      expect(row.confidenceTier).toBe("T3-modelled");
    }
  });

  it("puts the country's yearly output on the markers of whole fleets, and on no other figure", () => {
    const data = buildTsoGridMarkers();
    expect(data["us-hydro"].annualGeneration).toEqual({ twh: 241.7, year: 2025 });
    // Two gigawatt-hours. Two decimals of a terawatt-hour would leave none.
    expect(data["montserrat"].annualGeneration).toEqual({ twh: 0.002, year: 2024 });
    // The table has no figure for this fleet, so the marker brings its own.
    expect(data["japan-geo"].annualGeneration).toEqual({ twh: 3.9, year: 2024 });
    // Part of its country's fleet, so the country's output would overstate it: its own, or none.
    expect(data["kauai"].annualGeneration).toEqual({ twh: 0.133, year: 2025, partOfCountry: true });
    expect(data["kurdistan"].annualGeneration).toBeUndefined();
    // The trailing 30 days stay empty: a year's output divided by twelve is no observation.
    expect(data["us-hydro"].generationTotalTWh).toBe(0);
    expect(data["us-hydro"].generationProfile).toEqual(Array(24).fill(0));
  });

  it("name the fuels of an output that is of several", () => {
    const data = buildTsoGridMarkers();
    // The marker's fuels, for a figure of its own too.
    expect(data["aland"].annualGeneration).toEqual({ twh: 0.218, year: 2025, fuels: ["wind", "solar"] });
    // Only the hydro is known.
    expect(data["manitoba"].annualGeneration).toEqual({ twh: 31, year: 2024, partOfCountry: true, fuels: ["hydro"] });
    // The card and the region's page would call it "mixed" or "renewable" power.
    for (const { id } of REGIONS.filter((r) => r.kind === "mixed" && data[r.id]?.annualGeneration)) {
      expect(data[id].annualGeneration!.fuels, id).toBeDefined();
    }
  });

  it("show a year's output, or say why there is none", () => {
    const without = Object.values(buildTsoGridMarkers()).filter((row) => !row.annualGeneration);
    expect(without.map((row) => row.regionId).sort()).toEqual([
      "guatemala-siepac", "iraq-mainland", "kurdistan", "malaysia-sabah", "nt-pilbara", "nunavut",
    ]);
    for (const row of without) {
      expect(row.sourceNote, row.regionId).toMatch(/No output to show|no renewable output|No figure for (its solar|their) output/);
    }
  });

  it("includes Kauai, Railbelt, Maritimes, HK/Macau — PREPA and Grid-India are loaders now", () => {
    const ids = new Set(TSO_GRID_MARKERS.map((m) => m.id));
    for (const id of ["kauai", "alaska-railbelt", "new-brunswick", "hong-kong-clp", "macau"]) {
      expect(ids.has(id)).toBe(true);
    }
    expect(ids.has("puerto-rico-solar")).toBe(false);
    expect(ids.has("puerto-rico-wind")).toBe(false);
    expect(ids.has("india-grid-india")).toBe(false);
  });
});
