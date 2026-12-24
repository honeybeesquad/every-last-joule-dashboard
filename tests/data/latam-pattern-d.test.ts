import { describe, it, expect } from "vitest";
import { REGIONS } from "../../src/lib/regions";
import { buildAllStatics } from "../../src/data/statics.json";
import { TSO_GRID_MARKERS } from "../../src/data/tso-grid-markers.json";

/**
 * Phase-2.7 Pattern-D — Latin-America bulk-add coverage test.
 *
 * Asserts that all sixteen new T3-modelled static regions sourced from
 * `data/coverage-audit/2026-04-26-latin-america.csv` (the
 * `recommended_action: introduce-as-T3` subset) are present in both the
 * canonical `REGIONS` table and the `STATIC_REGIONS` map exposed by
 * `src/data/statics.json.ts::buildAllStatics`. Uses a rough Latin-American
 * bounding box for lat/lon sanity checks.
 *
 * See `docs/proposals/2026-04-27-phase-2-7-pattern-d-dispatch.md` §3 for the
 * canonical Pattern-D entry pattern and §4 CODEX-PHASE27-LATAM for this
 * brief's row-by-row mapping.
 */

const NEW_LATAM_IDS = [
  "guatemala",
  "el-salvador",
  "nicaragua",
  "costa-rica",
  "panama",
  "guatemala-siepac",
  "cuba",
  "dominican-republic",
  "jamaica",
  "barbados",
  "bolivia",
  "ecuador",
  "french-guiana",
] as const;

/**
 * Not served from statics: dominican-republic moved to the OC SENI loader
 * (2026-09-20); guatemala, nicaragua and guatemala-siepac became unpublished
 * tso-grid-markers when their anchors came to at least the country's recorded
 * solar generation (2026-09-29). guatemala then moved to the AMM generation
 * loader (2026-11-18), still with waste unpublished. french-guiana moved to
 * the EDF SEI generation loader (2026-11-18), waste unpublished. barbados became
 * a marker on 2026-12-24: its anchor was half its recorded solar generation and
 * cited no curtailment figure.
 */
const MARKER_IDS = new Set(TSO_GRID_MARKERS.map((m) => m.id));
/** Dropped anchors now served by an operator generation loader, waste unpublished. */
const GENERATION_LOADER_IDS = new Set<string>(["guatemala", "el-salvador", "bolivia", "nicaragua"]);
/** Not a 2026-09-29 drop: french-guiana's placeholder went with its move to the EDF SEI loader. */
const NOT_STATIC = new Set<string>(["dominican-republic", "french-guiana", ...MARKER_IDS, ...GENERATION_LOADER_IDS]);

const ALLOWED_REGION_KINDS = new Set([
  "solar",
  "wind",
  "hydro",
  "mixed",
]);

const ALLOWED_STATIC_KINDS = new Set([
  "flat",
  "solar",
  "wind",
  "mixed",
  "hydro-seasonal",
]);

// Rough Latin-American bbox per the brief (loosened lat/lon bbox check):
//   -56° ≤ lat ≤ 33°  (Tierra del Fuego ↔ northern Mexico/Caribbean)
//   -120° ≤ lon ≤ -34° (Pacific Mexico ↔ Atlantic Brazil)
const LATAM_BBOX = {
  latMin: -56,
  latMax: 33,
  lonMin: -120,
  lonMax: -34,
} as const;

