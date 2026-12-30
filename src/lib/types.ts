/**
 * Canonical region tier — purely a data-quality / accessibility measure.
 *
 * The three live sub-tiers reflect rate-derivation provenance (B4 Option B,
 * locked 2026-04-25 in `docs/proposals/b4-option-b-decision.md`):
 *
 *   "live"                       — the grid operator's own figures show the
 *                                  loss, by the hour or the day (T1a, ±15%)
 *   "live-domestic-anchored"     — live output or prices + a published domestic
 *                                  volume or rate, or an operator's count that
 *                                  is split by an estimate or covers more than
 *                                  the loss (T1b, ±50% empirical post-B1 rerun)
 *   "live-neighbour-anchored"    — live output + a rate extrapolated from a
 *                                  neighbouring zone (T1c, ±35.5% empirical)
 *   "anchored"                   — published annual/monthly total from a
 *                                  TSO, regulator, or satellite programme
 *                                  (GGFR); no live feed (T2, ±20%)
 *   "estimated"                  — modelled profile scaled to a capacity-
 *                                  based or literature anchor, or live output
 *                                  × an assumed rate (T3, ±40%)
 *
 * Content type (wind, solar, hydro, etc.) is orthogonal — use `RegionKind`.
 */
export type RegionTier =
  | "live"
  | "live-domestic-anchored"
  | "live-neighbour-anchored"
  | "anchored"
  | "estimated";

/** The waste modality drives per-fuel colouring and narrative. */
export type RegionKind = "solar" | "wind" | "hydro" | "geo" | "mixed";

/** Freshness state of an upstream source or fallback snapshot. */
export type SourceStatus = "live" | "cached" | "degraded";

/**
 * Source provenance — orthogonal to RegionTier. Records what kind of upstream
 * link the region has, distinct from per-fetch freshness (`SourceStatus`) and
 * from confidence tier (`Region.tier` / `RegionData.confidenceTier`).
 *
 *   "verified"          snapshot value comes from a verified upstream feed
 *                       or anchor.
 *   "official-lead"     authoritative source exists and loader is wired or
 *                       scaffolded, but the live path is not producing usable
 *                       data (geoblocked, auth-gated, parser pending). The
 *                       emitted snapshot falls back to modelled or last-good.
 *   "modelled-fallback" no verified upstream link. Snapshot is a typical-shape
 *                       profile scaled to an anchor, or otherwise estimated.
 *
 * The "exclude" state from the methodology doc is intentionally NOT here: it
 * means the region is not in the canonical REGIONS list at all and therefore
 * never appears in `RegionData`. See
 * `docs/methodology/tier-classification-guide.md#source-provenance-orthogonal-to-tier`.
 */
export type SourceProvenance = "verified" | "official-lead" | "modelled-fallback";

/**
 * Whether this snapshot's waste (`profile` / `totalTWh`) is a TSO-published
 * series. Orthogonal to `Region.tier` (waste-confidence) and to generation.
 *
 *   "measured"        operator publishes a curtailment/spill/constraint series
 *   "measured-zero"   operator publishes that series and it is zero in-window
 *   "unpublished"     TSO generation (or grid presence) is collected; the
 *                     operator does not publish waste. `profile` is zeros.
 *                     Missing ≠ zero — do not treat unpublished as a finding.
 *
 * Absent on legacy snapshots: display waste pillars from `profile` as today.
 */
export type WasteStatus = "measured" | "measured-zero" | "unpublished";

/** Canonical region definition. Immutable; does not change per build. */
export interface Region {
  id: string;              // kebab-case stable id
  name: string;            // display name
  country: string;         // ISO-3 or display country
  lat: number;             // WGS84 latitude
  lon: number;             // WGS84 longitude
  tier: RegionTier;
  kind: RegionKind;
  source: string;          // primary data source label
  sourceUrl: string;       // canonical source URL
  /**
   * Per-region declaration of upstream-link kind. The CI gate at
   * `scripts/ci/check-source-provenance-coherence.ts` validates the
   * `(confidenceTier, sourceProvenance)` pair against the legal matrix at
   * build time. As of the 2026-05-08 sweep, every region in `regions.ts`
   * declares this field explicitly and the gate fails the build if any new
   * region addition omits it. The TypeScript type is still optional (`?`) to
   * keep hand-edits compact; the CI gate and snapshot validator are the
   * enforcement layers.
   */
  sourceProvenance?: SourceProvenance;
}

/** A single instantaneous observation from a grid API. */
export interface CurtailmentPoint {
  utcTimestamp: string;    // ISO 8601 UTC
  mw: number;              // non-negative megawatts curtailed
  intervalHours?: number;  // duration represented by this observation; defaults to 1h
}

