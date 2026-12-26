import { readFileSync } from "node:fs";
import { geoDistance } from "d3-geo";
import { describe, expect, it } from "vitest";
import { markerOutput, nationalOutput } from "../../src/lib/national-generation";
import { REGIONS } from "../../src/lib/regions";
import { FLEET_MARKER_IDS, TSO_GRID_MARKER_IDS, TSO_GRID_MARKERS } from "../../src/lib/tso-grid-markers";

// A country's fleet can be missing from the dataset without anyone noticing, as
// 84 were until December 2026, and so can a whole country or territory, as 14
// were. These tests go through the yearly output of every country and ask where
// its row is, and the row of each large fleet.

const KINDS = ["solar", "wind", "hydro", "geo"] as const;
const LARGE_TWH = 1;
/** Older figures are left over in the table, where a country stopped reporting. */
const RECENT = 2020;

const { countries } = JSON.parse(
  readFileSync(new URL("../../data/national-generation.json", import.meta.url), "utf-8"),
) as { countries: Record<string, unknown> };

/** Fleets without a row of their own kind, and the row of several fuels that holds them. */
const IN_A_MIXED_ROW: Record<string, string> = {
  "ARG/wind": "argentina",
  "DOM/solar": "dominican-republic",
  "HND/solar": "honduras",
  "IND/wind": "india-grid-india",
  "LKA/solar": "sri-lanka",
  "MAR/solar": "morocco",
  "MAR/wind": "morocco",
  "TWN/solar": "taiwan",
  "TWN/wind": "taiwan",
};

/** "Other renewables" in the table, but not geothermal power. */
const NOT_GEOTHERMAL = new Set(["CHE/geo"]);

const largeFleets = Object.keys(countries).flatMap((country) =>
  KINDS.map((kind) => ({ country, kind, output: nationalOutput(country, kind) })),
).filter(({ output }) => output && output.twh >= LARGE_TWH && output.year >= RECENT);

const rowsOf = (country: string, kind: string) => REGIONS.filter((r) => r.country === country && r.kind === kind);

describe("countries and territories", () => {
  it("each have a row, if they make power from sun, wind, water or heat", () => {
    const withRow = new Set(REGIONS.map((r) => r.country));
    const making = Object.keys(countries).filter((country) => KINDS.some((kind) => nationalOutput(country, kind)));
    expect(making.length).toBeGreaterThan(190);
    expect(making.filter((country) => !withRow.has(country))).toEqual([]);
  });
});

describe("large national fleets", () => {
  it("reads a table that has them", () => {
    expect(largeFleets.length).toBeGreaterThan(200);
  });

  it("each have a row", () => {
    const missing = largeFleets
      .filter(({ country, kind }) => rowsOf(country, kind).length === 0)
      .map(({ country, kind }) => `${country}/${kind}`)
      .filter((fleet) => !NOT_GEOTHERMAL.has(fleet));
    expect(missing.sort()).toEqual(Object.keys(IN_A_MIXED_ROW).sort());
  });

  it("are held by rows that exist, where they are in a row of several fuels", () => {
    for (const [fleet, id] of Object.entries(IN_A_MIXED_ROW)) {
      const row = REGIONS.find((r) => r.id === id);
      expect([row?.kind, row?.country], fleet).toEqual(["mixed", fleet.slice(0, 3)]);
    }
  });
});

describe("markers for a whole fleet", () => {
  const regionOf = (id: string) => REGIONS.find((r) => r.id === id)!;
  const whole = TSO_GRID_MARKERS.filter((m) => !m.partOfCountry && !m.annualGeneration?.partOfCountry);
  const degreesApart = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
    geoDistance([a.lon, a.lat], [b.lon, b.lat]) * (180 / Math.PI);

  it("are the only row of their country and kind", () => {
    // The output on the marker is the country's. A second row of the kind would
    // hold a part of it, and the marker would then claim too much.
    const shared = whole.map((m) => regionOf(m.id)).filter((r) => rowsOf(r.country, r.kind).length > 1);
    expect(shared.map((r) => r.id)).toEqual([]);
  });

  it("carry the output that earned them their place", () => {
    for (const marker of TSO_GRID_MARKERS.filter((m) => FLEET_MARKER_IDS.has(m.id))) {
      const output = markerOutput(marker, regionOf(marker.id));
      expect(output?.twh, marker.id).toBeGreaterThanOrEqual(LARGE_TWH);
      expect(output?.year, marker.id).toBeGreaterThanOrEqual(RECENT);
    }
  });

  it("keep clear of the rows with a figure, so that a click can tell them apart", () => {
    // At the globe's largest zoom 0.4 degrees is about ten pixels.
    const tooClose = REGIONS.filter((r) => FLEET_MARKER_IDS.has(r.id)).flatMap((marker) =>
      REGIONS.filter((r) => !TSO_GRID_MARKER_IDS.has(r.id) && degreesApart(marker, r) < 0.4).map((r) => `${marker.id} and ${r.id}`));
    expect(tooClose).toEqual([]);
  });

  it("show their own output or none when they are a part of the country's fleet", () => {
    const markerOf = (id: string) => TSO_GRID_MARKERS.find((m) => m.id === id)!;
    expect(markerOf("nova-scotia").partOfCountry).toBe(true);
    expect(markerOutput(markerOf("nova-scotia"), regionOf("nova-scotia"))).toBeUndefined();
    expect(markerOutput(markerOf("kauai"), regionOf("kauai"))).toEqual({ twh: 0.133, year: 2025, partOfCountry: true });
  });

  it("add up the output of a row with several fuels, if all of them are on record for the same year", () => {
    const several = TSO_GRID_MARKERS.filter((m) => m.fuels);
    expect(several.map((m) => regionOf(m.id).kind)).toEqual(several.map(() => "mixed"));
    const morocco = several.find((m) => m.id === "morocco")!;
    const parts = morocco.fuels!.map((fuel) => nationalOutput("MAR", fuel)!.twh);
    expect(markerOutput(morocco, regionOf("morocco"))!.twh).toBeCloseTo(parts.reduce((sum, twh) => sum + twh), 9);
    expect(markerOutput({ ...morocco, fuels: ["wind", "geo"] }, regionOf("morocco"))).toBeUndefined();
  });
});

describe("a country's output", () => {
  it("is the table's latest figure for the fuel", () => {
    expect(nationalOutput("USA", "hydro")).toEqual({ twh: 241.7, year: 2025 });
    expect(nationalOutput("ITA", "geo")).toEqual({ twh: 5.67, year: 2025 });
  });

  it("is undefined for a mix, an unknown country and a recorded zero", () => {
    expect(nationalOutput("USA", "mixed")).toBeUndefined();
    expect(nationalOutput("XXX", "hydro")).toBeUndefined();
    const zero = Object.keys(countries).find((c) => (countries[c] as Record<string, { twh: number } | null>).hydro?.twh === 0)!;
    expect(nationalOutput(zero, "hydro")).toBeUndefined();
  });
});
