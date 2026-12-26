# Validation — Ethiopia Wind (`ethiopia-wind`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ethiopia-wind`
- **Country:** ETH
- **Tier:** estimated
- **Kind:** wind
- **Source:** Ember, yearly electricity data: the country's yearly output. Waste unpublished.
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

New on 2026-12-26. The fleet made 1.10 TWh in 2025 ([table](../../data/national-generation.json), from Ember) and had no row until then. It passed 1 TWh, the size at which every national fleet gets a row.

## Known limitations

- No figure for curtailed wind is collected, so the waste is marked unpublished, not zero.
- The marker is for the whole country. Its place on the globe: the wind farms at Adama.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_ethiopia-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
