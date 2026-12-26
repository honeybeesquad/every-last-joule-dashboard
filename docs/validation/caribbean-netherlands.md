# Validation — Caribbean Netherlands (`caribbean-netherlands`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `caribbean-netherlands`
- **Country:** BES
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Statistics Netherlands (CBS): wind and solar output on Bonaire, Sint Eustatius and Saba in 2024. Waste unpublished.
- **Source URL:** [https://longreads.cbs.nl/the-caribbean-netherlands-in-numbers-2025/how-has-the-production-of-renewable-electricity-changed/](https://longreads.cbs.nl/the-caribbean-netherlands-in-numbers-2025/how-has-the-production-of-renewable-electricity-changed/)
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

New on 2026-12-26. Statistics Netherlands counts 25.9 GWh of wind power in 2024, all of it on Bonaire, and 22.9 GWh of solar power: 14.6 on Bonaire, 5.3 on Sint Eustatius and 3.0 on Saba.

## Known limitations

- No figure for curtailed wind or solar is collected, so the waste is marked unpublished, not zero.
- One row covers the three islands, which have a country code in common. Its marker stands on Bonaire.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_caribbean-netherlands_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
