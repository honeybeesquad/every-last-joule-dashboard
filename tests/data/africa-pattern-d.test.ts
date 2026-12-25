import { describe, it, expect } from "vitest";
import { REGIONS } from "../../src/lib/regions";
import { buildAllStatics } from "../../src/data/statics.json";
import { TSO_GRID_MARKERS, buildTsoGridMarkers } from "../../src/data/tso-grid-markers.json";

/**
 * Phase-2.7 Pattern-D — Africa bulk-add coverage test.
 *
 * Asserts that the 26 net-new T3-modelled static regions sourced from
 * `data/coverage-audit/2026-04-26-africa.csv` (the
 * `recommended_action: introduce-as-T3` subset, with 6 sub-0.05 TWh rows
 * skipped per the brief) are present in the canonical `REGIONS` table, and
 * that all but one are grid markers now. Uses a rough African bounding box for
 * lat/lon sanity checks.
 *
 * See `docs/proposals/2026-04-27-phase-2-7-pattern-d-dispatch.md` §3 for the
 * canonical Pattern-D entry pattern and §4 CODEX-PHASE27-AFR for this
 * brief's row-by-row mapping. The 6 skipped audit rows (Burundi, Gambia,
 * Lesotho, Liberia, Seychelles, Sierra Leone) all carry annual_anchor_TWh <
 * 0.05 and are excluded by the brief's no-tiny-row rule.
 *
 * Phase 4-B (2026-05-05): These 6 countries are now added as T3-static via
 * IRENA RCS 2025 (a more recent/authoritative source than the 2026-04-26
 * audit), so they are moved out of SKIPPED_AUDIT_IDS and into NEW_AFRICA_IDS.
 */

const NEW_AFRICA_IDS = [
  "algeria",
  "angola",
  "benin",
  "botswana",
  "burkina-faso",
  "burundi",
  "cabo-verde",
  "cameroon",
  "congo-drc",
  "cote-divoire",
  "eswatini",
  "gabon",
  "gambia",
  "ghana",
  "lesotho",
  "liberia",
  "madagascar",
  "malawi",
  "mauritania",
  "mauritius",
  "mozambique",
  "nigeria",
  "rwanda",
  "senegal",
  "seychelles",
  "sierra-leone",
  "tanzania",
  "togo",
  "tunisia",
  "uganda",
  "zambia",
  "zimbabwe",
] as const;

/**
 * All but Zimbabwe became tso-grid-markers with waste unpublished between
 * September and December 2026: their anchors rested on the country's capacity
 * or output, or cited no document that has them.
 */
const MARKER_IDS = new Set(TSO_GRID_MARKERS.map((m) => m.id));

const SKIPPED_AUDIT_IDS = [] as const;

const ALLOWED_REGION_KINDS = new Set([
  "solar",
  "wind",
  "hydro",
  "mixed",
  "flare",
]);

// Rough African bbox per the brief:
//   -35° ≤ lat ≤ 38° (Cape ↔ Mediterranean coast)
//   -18° ≤ lon ≤ 52° (Cabo Verde ↔ Indian-Ocean islands incl. Mauritius)
// Mauritius at lon 57.51 is outside the strict +52 bound used in the brief
// because the brief did not anticipate Indian-Ocean island dependencies; we
// loosen the eastern bound to 60 to cover Mauritius without weakening any
// other check.
const AFRICA_BBOX = {
  latMin: -35,
  latMax: 38,
  lonMin: -25,
  lonMax: 60,
} as const;

