import type { GenerationBasis, Region, RegionData } from "./types.js";

/**
 * Curtailment as a share of what the plants could have generated — and, more
 * importantly, the gate that decides when that number is allowed to exist.
 *
 * The share is `loss / (loss + output)`, as grid operators and regulators give
 * it. Loss over output would pass 100% where plants lose more than they deliver,
 * and reads as if that much of the power were gone: South Australia's solar
 * farms lost 68 GWh and delivered 72 in the 30 days to 25 December 2026. That is
 * 94% of the output, and 48% of what they could have made.
 *
 * WHY THIS FILE IS A GATE AND NOT A DIVISION
 * ------------------------------------------
 * Most loaders in this repo compute curtailment as `generation x rate`, where
 * `rate` is a calibration constant (see the rate tables in `src/data/*.json.ts`
 * and `src/lib/eia-iso.ts` / `src/lib/entsoe.ts`). For those regions
 *
 *     totalTWh / generationTotalTWh  ===  rate
 *
 * identically, by construction, and any share made of the two follows from
 * `rate` alone. Publishing that as an observed share would
 * present an input as a finding — the exact failure mode CLAUDE.md rule 3
 * exists to prevent. Several of those loaders DO emit `generationProfile` /
 * `generationTotalTWh` (they have been since v1.0.0), so "both fields are
 * present" is NOT sufficient grounds to divide. The `generationBasis` field is.
 *
 * A share is therefore computed only when the loader has explicitly declared
 * `generationBasis: "measured-independent"`, meaning the upstream source
 * publishes curtailment as its own measured quantity AND publishes generation
 * for the same window. As of this module's introduction that is:
 *
 *   - the 10 Japanese OCCTO area CSVs (12 region ids) — the same 30-minute row
 *     carries measured curtailment (太陽光/風力出力制御量) and measured
 *     generation (太陽光/風力発電実績);
 *   - the 10 AEMO per-plant DUIDs and the rows of the five states — NEMWEB
 *     dispatch publishes UIGF (available) and TOTALCLEARED (dispatched) per unit;
 *     curtailment is the shortfall on SEMIDISPATCHCAP intervals, generation is
 *     TOTALCLEARED across all of them;
 *   - wind in a German control area whose operator cut nearly only wind — the
 *     operator counts its cuts of renewable output, and the regulator the output.
 *     Elsewhere the split between wind and solar follows from the output;
 *   - the Brazil hydro basins and the two halves of Itaipu — the same hourly ONS
 *     row carries usable spill (val_energiavertidaturbinavel) and generation
 *     (val_geracao) for each plant;
 *   - Brazil's wind and solar by state — the same half-hourly ONS row carries what
 *     each plant could not generate under its limit and what it did generate;
 *   - Poland's wind and solar — PSE reports the cuts it orders (poze-redoze) and
 *     the output it counts (his-wlk-cal) for the same quarter hours;
 *   - California and the two balancing authorities of the Southwest Power Pool —
 *     the operator counts the cuts, and the EIA the hourly output of the same
 *     balancing authority;
 *   - mainland Spain's wind and solar — REE's daily files hold the cuts it orders
 *     and the final programme after them. The programme stands in for output: it
 *     runs about 5% above the metered figure, so the share reads slightly low.
 *
 * Every other region returns `null` and a reason. A region with no share is NOT
 * a region with zero curtailment, and callers must render the two differently.
 */

/** Why a region cannot show a share. Ordered most- to least-specific. */
export type ShareUnavailableCode =
  | "circular"
  | "split-by-output"
  | "anchor-implied"
  | "modelled"
  | "no-generation";

export interface ShareUnavailable {
  code: ShareUnavailableCode;
  /** Short label for a list cell. */
  label: string;
  /** One sentence a reader can act on. */
  reason: string;
}

