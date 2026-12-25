# Validation — Italy Hydro (`italy-hydro`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `italy-hydro`
- **Country:** ITA
- **Tier:** estimated
- **Kind:** hydro
- **Source:** ARERA, report 301/2026: run-of-river output that Terna turned down, 52 GWh in 2025, nearly all of it in the North
- **Source URL:** [https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf](https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** the regulator (ARERA) counts run-of-river output that the grid operator (Terna) turned down: 52 GWh in 2025, of which 48 were for more generation than the grid could absorb ([report 301/2026](https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf), p. 18).
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Italy"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** ARERA: 0.052 TWh of run-of-river output in 2025 and 0.033 TWh in 2024
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-25. The same report has about 640 GWh of wind and 162 GWh of solar turned down in 2025, 802 GWh together. The 14 wind and solar rows for Italy hold 74.8 GWh per 30 days, which fits.

## Known limitations

- The report gives no months, so the volume is spread evenly over the year.
- Of the 52 GWh, 50 were in the North zone, so the marker stands in the Alps.
- Water spilled at reservoirs is not in it.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_italy-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
