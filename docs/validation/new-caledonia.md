# Validation — New Caledonia (`new-caledonia`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `new-caledonia`
- **Country:** NCL
- **Tier:** estimated
- **Kind:** solar
- **Source:** Enercal, report 2024-2025: 16 GWh of solar output not used in the year to June 2025
- **Source URL:** [https://www.enercal.nc/wp-content/uploads/2026/01/Enercal-Rapport-dactivite-2024-2025.pdf](https://www.enercal.nc/wp-content/uploads/2026/01/Enercal-Rapport-dactivite-2024-2025.pdf)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 16 GWh of solar output "produit non consommé" (made and not used) in the year to June 2025, by Enercal, the grid operator (report 2024-2025, p. 7).
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Small grids and missing territories"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Enercal, July 2024 to June 2025: 0.016 TWh of solar output not used
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The row was a grid marker without a figure until 2026-12-26.

The volume is 5% of the 304 GWh of solar power on record for 2024 ([table](../../data/national-generation.json), from Ember).

The report also has 53.5 GWh sold to the nickel smelter in the south. That power was used, so it is not in the row.

## Known limitations

- The report gives no months or hours. The volume is spread evenly over the days of the year, and over the day like a typical solar output.
- The row covers the public grid. The nickel plants run grids of their own.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_new-caledonia_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