const UNAVAILABLE: Record<ShareUnavailableCode, Omit<ShareUnavailable, "code">> = {
  circular: {
    label: "n/a — derived",
    reason:
      "This loader computes curtailment from generation, by a calibrated rate or as the capacity " +
      "left idle, so a share would return that assumption rather than an observation.",
  },
  "split-by-output": {
    label: "n/a — split estimated",
    reason:
      "The grid operator counts its cuts of wind and solar together. They are divided between the two by " +
      "their output, so a share would mostly return that division rather than an observation.",
  },
  "anchor-implied": {
    label: "n/a — anchored",
    reason:
      "Generation is measured, but the curtailment magnitude is a published annual anchor " +
      "spread across the window, so the ratio is an implied rate rather than an observed share.",
  },
  modelled: {
    label: "n/a — modelled",
    reason:
      "Both the shape and the magnitude are modelled from an annual anchor; there is no " +
      "measured generation for this window to divide by.",
  },
  "no-generation": {
    label: "n/a — no generation feed",
    // Not "curtailment is measured": rows with an assumed rate get this text too,
    // when their loader does not say what the output was.
    reason: "This row has no generation series for the same window, so there is no honest denominator.",
  },
};

function describe(code: ShareUnavailableCode): ShareUnavailable {
  return { code, ...UNAVAILABLE[code] };
}

/**
 * True when this record's generation may be used as the denominator of a
 * published share. The ONLY basis that qualifies.
 */
export function hasIndependentGeneration(data?: RegionData | null): boolean {
  return data?.generationBasis === "measured-independent";
}

/**
 * The part that was lost of what the plants could have generated over the
 * trailing 30 days, from 0 to 1, or `null` when the region has no honest share.
 *
 * Returns null (never 0, never NaN) for a missing record, a basis other than
 * "measured-independent", and a missing, zero or negative output.
 */
export function curtailmentShare(data?: RegionData | null): number | null {
  if (!hasIndependentGeneration(data)) return null;
  const gen = data?.generationTotalTWh;
  const curt = data?.totalTWh;
  if (typeof gen !== "number" || !Number.isFinite(gen) || gen <= 0) return null;
  if (typeof curt !== "number" || !Number.isFinite(curt) || curt < 0) return null;
  return curt / (curt + gen);
}

/**
 * Why this region has no share. Call only when `curtailmentShare` returned
 * null; the reason is derived from the record's own declared fields plus the
 * canonical region tier, never guessed.
 */
export function shareUnavailable(region: Region, data?: RegionData | null): ShareUnavailable {
  const basis: GenerationBasis | undefined = data?.generationBasis;
  if (basis === "derived-from-generation") return describe("circular");
  if (basis === "split-by-output") return describe("split-by-output");
  if (basis === "anchor-implied") return describe("anchor-implied");
  // "measured-independent" that still failed the arithmetic above (zero or
  // missing denominator, e.g. a last-good snapshot predating the generation
  // columns) reads as a missing feed, which is what it is.
  // `annualWasteTWh` marks an estimate that is spread over the window, in any tier.
  if (region.tier === "estimated" || data?.annualWasteTWh !== undefined) return describe("modelled");
  return describe("no-generation");
}

/**
 * Every region that has an honest share, largest first. The share covers the
 * whole 30 days, so no hour decides who is on the list. Built from the regions
 * curtailing at one hour, its top five was wrong for 12 hours of the day, and
 * for two of them it was empty (production's feeds, 23 December 2026).
 */
export function rankByShare(
  regions: Region[],
  regionData: Record<string, RegionData | undefined>,
): Array<{ region: Region; share: number }> {
  return regions
    .flatMap((region) => {
      const share = curtailmentShare(regionData[region.id]);
      return share === null ? [] : [{ region, share }];
    })
    .sort((a, b) => b.share - a.share);
}

/** Format a 0..1 fraction as a percentage string. Two significant places below 1%. */
export function formatShare(fraction: number): string {
  const pct = fraction * 100;
  if (pct >= 10) return `${pct.toFixed(0)}%`;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  return `${pct.toFixed(2)}%`;
}
