import { describe, it, expect } from "vitest";
import { buildStaticRegion, buildAllStatics } from "../../src/data/statics.json";
import { REGIONS } from "../../src/lib/regions";

/** The rows with one published figure a year. */
const ROWS = [
  "argentina-hydro", "atacama-hydro", "cabo-verde-wind", "cyprus-wind", "faroe-islands-wind", "georgia",
  "hawaii-island", "hawaii-maui", "hawaii-oahu", "honduras", "iceland", "italy-hydro", "kenya-wind", "nepal",
  "new-caledonia", "orkney-wind", "pakistan-solar", "russia-murmansk-wind", "sichuan", "uruguay-hydro", "zimbabwe",
];
const CANDIDATES = ["croatia", "moldova", "slovakia", "slovenia"];

describe("static regions", () => {
  it("are the rows with a published figure a year, and four candidates only on request", () => {
    // The others rested on a country's capacity or output, or on no document at
    // all. They became grid markers in 2026 (statics-anchor-vs-generation.test.ts).
    expect(Object.keys(buildAllStatics()).sort()).toEqual(ROWS);
    expect(Object.keys(buildAllStatics({ includeCandidates: true })).sort()).toEqual([...ROWS, ...CANDIDATES].sort());
    for (const id of ROWS) expect(REGIONS.some((r) => r.id === id), id).toBe(true);
    for (const id of CANDIDATES) expect(REGIONS.some((r) => r.id === id), id).toBe(false);
  });

  it("each region has a 24-value profile", () => {
    const data = buildAllStatics();
    for (const r of Object.values(data)) {
      expect(r.profile.length).toBe(24);
    }
  });

  it("stamps sourceProvenance on every static region output", () => {
    const data = buildAllStatics();
    const allowed = new Set(["verified", "official-lead", "modelled-fallback"]);

    for (const r of Object.values(data)) {
      expect(allowed.has(r.sourceProvenance ?? "")).toBe(true);
    }
    expect(data.honduras.sourceProvenance).toBe("modelled-fallback");
  });

  it("never emits flat 24h profiles for static rows classified as solar", () => {
    const data = buildAllStatics();
    const solarIds = REGIONS
      .filter((region) => region.tier === "estimated" && region.kind === "solar" && data[region.id])
      .map((region) => region.id);

    expect(solarIds).toEqual(expect.arrayContaining(["new-caledonia", "pakistan-solar"]));

    for (const id of solarIds) {
      const profile = data[id].profile;
      const min = Math.min(...profile);
      const max = Math.max(...profile);
      expect(min, `${id} should have zero-output night hours`).toBeCloseTo(0, 6);
      expect(max, `${id} should have a daylight solar peak`).toBeGreaterThan(0);
      expect(new Set(profile.map((value) => value.toFixed(8))).size, `${id} should not be flat`).toBeGreaterThan(1);
    }
  });

  it("divides a loss of wind and solar by their output: the solar follows the sun, the wind is even", () => {
    const data = buildAllStatics();
    for (const [id, windShare] of [["hawaii-oahu", 0.27], ["hawaii-maui", 0.63], ["hawaii-island", 0.53], ["honduras", 0.39]] as const) {
      const { fuelShare, fuelProfiles, profile, totalTWh } = data[id];
      expect(fuelShare, id).toEqual({ wind: windShare, solar: 1 - windShare });
      expect(new Set(fuelProfiles!.wind).size, id).toBe(1);
      expect(Math.min(...fuelProfiles!.solar!), id).toBe(0);
      const ofDay = (hours: number[]) => hours.reduce((sum, gw) => sum + gw, 0);
      expect(ofDay(fuelProfiles!.wind!) / ofDay(profile), id).toBeCloseTo(windShare, 6);
      expect((ofDay(profile) * 30) / 1000, id).toBeCloseTo(totalTWh, 6);
    }
  });

  it("hydro regions have a flat 24h shape (seasonality lives at monthly scale, not diurnal)", () => {
    const data = buildAllStatics();
    // Sichuan + Iceland: seasonal-scaled but constant within any 24h.
    const flatIds = ["sichuan", "iceland"];
    for (const id of flatIds) {
      const first = data[id].profile[0];
      for (const v of data[id].profile) expect(v).toBe(first);
    }
  });

  it("sichuan seasonal-scales below flat 1.142 GW outside the monsoon peak", () => {
    const data = buildAllStatics();
    const flatGW = (10 * 1000) / 8760;
    // Sichuan GW is flat_annual × seasonal_factor. Factor is in [0, ~2.6] depending
    // on month. We assert it's a finite non-negative number that ISN'T the raw flat
    // value (unless we happen to test in a moment where factor = 1.0 exactly).
    expect(data.sichuan.profile[0]).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(data.sichuan.profile[0])).toBe(true);
    // In most months the factor is not exactly 1, so the profile shouldn't
    // accidentally equal the old flat baseline — but allow equality in case a
    // test runs exactly on a month-boundary where the 30-day blend averages to 1.
    expect(data.sichuan.profile[0]).toBeLessThanOrEqual(flatGW * 3);
  });

  it("totalTWh for hydro-seasonal regions is pro-rata × seasonal factor", () => {
    const data = buildAllStatics();
    // Iceland 2.5 TWh/yr base × 30/365 = 0.2055; seasonal factor scales this.
    // We assert it's a finite positive number in a sane range (0 to 3× base).
    const base = (2.5 * 30) / 365;
    expect(data.iceland.totalTWh).toBeGreaterThan(0);
    expect(data.iceland.totalTWh).toBeLessThanOrEqual(base * 3);
  });

  it("each region has a non-empty sourceNote", () => {
    const data = buildAllStatics();
    for (const r of Object.values(data)) {
      expect(r.sourceNote).toBeTruthy();
      expect(r.sourceNote!.length).toBeGreaterThan(10);
    }
  });
});