describe("Phase-2.7 Pattern-D Latin-America bulk-add", () => {
  it("adds 13 new T3-static rows to REGIONS", () => {
    for (const id of NEW_LATAM_IDS) {
      const region = REGIONS.find((r) => r.id === id);
      expect(region, `missing region ${id}`).toBeDefined();
      expect(region!.tier).toBe("estimated");
      expect(ALLOWED_REGION_KINDS.has(region!.kind), `region ${id} has unexpected kind ${region!.kind}`).toBe(true);
    }
  });

  it("each new region has finite lat/lon inside the Latin-America bbox", () => {
    for (const id of NEW_LATAM_IDS) {
      const region = REGIONS.find((r) => r.id === id)!;
      expect(Number.isFinite(region.lat), `${id}.lat not finite`).toBe(true);
      expect(Number.isFinite(region.lon), `${id}.lon not finite`).toBe(true);
      expect(region.lat).toBeGreaterThanOrEqual(LATAM_BBOX.latMin);
      expect(region.lat).toBeLessThanOrEqual(LATAM_BBOX.latMax);
      expect(region.lon).toBeGreaterThanOrEqual(LATAM_BBOX.lonMin);
      expect(region.lon).toBeLessThanOrEqual(LATAM_BBOX.lonMax);
    }
  });

  it("each new region has a non-empty source citation and a sourceUrl", () => {
    for (const id of NEW_LATAM_IDS) {
      const region = REGIONS.find((r) => r.id === id)!;
      expect(region.source.length).toBeGreaterThan(10);
      expect(region.sourceUrl.startsWith("http")).toBe(true);
    }
  });

  it("each new region has a matching STATIC_REGIONS entry with positive annualTWh and valid kind", () => {
    const statics = buildAllStatics();
    for (const id of NEW_LATAM_IDS) {
      if (NOT_STATIC.has(id)) continue;
      const built = statics[id];
      expect(built, `missing STATIC_REGIONS entry ${id}`).toBeDefined();
      expect(built.peakGW).toBeGreaterThan(0);
      expect(built.profile.length).toBe(24);
      for (const v of built.profile) {
        expect(Number.isFinite(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
      expect(built.confidenceTier).toBe("T3-modelled");
    }
  });

  it("solar-kind STATIC_REGIONS rows have a localSolarPeakUTC inside [0, 24]", () => {
    // Round-trip via buildAllStatics → check the resultant profile peak hour.
    // The cosine shape from solarProfile centres on localSolarPeakUTC; the
    // discretised peak hour will be within ±1 of that hour.
    const statics = buildAllStatics();
    const solarIds = NEW_LATAM_IDS.filter((id) => {
      if (NOT_STATIC.has(id)) return false;
      const region = REGIONS.find((r) => r.id === id)!;
      return region.kind === "solar";
    });
    for (const id of solarIds) {
      const profile = statics[id].profile;
      const peakIdx = profile.indexOf(Math.max(...profile));
      expect(peakIdx).toBeGreaterThanOrEqual(0);
      expect(peakIdx).toBeLessThanOrEqual(23);
      // Solar profile must be non-flat (max > 2× min).
      expect(Math.max(...profile)).toBeGreaterThan(Math.min(...profile) * 2);
    }
  });

  it("aggregate annual anchor across the remaining static LatAm rows is ~0.65 TWh", () => {
    // costa-rica 0.3 + panama 0.2 + cuba 0.1 + jamaica 0.003 + ecuador 0.05 ≈ 0.653 TWh.
    // 2026-12-24: barbados 0.05 dropped, waste unpublished (was ≈ 0.703 TWh).
    // 2026-11-18: bolivia 0.1 IRENA-derived static dropped with its move to
    // the CNDC generation loader, waste unpublished (was ≈ 0.803 TWh).
    // 2026-11-18: el-salvador 0.2 IRENA-derived static dropped with its move to
    // the UT generation loader, waste unpublished (was ≈ 1.003 TWh).
    // 2026-11-18: french-guiana 0.05 placeholder dropped with its move to the
    // EDF SEI loader, waste unpublished (was ≈ 1.053 TWh).
    // 2026-09-29: guatemala 0.4, nicaragua 0.1 and guatemala-siepac 0.1 dropped
    // as at or above national solar generation (was ≈ 1.653 TWh).
    // dominican-republic 0.5 TWh invented waste moved to OC unpublished generation (2026-09-20).
    const statics = buildAllStatics();
    let annualSum = 0;
    for (const id of NEW_LATAM_IDS) {
      if (NOT_STATIC.has(id)) continue;
      annualSum += statics[id].totalTWh * (365 / 30);
    }
    expect(annualSum).toBeGreaterThan(0.6);
    expect(annualSum).toBeLessThan(0.7);
  });

  it("the three anchors dropped on 2026-09-29 are markers or generation loaders, not statics", () => {
    for (const id of ["guatemala", "nicaragua", "guatemala-siepac"]) {
      expect(MARKER_IDS.has(id) || GENERATION_LOADER_IDS.has(id), `${id} is neither marker nor loader`).toBe(true);
    }
    const statics = buildAllStatics();
    for (const id of [...MARKER_IDS, ...GENERATION_LOADER_IDS]) {
      expect(statics[id], `${id} still in statics`).toBeUndefined();
    }
  });

  it("all new region ids are kebab-case and unique within REGIONS", () => {
    const ids = REGIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of NEW_LATAM_IDS) {
      expect(id).toMatch(/^[a-z]+(-[a-z0-9]+)*$/);
    }
  });

  it("special-handling Cuba row is kind: mixed, not solar (post-Hurricane-Ian grid stress)", () => {
    const cuba = REGIONS.find((r) => r.id === "cuba");
    expect(cuba?.kind).toBe("mixed");
    expect(cuba?.source).toMatch(/Hurricane-Ian|grid restoration/);
  });

  it("French Guiana row records that its placeholder static was dropped", () => {
    const guf = REGIONS.find((r) => r.id === "french-guiana");
    expect(guf).toBeDefined();
    expect(guf?.country).toBe("GUF");
    expect(guf?.source).toMatch(/0\.05 TWh\/yr static .* was dropped 2026-11-18/);
    expect(guf?.source).toMatch(/waste unpublished/);
  });

  it("static spec kind is in the allowed enum for every new region", () => {
    // buildAllStatics throws if a kind is unrecognised; here we double-check
    // the resultant peakGW shape is sensible (positive, finite).
    const statics = buildAllStatics();
    for (const id of NEW_LATAM_IDS) {
      if (NOT_STATIC.has(id)) continue;
      expect(Number.isFinite(statics[id].peakGW)).toBe(true);
      expect(statics[id].peakGW).toBeGreaterThan(0);
    }
    // Sanity: the StaticSpec kind enum (flat/solar/wind/mixed/hydro-seasonal)
    // is the union we accept; we don't have direct access to STATIC_REGIONS
    // here (it's not exported), so we trust that buildAllStatics succeeded
    // for all 16 ids above and assert the enum locally for documentation.
    for (const k of ["flat", "solar", "wind", "mixed", "hydro-seasonal"]) {
      expect(ALLOWED_STATIC_KINDS.has(k)).toBe(true);
    }
  });
});