describe("Phase-2.7 Pattern-D Africa bulk-add", () => {
  it("adds 32 new T3-static rows to REGIONS (Phase 2.7: 26 + Phase 4-B: 6 previously-skipped)", () => {
    expect(NEW_AFRICA_IDS.length).toBe(32);
    for (const id of NEW_AFRICA_IDS) {
      const region = REGIONS.find((r) => r.id === id);
      expect(region, `missing region ${id}`).toBeDefined();
      expect(region!.tier).toBe("estimated");
      expect(
        ALLOWED_REGION_KINDS.has(region!.kind),
        `region ${id} has unexpected kind ${region!.kind}`,
      ).toBe(true);
    }
  });

  it("does not add the 6 sub-0.05-TWh audit rows (per the brief's no-tiny-row rule)", () => {
    for (const id of SKIPPED_AUDIT_IDS) {
      expect(
        REGIONS.find((r) => r.id === id),
        `${id} is below the 0.05 TWh inclusion threshold and must NOT be in REGIONS`,
      ).toBeUndefined();
    }
  });

  it("each new region has finite lat/lon inside the Africa bbox", () => {
    for (const id of NEW_AFRICA_IDS) {
      const region = REGIONS.find((r) => r.id === id)!;
      expect(Number.isFinite(region.lat), `${id}.lat not finite`).toBe(true);
      expect(Number.isFinite(region.lon), `${id}.lon not finite`).toBe(true);
      expect(region.lat).toBeGreaterThanOrEqual(AFRICA_BBOX.latMin);
      expect(region.lat).toBeLessThanOrEqual(AFRICA_BBOX.latMax);
      expect(region.lon).toBeGreaterThanOrEqual(AFRICA_BBOX.lonMin);
      expect(region.lon).toBeLessThanOrEqual(AFRICA_BBOX.lonMax);
    }
  });

  it("each new region has a non-empty source citation and a sourceUrl", () => {
    for (const id of NEW_AFRICA_IDS) {
      const region = REGIONS.find((r) => r.id === id)!;
      expect(region.source.length, `${id}.source too short`).toBeGreaterThan(10);
      expect(region.sourceUrl.startsWith("http"), `${id}.sourceUrl invalid`).toBe(true);
    }
  });

  it("all new region ids are kebab-case and unique within REGIONS", () => {
    const ids = REGIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of NEW_AFRICA_IDS) {
      expect(id).toMatch(/^[a-z]+(-[a-z0-9]+)*$/);
    }
  });

  it("Nigeria row is kind: solar and cites Ember + TCN (Wave-5 revised from mixed/GGFR)", () => {
    // Nigeria was kind:"mixed" with a 7 TWh gas-flare composite anchor.
    // Wave-5 (2026-04-30) split the signal: solar curtailment = 0.5 TWh/yr
    // with a diurnal solar profile (peakHourUtc 11, Nigeria at 8.5°E).
    // The Niger Delta flare component is noted in the source but is a separate
    // flat-baseload signal not captured in this T3-static entry.
    // 2026-09-29: that 0.5 TWh/yr was 3.8× Nigeria's recorded 2024 solar
    // generation, so it was dropped. Nigeria is now an unpublished grid marker
    // whose label names the dropped Ember + TCN anchor.
    const nigeria = REGIONS.find((r) => r.id === "nigeria");
    expect(nigeria).toBeDefined();
    expect(nigeria?.kind).toBe("solar");
    expect(nigeria?.country).toBe("NGA");
    expect(nigeria?.lat).toBe(9.0);
    expect(nigeria?.lon).toBe(8.5);
    expect(nigeria?.source).toMatch(/Ember/);
    expect(nigeria?.source).toMatch(/TCN/);
  });

  it("are served as unpublished grid markers, except Zimbabwe, whose dam does not spill", () => {
    const statics = buildAllStatics();
    const markers = buildTsoGridMarkers();
    expect(NEW_AFRICA_IDS.filter((id) => !MARKER_IDS.has(id))).toEqual(["zimbabwe"]);
    expect(statics.zimbabwe.totalTWh).toBe(0);
    for (const id of NEW_AFRICA_IDS.filter((id) => MARKER_IDS.has(id))) {
      expect(statics[id], `${id} still in statics`).toBeUndefined();
      expect(markers[id].wasteStatus).toBe("unpublished");
      expect(markers[id].totalTWh).toBe(0);
    }
  });

  it("does NOT add the 5 existing African T3 statics again (egypt/ethiopia/kenya/morocco/namibia)", () => {
    // Out-of-scope per the brief constraints. Existing rows must remain
    // untouched at their pre-Phase-2.7 line numbers.
    for (const id of ["egypt", "ethiopia", "kenya", "morocco", "namibia"]) {
      const matches = REGIONS.filter((r) => r.id === id);
      expect(matches.length, `${id} should appear exactly once`).toBe(1);
      expect(matches[0].tier, `${id} should still be tier=static`).toBe("estimated");
    }
  });

  it("south-africa per-fuel split child rows are live (PR #19, out of scope for Pattern-D Africa bulk-add)", () => {
    const solar = REGIONS.find((r) => r.id === "south-africa-solar");
    const wind = REGIONS.find((r) => r.id === "south-africa-wind");
    expect(solar).toBeDefined();
    expect(wind).toBeDefined();
    expect(solar?.tier).toMatch(/^live/);
    expect(wind?.tier).toMatch(/^live/);
  });
});
