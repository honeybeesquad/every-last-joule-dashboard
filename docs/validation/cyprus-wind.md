# Validation — Cyprus Wind (`cyprus-wind`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `cyprus-wind`
- **Country:** CYP
- **Tier:** estimated
- **Kind:** wind
- **Source:** CyprusGrid, a private analyst: wind farms on the transmission grid lost 9.5 GWh in 2025
- **Source URL:** [https://www.energymag.gr/energeia/ape/116215_oi-perikopes-stis-kypriakes-ape-xeperasan-kai-tin-ellada-o-prokopioy-cyprusgrid](https://www.energymag.gr/energeia/ape/116215_oi-perikopes-stis-kypriakes-ape-xeperasan-kai-tin-ellada-o-prokopioy-cyprusgrid)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 9.5 GWh in 2025, for the wind farms on the transmission grid (133.5 MW).
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Small grids and missing territories"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** none by the grid operator. CyprusGrid, 2025: 0.0095 TWh
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-26. Andreas Procopiou, who founded CyprusGrid, gave the figure to the trade site [energymag](https://www.energymag.gr/energeia/ape/116215_oi-perikopes-stis-kypriakes-ape-xeperasan-kai-tin-ellada-o-prokopioy-cyprusgrid) in January 2026. CyprusGrid is a private platform that analyses the market's public data, so the row does not count as official.

The volume is 5% of the 209 GWh of wind power on record for 2025 ([table](../../data/national-generation.json), from Ember).

## Known limitations

- The other 24 MW of wind power are on the distribution grid. Their cuts are inside the count of the [`cyprus`](./cyprus.md) row, and this figure leaves them out.
- No months or hours are given, so the volume is spread evenly over the year. Cyprus cuts solar parks around noon, and the wind farms probably lose most at the same hours.
- The marker stands at the Orites wind farm near Paphos.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_cyprus-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
