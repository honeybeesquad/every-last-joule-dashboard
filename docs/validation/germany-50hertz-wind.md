# Validation — 50Hertz Wind (`germany-50hertz-wind`)

Last updated: 2026-08-20 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `germany-50hertz-wind`
- **Country:** DEU
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** netztransparenz.de redispatch (measured renewable curtailment, 50Hertz; wind/solar split estimated from the hour's SMARD wind and solar output)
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

_Source upgraded 2026-06-25 from ENTSO-E A75 generation × national BNetzA/SMARD rate proxy to direct netztransparenz.de measured renewable redispatch curtailment. Magnitude changed from proxy to measured; the wind/solar split remains estimated, via the ENTSO-E fuel ratio until December 2026 and from hourly SMARD output since. Amprion and TransnetBW correctly show near-zero measured curtailment in the May 2026 window — consistent with operational reality (wind/solar curtailment in Germany is concentrated in the 50Hertz and TenneT DE zones)._

## Known limitations

- Wind/solar split is estimated, because the netztransparenz feed does not break down `Erneuerbar` further into wind vs solar: each hour's volume is divided by that hour's wind and solar output in the operator's area (SMARD) and the rates at which the transmission operators cut each in 2025. Hence T1b, not T1a.
- 30-day window that ends the day before yesterday. Seasonal variation applies.
- Covers cuts for limits in the transmission grid only. Those for the distribution grids, 35% of the German total in 2025 by the regulator's count, are in [`germany-distribution-wind`](./germany-distribution-wind.md) and [`germany-distribution-solar`](./germany-distribution-solar.md).
- On API outage, loader falls back to last-good snapshot via `withFallback`.

## Links

- Loader source: _(no single-file loader — see multi-region source)_
- Backfill archive: `data/historical/backfill/*_germany-50hertz-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