/** Data produced by a loader for one region. */
export interface RegionData {
  regionId: string;
  profile: number[];       // 24 GW values, index = UTC hour 0..23
  latestProfile: number[] | null; // latest complete UTC day, raw hourly GW; null when unavailable
  totalTWh: number;        // trailing-30-day total (scaled to annual)
  peakGW: number;          // max of profile
  lastUpdated: string;     // ISO 8601 UTC of most recent source data
  lastSuccessAt: string;   // ISO 8601 UTC when this snapshot was last refreshed successfully
  sourceNote?: string;     // optional provenance addendum
  /**
   * Indicates whether the current payload came from a live fetch,
   * a recent fallback snapshot, or a stale fallback snapshot.
   * Surfaced in the methodology page so readers can see freshness.
   * Distinct from `sourceProvenance`, which records the kind of
   * upstream link the region has (provenance, not freshness).
   */
  sourceStatus?: SourceStatus;
  /**
   * Per-region declaration of upstream-link kind, stamped from the canonical
   * Region declaration at loader emission boundaries unless a loader sets an
   * explicit value. Orthogonal to `confidenceTier`. Required in committed
   * snapshot records by `dataset/schema/region-snapshot.schema.json` and
   * `scripts/validate-snapshots.ts`.
   * See `docs/methodology/tier-classification-guide.md#source-provenance-orthogonal-to-tier`.
   */
  sourceProvenance?: SourceProvenance;
  /**
   * Data-driven fuel-mix override. If present, this takes precedence over the
   * region's canonical `kind` for bucketing in hotspot columns and timeline
   * stacking. Values are fractions in 0..1 and should sum to ≤ 1.
   *
   * Loaders that pull technology-separated curtailment feeds (e.g. ONS Brazil
   * which publishes wind and solar constrained-off in parallel) compute this
   * ratio from observed volumes so Bahia or Piauí can appear correctly in
   * BOTH the wind and solar hotspot columns proportional to real curtailment.
   *
   * On a region with `wasteStatus: "unpublished"` (zero waste) it is the split
   * of observed renewable GENERATION, used only to colour and bucket the
   * region; it implies no curtailment mix. `src/data/edf-sei.json.ts` emits it
   * this way for the five EDF SEI islands.
   */
  fuelShare?: Partial<Record<"solar" | "wind" | "hydro", number>>;
  /**
   * Optional per-fuel 24-hour profiles (GW, UTC hours) that sum to `profile`.
   * Emitted by the mixed-region builders that construct the region from
   * separate fuel profiles (`buildTypicalMixedRegion`,
   * `buildChinaMixedRegionFromAnchors`). When present, `fuelShareAtHour` splits
   * each hour by these profiles (wind and hydro totals match exactly; solar in
   * local darkness is dropped); otherwise it uses the flat annual `fuelShare`.
   */
  fuelProfiles?: Partial<Record<"solar" | "wind" | "hydro", number[]>>;
  /**
   * Confidence tier for the emitted peakGW value. Derived deterministically
   * from the loader's Region.tier and (for statics) the profile kind.
   * See `src/lib/uncertainty.ts` for derivation and
   * `docs/methodology/uncertainty.md` for the methodology writeup.
   *
   *   T1a-live-tso                     the operator's own figures show the
   *                                    loss, ±2σ from 5yr backfill
   *                                    (fallback ±15%)
   *   T1b-live-domestic-anchored       live feed + published domestic
   *                                    volume or rate, or a count that is
   *                                    split or wider than the loss
   *                                    (empirical ±50% post-B1 rerun)
   *   T1c-live-neighbour-anchored      live feed + neighbour-extrapolated
   *                                    rate (empirical ±35.5%)
   *   T2-annual-calibrated             static anchored to published annual
   *                                    (±20%)
   *   T3-modelled                      typical-shape profile, or live
   *                                    output × an assumed rate (±40%)
   *   T4-structural-gap                reserved; not emitted in RegionData
   *
   * The pre-2026-04-25 single label "T1-live-TSO" is retained as an alias
   * mapped from `regionTier === "live"` for backward compatibility with
   * older snapshots; new emissions use the T1a/T1b/T1c labels.
   */
  confidenceTier?:
    | "T1-live-TSO"
    | "T1a-live-tso"
    | "T1b-live-domestic-anchored"
    | "T1c-live-neighbour-anchored"
    | "T2-annual-calibrated"
    | "T3-modelled"
    | "T4-structural-gap";
  /** Lower bound on peakGW (GW). peakGW - uncertaintyLowGW is the half-width when symmetric. */
  uncertaintyLowGW?: number;
  /** Upper bound on peakGW (GW). peakGW + uncertaintyHighGW is the upper half-width when symmetric. */
  uncertaintyHighGW?: number;
  /** Empirical standard deviation of historical annual peakGW, used for T1 2σ bounds. */
  observedStdGW?: number;
  /**
   * Optional hourly renewable generation profile (24 GW values, index = UTC hour).
   * Reserved in v1.0.0 for the two-output positioning: this dataset documents
   * BOTH gross renewable generation AND the curtailment fraction derived from it.
   * When present, exposes the gross renewable generation that the curtailment
   * estimate was computed against. Loaders populate this progressively across
   * v1.x; absence means the loader has not yet exposed generation as a
   * first-class field.
   */
  generationProfile?: number[];
  /** Trailing-30-day total renewable generation (TWh), companion to generationProfile. */
  generationTotalTWh?: number;
  /**
   * How this record's generation figures relate to its curtailment figures.
   * Required reading before dividing one by the other.
   *
   *   "measured-independent"     the upstream source publishes curtailment as
   *                              its OWN quantity, measured separately from
   *                              generation, and publishes generation for the
   *                              same window. The share lost, `totalTWh /
   *                              (totalTWh + generationTotalTWh)`, is an
   *                              OBSERVATION.
   *   "derived-from-generation"  curtailment was computed AS
   *                              `generation x rate`. `totalTWh /
   *                              generationTotalTWh` returns `rate` — the
   *                              input, not a finding. Never publish it as a
   *                              share. Also for spill that is counted up to
   *                              capacity less generation (New Zealand).
   *   "split-by-output"          the source counts the loss of wind and solar
   *                              together, and the loader divides it between
   *                              them by their output. The volume is measured
   *                              and a fuel's part of it is an estimate, so
   *                              neither has a share.
   *   "anchor-implied"           generation is measured but the curtailment
   *                              magnitude is a published annual anchor spread
   *                              across the window, not a measurement of it.
   *                              The ratio is an implied rate, not an observed
   *                              share.
   *
   * Absent means the loader emits no generation at all. Only
   * "measured-independent" may be surfaced as a share; see
   * `src/lib/generation-share.ts`, which is the single gate for that decision.
   */
  generationBasis?: GenerationBasis;
  /**
   * A year's output to go by where there is no series of it: on a grid whose
   * output is not collected, or beside a loss that is published without the
   * output. It is the country's output of the region's fuel, unless
   * `partOfCountry` is set. The loss can be of fewer plants. A grid whose output
   * is not collected has zeros in `generationProfile`, and those are not a
   * finding.
   */
  annualGeneration?: AnnualGeneration;
  /**
   * The year's waste in TWh, on an estimate whose waste changes with the time of
   * year: spill in a wet season, cuts at low prices, or a volume that is
   * published by month or quarter. `totalTWh` is only what fell in the 30 days,
   * so do not multiply it up to a year: see `scripts/lib/yearly-twh.ts`. When
   * the published months are not among the 30 days, `wasteStatus` is `unpublished`.
   */
  annualWasteTWh?: number;
  /**
   * Whether `profile` is TSO-published waste. See `WasteStatus`.
   * TSO-collected grids with unpublished waste keep `profile` as zeros and
   * must emit `generationProfile` — never copy generation into `profile`.
   * The one exception is a record standing in for a fetch that failed with no
   * usable earlier copy: `sourceStatus: "degraded"`, no series (see
   * `src/data/eia-vre-bas.json.ts`).
   */
  wasteStatus?: WasteStatus;
}

