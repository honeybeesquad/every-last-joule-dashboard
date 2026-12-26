import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STATIC_REGIONS } from "../../src/data/statics.json";
import { TSO_GRID_MARKERS } from "../../src/data/tso-grid-markers.json";
import { REGIONS } from "../../src/lib/regions";
import {
  anchorGroups,
  needsAFigure,
  verdict,
  type AnchorGroup,
  type NationalGeneration,
} from "../../scripts/lib/statics-anchor-check";
import { pickValue } from "../../scripts/research/national-generation";

const generation: NationalGeneration = JSON.parse(
  readFileSync(join(process.cwd(), "data", "national-generation.json"), "utf8"),
);
const groups = anchorGroups(REGIONS, STATIC_REGIONS, generation);

/**
 * The seventeen anchors dropped on 2026-09-29; now unpublished grid markers,
 * except those since wired to an operator generation loader (waste still
 * unpublished): guatemala (AMM, 2026-11-18) and nicaragua (CNDC nightly capture, 2026-11-18).
 */
const NOW_GENERATION_LOADERS = new Set(["guatemala", "nicaragua"]);
const DROPPED = [
  "benin", "botswana", "colombia-wind", "cote-divoire", "eswatini", "ghana", "guatemala",
  "guatemala-siepac", "laos", "libya", "myanmar", "nicaragua", "niger", "nigeria",
  "south-sudan", "sudan", "venezuela",
];

/**
 * Dropped on 2026-12-24. The first 27 claimed a quarter or more of the country's
 * generation of their fuel and cited no curtailment figure. Iran and Mongolia
 * had loaders that always fell back to such a figure. Colombia Solar's was a
 * share of the hydro spill that the Colombia region serves.
 */
const DROPPED_2026_12_24 = [
  "brunei", "syria", "vanuatu", "mauritania", "afghanistan", "burkina-faso",
  "tunisia", "somalia", "cabo-verde", "mali", "north-korea", "bahrain",
  "solomon-islands", "st-kitts-and-nevis", "st-lucia", "kiribati", "tonga", "bahamas",
  "barbados", "angola", "senegal", "algeria", "togo", "ukraine-wind",
  "samoa", "mauritius", "belarus-wind", "iran", "mongolia", "colombia-solar",
];

/**
 * Dropped on 2026-12-25, with the loaders that always fell back to such an
 * anchor: they rested on a country's capacity or output, or cited no document
 * that has them. Russia's hydro went too, and is a fleet marker with a fleet's
 * label. Two came back two days later: Pakistan's solar with the regulator's figure,
 * and the wind farm near Murmansk with a study's.
 */
const DROPPED_2026_12_25 = [
  "andorra", "antigua-and-barbuda", "armenia", "azerbaijan", "belarus-solar", "belize", "bhutan", "british-columbia",
  "burundi", "cambodia", "cameroon", "central-african-republic", "chad", "comoros", "congo-drc", "congo-republic",
  "costa-rica", "cuba", "djibouti", "dominica", "east-timor", "ecuador", "egypt", "equatorial-guinea", "eritrea",
  "ethiopia", "fiji", "gabon", "gambia", "grenada", "guinea", "guinea-bissau", "haiti", "indonesia", "iraq-mainland",
  "jamaica", "kazakhstan", "kurdistan", "kyrgyzstan", "lebanon", "lesotho", "liberia", "liechtenstein", "madagascar",
  "malawi", "maldives", "manitoba", "marshall-islands", "micronesia", "monaco", "morocco", "mozambique", "namibia",
  "nauru", "north-macedonia-solar", "nt-pilbara", "oman", "palau", "palestine", "panama",
  "papua-new-guinea", "rwanda", "san-marino", "sao-tome", "saudi-solar",
  "serbia-solar", "seychelles", "sierra-leone", "singapore", "sri-lanka", "st-vincent", "taiwan", "tajikistan",
  "tanzania", "thailand", "turkmenistan", "tuvalu", "uae", "uganda", "ukraine", "uzbekistan", "yemen", "zambia",
];

/** Shares of a quarter or more that a published figure supports. Its source is in statics.json.ts. */
const PUBLISHED_THIS_HIGH = [
  // The wind farms' yearly report: 27 GWh between available and made, against 80 GWh of output in 2024.
  "cabo-verde-wind: 34%",
  // The Environment Agency's 72 GWh, against 90 GWh of output in 2023.
  "faroe-islands-wind: 80%",
];

