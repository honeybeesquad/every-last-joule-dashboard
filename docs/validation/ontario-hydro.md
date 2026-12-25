# Validation — Ontario Hydro (`ontario-hydro`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ontario-hydro`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Ontario Power Generation, rate case EB-2025-0297: water spilled because of surplus baseload generation, 751 GWh in 2025
- **Source URL:** [https://www.rds.oeb.ca/CMWebDrawer/Record/945862/File/document](https://www.rds.oeb.ca/CMWebDrawer/Record/945862/File/document)
- **Loader:** [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** the company books the water that it spills because Ontario has more baseload supply than demand. January to September 2025 come by the month, 731 GWh, from the [rate case](https://www.rds.oeb.ca/CMWebDrawer/Record/945862/File/document) (Ex. E1-2-1, p. 8). The last quarter of 2025 is what a [yearly total of 751 GWh](https://www.rds.oeb.ca/CMWebDrawer/Record/939521/File/document) leaves, 20 GWh. The [first quarter of 2026](https://oeb.ca/sites/default/files/2026-Q1-OPG-PR-MDA-FS-FINAL.pdf) had none.
- **Last 30 days:** each day has an even share of the latest volume for its month or quarter, so this December reads as last December did until its own volume is out.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Ontario's hydro"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Ontario Power Generation: 0.75 TWh in 2025 and 0.35 TWh in 2024
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-25. The volume changes a lot from year to year: 4.27 TWh in 2016, 5.23 in 2017, 3.22, 3.30, 4.32 in 2020, 1.88, 1.59, 0.98, 0.35 in 2024 and 0.75 in 2025. The company expected 1.10 TWh for 2026.

## Known limitations

- Only the stations whose prices the regulator sets are in it. R.H. Saunders is not in the account, and the company's other stations and other owners' are not either.
- May had 398 of the 751 GWh of 2025, so the row is small in winter (6.5 GWh per 30 days in December) and large in spring.
- The chart in the rate case labels the months MWh. The months of 2021 add up to the 1,882 GWh in the text, so the figures are GWh.
- Water spilled for other reasons, such as repairs or high rivers, is not counted.

## Links

- Loader source: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_ontario-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
