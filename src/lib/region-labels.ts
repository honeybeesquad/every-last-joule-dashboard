/**
 * Reader-facing glosses for the fields that decide how much a region's number
 * can be trusted.
 *
 * Every string here already exists somewhere in the repo — in the doc comments
 * of `types.ts`, in `TIER_LABEL`, in `docs/methodology/` — but nowhere a reader
 * of the website can see it. The `/region/<id>` pages and the `/regions`
 * directory are the first surface that shows them, so this module is the one
 * place they are written down for rendering.
 *
 * Build-time only: the page loaders bake these strings into static HTML, so
 * nothing here ships to the browser. The one value import below carries an
 * explicit `.ts` extension because the page loaders run under plain `node`
 * (Framework's `.js` interpreter), and Node's type stripping resolves module
 * specifiers literally — it does not rewrite `.js` to `.ts` the way `tsx` and
 * Framework's client bundler do.
 */

import type { Region, RegionTier, RegionKind, SourceProvenance } from "./types.js";
import { qualityBucket, type PageQuality } from "./region-quality.ts";
import { deriveTier, envelopeFraction } from "./uncertainty.ts";
import { UNPUBLISHED_WASTE_IDS } from "./unpublished-waste.ts";

export function pageQuality(region: Region): PageQuality {
  return UNPUBLISHED_WASTE_IDS.has(region.id) ? "none" : qualityBucket(region);
}

export const QUALITY_LABEL: Record<PageQuality, string> = {
  measured: "Measured",
  anchored: "Anchored",
  estimated: "Estimated",
  none: "No waste figure",
};

/** One-line definition of each, for the directory legend. */
export const QUALITY_GLOSS: Record<PageQuality, string> = {
  measured: "The grid operator's own figures show the lost energy, by the hour or by the day.",
  anchored: "A published total, count or rate sets the level. The hours, the fuel or the share of a region are worked out from it.",
  estimated: "Modelled from a published or an assumed volume or rate, with a wider margin of error.",
  none: "The grid is known, and how much it wastes is not published or not collected.",
};

/** Plain-English gloss of each canonical `Region.tier`, from types.ts. */
export const TIER_GLOSS: Record<RegionTier, string> = {
  live:
    "The grid operator's own figures show how much energy was lost, by the hour or by the day, and this site reads them live.",
  "live-domestic-anchored":
    "The output or the prices are read live. How much is lost comes from a volume or a rate published for a longer period or a larger area, or the operator's count is split by an estimate or covers more than the loss.",
  "live-neighbour-anchored":
    "The operator publishes an hourly series, but no domestic rate is published, so the rate is extrapolated from a neighbouring zone.",
  anchored:
    "The waste has no live feed. A published total or rate from an operator, regulator, study or satellite programme sets the level.",
  estimated:
    "The waste has no live feed, so the figure is an estimate: a published or an assumed volume or rate, spread over the hours by a typical shape or by the grid's own output. The source below says which.",
};

/** Plain-English gloss of each `sourceProvenance`, from types.ts. */
export const PROVENANCE_LABEL: Record<SourceProvenance, string> = {
  verified: "Verified upstream link",
  "official-lead": "Official source identified, live path not producing",
  "modelled-fallback": "No verified upstream link",
};

/** Longer gloss of each `sourceProvenance`. */
export const PROVENANCE_GLOSS: Record<SourceProvenance, string> = {
  verified: "The snapshot value comes from a verified upstream feed or anchor.",
  "official-lead":
    "An authoritative source exists, but no live data from it reaches this site: it has no feed, it is geoblocked or auth-gated, or its parser is pending. The emitted snapshot falls back to modelled or last-good values.",
  "modelled-fallback":
    "There is no verified upstream link. The snapshot is a typical-shape profile scaled to an anchor, or otherwise estimated.",
};

/**
 * Regions in src/lib/unpublished-waste.ts carry no waste figure, so the tier's
 * usual gloss ("a typical-shape profile is scaled to … an anchor"), its ±
 * envelope and the provenance gloss would describe a figure that does not
 * exist. The region page shows these instead.
 */
export const UNPUBLISHED_TIER_GLOSS =
  "No waste figure: no curtailment series is collected for this grid and none is modelled, so the globe shows it as a grid marker without a waste pillar. The T3 label only records that no waste is measured here.";
export const UNPUBLISHED_UNCERTAINTY_GLOSS = "No waste figure, so there is no envelope to publish.";
export const UNPUBLISHED_PROVENANCE_GLOSS =
  "No waste figure is served for this grid. The label only says what is known about its source.";

/** Display label for the waste modality. */
export const KIND_LABEL: Record<RegionKind, string> = {
  solar: "Solar",
  wind: "Wind",
  hydro: "Hydro",
  geo: "Geothermal",
  mixed: "Mixed",
};

/**
 * Published ± envelope on peak GW for a region, as a percentage string.
 *
 * This is `envelopeFraction` rendered for humans. It is the single most
 * under-surfaced number in the dataset: every `RegionData` record carries the
 * absolute bounds and no dashboard surface shows them.
 */
export function uncertaintyBandPercent(tier: RegionTier, regionId?: string): string {
  const percent = envelopeFraction(deriveTier({ regionTier: tier }), regionId) * 100;
  return `${Number.isInteger(percent) ? percent : Number(percent.toFixed(1))}%`;
}

/**
 * The caveat that belongs next to `uncertaintyBandPercent`, or null when the
 * band is used as written. Live own-jurisdiction regions replace the default
 * fraction with ±2σ of observed variance once a backfill archive exists, and a
 * few rows have a band of their own.
 */
export function uncertaintyBandCaveat(tier: RegionTier, regionId?: string): string | null {
  const tierBand = uncertaintyBandPercent(tier);
  if (uncertaintyBandPercent(tier, regionId) !== tierBand) {
    return `Not the ±${tierBand} of its tier: a year's volume is published, but how it falls on the months is an estimate.`;
  }
  return tier === "live"
    ? "Regions with a five-year backfill archive use ±2σ of observed annual variance instead of this default fraction."
    : null;
}