describe("statics anchors against national generation", () => {
  it("no anchor claims as much curtailment as the country recorded generating from that fuel", () => {
    const contradicted = groups
      .filter((g) => verdict(g) === "contradicted")
      .map(
        (g) =>
          `${g.regionIds.join(" + ")} (${g.country} ${g.fuels.join("+")}): anchor ${g.anchorTWh} TWh/yr, ` +
          `generation ${g.generationTWh} TWh (${g.years.join("/")})`,
      );
    expect(contradicted).toEqual([]);
  });

  it("no anchor claims a quarter or more of that generation without a published figure", () => {
    const large = groups
      .filter(needsAFigure)
      .map((g) => `${g.regionIds.join(" + ")}: ${Math.round((g.anchorTWh / g.generationTWh!) * 100)}%`);
    expect(large).toEqual(PUBLISHED_THIS_HIGH);
  });

  it("has output on record to test every anchor against", () => {
    expect(groups.filter((g) => verdict(g) === "untestable").flatMap((g) => g.regionIds)).toEqual([]);
  });

  it("the dropped anchors are markers whose served note is the page's label", () => {
    const markers = new Map(TSO_GRID_MARKERS.map((m) => [m.id, m]));
    const regions = new Map(REGIONS.map((r) => [r.id, r]));
    for (const id of [...DROPPED, ...DROPPED_2026_12_24, ...DROPPED_2026_12_25]) {
      expect(STATIC_REGIONS[id], `${id} still has a statics anchor`).toBeUndefined();
      if (NOW_GENERATION_LOADERS.has(id)) {
        expect(markers.has(id), `${id} is both a marker and a loader`).toBe(false);
        expect(regions.get(id)?.source ?? "", `${id} label`).toMatch(/unpublished/i);
        continue;
      }
      const marker = markers.get(id);
      expect(marker, `${id} has no marker`).toBeDefined();
      expect(marker?.note ?? regions.get(id)?.source, `${id} marker note`).toBe(regions.get(id)?.source);
    }
  });

  it("every grid marker's label says its waste is unpublished", () => {
    const regions = new Map(REGIONS.map((r) => [r.id, r]));
    const unlabelled = TSO_GRID_MARKERS.filter((m) => !/unpublished/i.test(regions.get(m.id)?.source ?? ""));
    expect(unlabelled.map((m) => m.id)).toEqual([]);
  });
});

describe("the rules behind the check", () => {
  const group = (anchorTWh: number, generationTWh: number | null): AnchorGroup => ({
    country: "XXX",
    fuels: ["solar"],
    regionIds: ["x"],
    anchorTWh,
    generationTWh,
    years: [2024],
  });

  it("allows for the reference's 0.01 TWh rounding, and cannot test a zero or a gap", () => {
    expect(verdict(group(0.2, 0.17))).toBe("contradicted");
    expect(verdict(group(0.01, 0.01))).toBe("passes");
    expect(verdict(group(0.1, 0.1))).toBe("passes");
    expect(verdict(group(0.05, 0))).toBe("untestable");
    expect(verdict(group(0.05, null))).toBe("untestable");
  });

  it("asks for a published figure from a quarter of generation up", () => {
    expect(needsAFigure(group(0.05, 0.2))).toBe(true);
    expect(needsAFigure(group(0.04, 0.2))).toBe(false);
    expect(needsAFigure(group(0.05, 0))).toBe(false);
    expect(needsAFigure(group(0.05, null))).toBe(false);
  });

  it("treats a zero after non-zero years as a gap, and keeps a zero that has always been zero", () => {
    const lesotho = new Map<number, number | null>([[2021, 0.53], [2022, 0.48], [2023, 0], [2024, 0]]);
    expect(pickValue(lesotho)).toEqual({ twh: 0.48, year: 2022 });
    const alwaysZero = new Map<number, number | null>([[2016, 0], [2024, 0]]);
    expect(pickValue(alwaysZero)).toEqual({ twh: 0, year: 2024 });
    const lateGap = new Map<number, number | null>([[2022, 0.3], [2023, 0.4], [2024, null], [2026, 0.9]]);
    expect(pickValue(lateGap)).toEqual({ twh: 0.4, year: 2023 });
  });
});
