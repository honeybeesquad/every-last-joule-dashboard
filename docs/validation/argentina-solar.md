# Validation — Argentina Solar (`argentina-solar`)

Last updated: 2026-12-26 · Sprint: Output without a region · Paper section: Technical Validation §4.2

## Source

- **Region id:** `argentina-solar`
- **Country:** ARG
- **Tier:** estimated
- **Kind:** solar
- **Source:** Ember, yearly electricity data: the country's yearly output. The solar output that is lost is counted in argentina. Waste unpublished for solar alone.
- **Source URL:** [https://ember-energy.org/data/yearly-electricity-data/](https://ember-energy.org/data/yearly-electricity-data/)
- **Loader:** _(unpublished grid marker — see `src/lib/tso-grid-markers.ts`)_
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — nothing is estimated
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-25. The fleet made 5.53 TWh in 2025 ([table](../../data/national-generation.json), from Ember) and had no row until then.

## Known limitations

- No figure for curtailed solar is collected, so the waste is marked unpublished, not zero.
- The marker is for the whole country. Its place on the globe: Cauchari in Jujuy.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_argentina-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
