import { describe, it, expect, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  buildChinaRegionFromAnchor,
  buildChinaMixedRegionFromAnchors,
  floorCaveat,
  floorMonthsCaveat,
  anchoredFuelShare,
} from "../src/lib/chinaParse.js";

const dir = mkdtempSync(join(tmpdir(), "china-build-"));
const store = join(dir, "china-anchors.json");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// RegionData stores 30d totalTWh; annual = totalTWh * 365/30.
const annual = (r: { totalTWh: number }) => (r.totalTWh * 365) / 30;

// January 1 TWh, February 2 ... December 12.
const monthlyTWh = Array.from({ length: 12 }, (_, i) => i + 1);
const at = (iso: string) => buildChinaRegionFromAnchor("xinjiang-wind", "wind", 6.33, 5.0, "fallback note", store, new Date(iso));

describe("buildChinaRegionFromAnchor", () => {
  it("falls back to estimated tier when the store is absent", () => {
    const r = buildChinaRegionFromAnchor("xinjiang-wind", "wind", 6.33, 5.0, "fallback note", store);
    expect(r.confidenceTier).toBe("T3-modelled");
    expect(annual(r)).toBeCloseTo(5.0, 1);
  });

  it("uses the refreshed anchor but stays T3-modelled with honest provenance (no live promotion)", () => {
    writeFileSync(
      store,
      JSON.stringify({
        generatedAt: "2026-08-20T00:00:00Z",
        anchors: [{ regionId: "xinjiang-wind", annualTWh: 78, monthlyTWh, latestMonth: "2026-06", source: "ember x" }],
      }),
    );
    const r = at("2026-06-30T12:00:00Z");
    // No tier promotion: still T3-modelled (typical shape scaled to a published anchor).
    expect(r.confidenceTier).toBe("T3-modelled");
    // Provenance is modelled-fallback, NOT verified (guide §5: a typical-shape
    // profile scaled to a published anchor is T3, never "verified").
    expect(r.sourceProvenance).toBe("modelled-fallback");
    // sourceStatus is cached (committed refreshed file, not a live fetch this build).
    expect(r.sourceStatus).toBe("cached");
    // lastSuccessAt derives from latestMonth, not Date.now().
    expect(r.lastSuccessAt).toBe("2026-06-01T00:00:00.000Z");
    // The anchor's June, not the 5.0 fallback.
    expect(r.totalTWh).toBeCloseTo(6, 10);
    // Uncertainty envelope is recomputed and in-band (low <= peakGW <= high).
    expect(r.peakGW).toBeGreaterThanOrEqual(r.uncertaintyLowGW ?? 0);
    expect(r.peakGW).toBeLessThanOrEqual(r.uncertaintyHighGW ?? 0);
  });

  it("gives the 30 days to `now` the energy of the calendar months they fall in", () => {
    // 30 days to 28 February: all of February's 2 TWh, and 2 of January's 31 days.
    const february = at("2027-02-28T00:00:00Z");
    expect(february.totalTWh).toBeCloseTo(2 + (1 * 2) / 31, 10);
    // 30 days to 10 July: 10 days of July and 20 of June.
    expect(at("2026-07-10T23:59:00Z").totalTWh).toBeCloseTo((7 * 10) / 31 + (6 * 20) / 30, 10);
    // The hourly profile and the note follow the total.
    expect((february.profile.reduce((a, b) => a + b, 0) * 30) / 1000).toBeCloseTo(february.totalTWh, 6);
    expect(february.sourceNote).toContain("ember x — current 30-day seasonal factor 0.32×; ");
  });
});

describe("the output of China's rows", () => {
  const path = join(dir, "output.json");
  const monthlyGenerationTWh = monthlyTWh.map((twh) => twh * 10);
  const row = { annualTWh: 78, monthlyTWh, monthlyGenerationTWh, latestMonth: "2026-06", source: "x" };
  const now = new Date("2027-02-28T00:00:00Z");
  writeFileSync(path, JSON.stringify({
    anchors: ["gansu-wind", "gansu-solar", "china-tianjin-wind", "china-tianjin-solar"].map((regionId) => ({ ...row, regionId })),
  }));
  const daily = (profile?: number[]) => profile!.reduce((a, b) => a + b, 0);

  it("covers the same 30 days as the loss, and shows no share, which would only be the rate", () => {
    const wind = buildChinaRegionFromAnchor("gansu-wind", "wind", 5, 1, "note", path, now);
    // All of February's 20 TWh, and 2 of January's 31 days.
    expect(wind.generationTotalTWh).toBeCloseTo(20 + (10 * 2) / 31, 10);
    expect(wind.generationTotalTWh! / wind.totalTWh).toBeCloseTo(10, 10);
    expect((daily(wind.generationProfile) * 30) / 1000).toBeCloseTo(wind.generationTotalTWh!, 6);
    expect(wind.generationBasis).toBe("derived-from-generation");
    expect(wind.sourceNote).toContain("output from the same months of Ember's file, over a typical day");
  });

  it("follows the sun for solar and the wind for wind, whatever hours the loss has", () => {
    const [wind, solar] = (["wind", "solar"] as const).map((fuel) => buildChinaRegionFromAnchor(`gansu-${fuel}`, fuel, 5, 1, "note", path, now));
    const peak = (profile?: number[]) => profile!.indexOf(Math.max(...profile!));
    expect([14, 15]).toContain(peak(wind.generationProfile)); // around 23:00 in Beijing
    expect([4, 5]).toContain(peak(wind.profile)); // most of the lost wind is lost at noon
    expect([4, 5]).toContain(peak(solar.generationProfile));
    expect(solar.generationProfile![17]).toBe(0);
  });

  it("adds wind and solar up on a mixed row", () => {
    const mixed = buildChinaMixedRegionFromAnchors("china-tianjin", { wind: 0.5, solar: 0.5 }, 1, "note", 4, path, now);
    expect(mixed.generationTotalTWh).toBeCloseTo(2 * (20 + (10 * 2) / 31), 10);
    expect((daily(mixed.generationProfile) * 30) / 1000).toBeCloseTo(mixed.generationTotalTWh!, 6);
    expect(mixed.generationBasis).toBe("derived-from-generation");
    expect(mixed.sourceNote).toContain("output from the same months of Ember's file");
  });

  it("is left out for a store that has no generation by month", () => {
    const old = join(dir, "no-output.json");
    writeFileSync(old, JSON.stringify({ anchors: [{ ...row, regionId: "gansu-wind", monthlyGenerationTWh: undefined }] }));
    const wind = buildChinaRegionFromAnchor("gansu-wind", "wind", 5, 1, "note", old, now);
    expect(wind).not.toHaveProperty("generationTotalTWh");
    expect(wind.sourceNote).not.toContain("output");
  });
});

