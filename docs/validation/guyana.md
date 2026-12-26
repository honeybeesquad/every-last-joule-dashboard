# Validation — Guyana (`guyana`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `guyana`
- **Country:** GUY
- **Tier:** estimated
- **Kind:** solar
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

New on 2026-12-26. The country made 53 GWh of solar power in 2024 ([table](../../data/national-generation.json), from Ember) and had no row until then.

Until June 2026 the same id stood for a gas flare offshore, in versions 1.2.0 to 1.3.2 of the dataset. No old figure is left in the site's history.

## Known limitations

- No figure for curtailed solar is collected, so the waste is marked unpublished, not zero.
- The marker stands at Georgetown.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_guyana_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