/** See `RegionData.annualGeneration`. */
export interface AnnualGeneration {
  twh: number;
  /** The calendar year that the figure covers, or the one in which its twelve months begin (April to March). */
  year: number;
  /** Set on the own figure of a state, an island or another part of a country. Without it the figure is the country's. */
  partOfCountry?: true;
  /** The fuels that it adds up. Without them it is of the region's own `kind`. */
  fuels?: readonly RegionKind[];
}

/** See `RegionData.generationBasis`. */
export type GenerationBasis =
  | "measured-independent"
  | "derived-from-generation"
  | "split-by-output"
  | "anchor-implied";


/** Network consumption and hashrate reference from Cambridge CBECI. */
export interface CBECIData {
  hashrateEHps: number;           // current network hashrate
  annualisedConsumptionTWh: number; // current network consumption
  btcSpotUSD: number;              // current BTC/USD spot price
  blockReward: number;             // current block subsidy (BTC)
  lastUpdated: string;             // ISO 8601
  lastSuccessAt?: string;           // ISO 8601 UTC when this snapshot was last refreshed successfully
  sourceStatus?: SourceStatus;
}

/** Global anchor figure from Ember / IEA. */
export interface GlobalAnchor {
  sourceName: string;
  globalCurtailmentTWh: number;
  sourceReportDate: string;
  sourceUrl: string;
}

/** Combined per-hour aggregate. */
export interface AggregateResult {
  utcHour: number;               // 0..23
  totalGW: number;
  hashrateEHps: number;          // at 16 J/TH
  pctOfNetwork: number;          // 0..100+
  perRegionGW: Record<string, number>;
}

/** The object index.md consumes. */
export interface DashboardData {
  regions: Region[];
  regionData: Record<string, RegionData>;
  cbeci: CBECIData;
  anchor: GlobalAnchor;
  generatedAt: string;           // build timestamp
}