describe("floorCaveat", () => {
  it("labels placeholder-floor rates on mixed regions", () => {
    expect(floorCaveat(true, true)).toContain("not published rates");
    expect(floorCaveat(true, false)).toContain("wind rate is a 0.05% placeholder floor");
    expect(floorCaveat(false, true)).toContain("solar rate is a 0.05% placeholder floor");
    expect(floorCaveat(false, false)).toBe("");
  });
});

describe("floorMonthsCaveat", () => {
  it("names the months, and the fuel on a mixed region", () => {
    const tail = " at a 0.05% placeholder floor (published utilisation ~100%), not a published rate";
    expect(floorMonthsCaveat([])).toBe("");
    expect(floorMonthsCaveat([8])).toBe(`; August${tail}`);
    expect(floorMonthsCaveat([7, 8, 9], "wind")).toBe(`; wind in July, August and September${tail}`);
  });

  it("goes on a mixed region's note, except where the whole year is at the floor", () => {
    const path = join(dir, "mixed.json");
    const row = { annualTWh: 78, monthlyTWh, latestMonth: "2026-06", source: "x" };
    writeFileSync(path, JSON.stringify({
      anchors: [
        { ...row, regionId: "china-tianjin-wind", rateFloored: true, floorMonths: monthlyTWh },
        { ...row, regionId: "china-tianjin-solar", rateFloored: false, floorMonths: [7, 8] },
      ],
    }));
    const { sourceNote } = buildChinaMixedRegionFromAnchors("china-tianjin", { wind: 0.5, solar: 0.5 }, 1, "note", 4, path);
    expect(sourceNote).toContain("the wind rate is a 0.05% placeholder floor");
    expect(sourceNote).toContain("; solar in July and August at a 0.05% placeholder floor");
    expect(sourceNote).not.toContain("wind in");
  });
});

describe("the hours of the lost wind", () => {
  const share = (r: { profile: number[] }) =>
    r.profile.slice(2, 9).reduce((a, b) => a + b, 0) / r.profile.reduce((a, b) => a + b, 0);
  const build = (fuel: "wind" | "solar") => buildChinaRegionFromAnchor(`gansu-${fuel}`, fuel, 5, 1, "note", join(dir, "none.json"));

  it("puts more than half of it between 10:00 and 17:00 in Beijing, and nearly all of the solar", () => {
    expect(share(build("wind"))).toBeCloseTo(0.59, 2);
    expect(share(build("solar"))).toBeCloseTo(0.87, 2);
  });

  it("says so in the note of a wind row and of a mixed one, not of a solar one", () => {
    const path = join(dir, "hours.json");
    const row = { annualTWh: 78, monthlyTWh, latestMonth: "2026-06", source: "x" };
    writeFileSync(path, JSON.stringify({ anchors: ["gansu-wind", "gansu-solar", "china-tianjin-wind", "china-tianjin-solar"].map((regionId) => ({ ...row, regionId })) }));
    const hours = "55% of the lost wind around solar noon and the rest when the wind blows";
    expect(buildChinaRegionFromAnchor("gansu-wind", "wind", 5, 1, "note", path).sourceNote).toContain(hours);
    expect(buildChinaRegionFromAnchor("gansu-solar", "solar", 5, 1, "note", path).sourceNote).not.toContain("hours");
    expect(buildChinaMixedRegionFromAnchors("china-tianjin", { wind: 0.5, solar: 0.5 }, 1, "note", 4, path).sourceNote).toContain(hours);
  });
});

describe("anchoredFuelShare", () => {
  it("splits an anchored mixed region by its anchors", () => {
    const share = anchoredFuelShare(0.153, 0.373, { wind: 0.55, solar: 0.45 });
    expect(share.wind).toBeCloseTo(0.2909, 4);
    expect(share.solar).toBeCloseTo(0.7091, 4);
  });

  it("keeps the fallback share when both anchors are zero", () => {
    expect(anchoredFuelShare(0, 0, { wind: 0.55, solar: 0.45 })).toEqual({ wind: 0.55, solar: 0.45 });
  });
});
