# Validation — Kenya Wind (`kenya-wind`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `kenya-wind`
- **Country:** KEN
- **Tier:** estimated
- **Kind:** wind
- **Source:** EPRA, Energy and Petroleum Statistics Report 2026: wind output curtailed, 11.6 GWh in the year to June 2026
- **Source URL:** [https://www.epra.go.ke/sites/default/files/2026-09/Energy%20&%20Petroleum%20Statistics%20Report%202026.pdf](https://www.epra.go.ke/sites/default/files/2026-09/Energy%20&%20Petroleum%20Statistics%20Report%202026.pdf)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 11.58 GWh in the year to June 2026. The energy regulator (EPRA) says that wind farms are cut back when they reach the yearly energy in their contracts.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Kenya"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** EPRA, July 2025 to June 2026: 0.012 TWh of wind output not used
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-25. The report for the year to June 2025 had no wind curtailment.

## Known limitations

- The report gives no months or hours for wind, so the volume is spread evenly over the year.
- The row covers all of Kenya. Its marker stands at the Lake Turkana wind farm, the largest in the country.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_kenya-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
