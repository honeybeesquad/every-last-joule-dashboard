# Validation — Hawaii (Big Island) (`hawaii-island`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `hawaii-island`
- **Country:** USA
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Hawaiian Electric historical curtailment XLSX 2026-05-09: Hawaii Island 2024 = 1.9 GWh curtailed from curtailable renewables. Annual file only — no daily/monthly programmatic feed. T1 not achievable.
- **Source URL:** [https://www.hawaiianelectric.com/documents/about_us/key_performance_metrics/historical/historical_03_curtailment.xlsx](https://www.hawaiianelectric.com/documents/about_us/key_performance_metrics/historical/historical_03_curtailment.xlsx)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** Hawaiian Electric's workbook has 1.9 GWh of renewable output not used on Hawaii Island in 2024 (read on 2026-05-09). The company estimates it as what the plants could have produced less what the grid took.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Hawaii"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Hawaiian Electric: 1.9 GWh in 2024
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Until 2026-12-25 the row served 0.05 TWh a year, a guess from before the workbook was read. The page already cited the workbook's figure.

## Known limitations

- The figure is for 2024. The company [updates the workbook every quarter](https://www.hawaiianelectric.com/about-us/performance-scorecards-and-metrics/renewable-energy), and the newer figures have not been read yet.
- The volume covers every plant that can be curtailed, wind farms included, and has no split. 70% of it count as wind, by the output of 2024: 151 GWh of wind and 65 of large solar plants ([Hawaiian Electric](https://www.hawaiianelectric.com/documents/clean_energy_hawaii/rps_report_2024.pdf)).
- No hours are given. The wind's part is spread evenly over the day, and the solar part follows a typical solar day.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_hawaii-island_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
