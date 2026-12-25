# Validation — TransnetBW Wind (`germany-transnetbw-wind`)

Last updated: 2026-08-20 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `germany-transnetbw-wind`
- **Country:** DEU
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** netztransparenz.de redispatch (measured renewable curtailment, TransnetBW; wind/solar split estimated from the hour's SMARD wind and solar output)
- **Source URL:** [https://ds.netztransparenz.de/](https://ds.netztransparenz.de/)
- **Loader:** _(no single-file loader — see multi-region source)_
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

_Source upgraded 2026-06-25. TransnetBW (Baden-Württemberg, inland) shows very low measured renewable curtailment — consistent with operational reality (primarily solar, small wind capacity, good grid connectivity to France/Switzerland). May 2026 measured: 263 MWh total renewable redispatch._

## Known limitations

- Wind/solar split is estimated: each hour's volume is divided by that hour's wind and solar output in the operator's area (SMARD) and the rates at which the transmission operators cut each in 2025. Hence T1b, not T1a.
- TransnetBW renewable curtailment is typically very small; the low measured value is accurate.
- 30-day window that ends the day before yesterday.
- Covers cuts for limits in the transmission grid only. Those for the distribution grids, 35% of the German total in 2025 by the regulator's count, are in [`germany-distribution-wind`](./germany-distribution-wind.md) and [`germany-distribution-solar`](./germany-distribution-solar.md).

## Links

- Loader source: _(no single-file loader — see multi-region source)_
- Backfill archive: `data/historical/backfill/*_germany-transnetbw-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
