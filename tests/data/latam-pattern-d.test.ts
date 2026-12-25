import { describe, it, expect } from "vitest";
import { REGIONS } from "../../src/lib/regions";
import { buildAllStatics } from "../../src/data/statics.json";
import { TSO_GRID_MARKERS } from "../../src/data/tso-grid-markers.json";
import { UNPUBLISHED_WASTE_IDS } from "../../src/lib/unpublished-waste";

/**
 * Phase-2.7 Pattern-D — Latin-America bulk-add coverage test.
 *
 * Asserts that the T3 regions sourced from
 * `data/coverage-audit/2026-04-26-latin-america.csv` (the
 * `recommended_action: introduce-as-T3` subset) are present in the canonical
 * `REGIONS` table, and that none of them rests on a yearly anchor any more.
 * Uses a rough Latin-American bounding box for lat/lon sanity checks.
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
 * Between September and December 2026 their anchors were dropped, because they
 * rested on the country's capacity or output, or cited no document that has
 * them. These six have a loader that collects the operator's output; the others
 * are tso-grid-markers.
 */
const GENERATION_LOADER_IDS = ["guatemala", "el-salvador", "nicaragua", "dominican-republic", "bolivia", "french-guiana"];
const MARKER_IDS = new Set(TSO_GRID_MARKERS.map((m) => m.id));

const ALLOWED_REGION_KINDS = new Set([
  "solar",
  "wind",
  "hydro",
  "mixed",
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

  it("have no yearly anchor, and a waste figure only where one is published", () => {
    expect(NEW_LATAM_IDS.filter((id) => !MARKER_IDS.has(id))).toEqual(GENERATION_LOADER_IDS);
    const statics = buildAllStatics();
    expect(NEW_LATAM_IDS.filter((id) => statics[id])).toEqual([]);
    expect(NEW_LATAM_IDS.filter((id) => !UNPUBLISHED_WASTE_IDS.has(id))).toEqual(["dominican-republic"]);
  });

  it("all new region ids are kebab-case and unique within REGIONS", () => {
    const ids = REGIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of NEW_LATAM_IDS) {
      expect(id).toMatch(/^[a-z]+(-[a-z0-9]+)*$/);
    }
  });

  it("Cuba's row is kind: mixed, not solar", () => {
    expect(REGIONS.find((r) => r.id === "cuba")?.kind).toBe("mixed");
  });

  it("French Guiana row records that its placeholder static was dropped", () => {
    const guf = REGIONS.find((r) => r.id === "french-guiana");
    expect(guf).toBeDefined();
    expect(guf?.country).toBe("GUF");
    expect(guf?.source).toMatch(/0\.05 TWh\/yr static .* was dropped 2026-11-18/);
    expect(guf?.source).toMatch(/waste unpublished/);
  });
});
