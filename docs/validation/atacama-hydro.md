# Validation — Chile Hydro (`atacama-hydro`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `atacama-hydro`
- **Country:** CHL
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Estimate, about 0.18 TWh/yr: all renewable cuts of 2025 (Broker & Trader Energy Chile) less the operator's counts for solar and wind (CEN)
- **Source URL:** [https://www.reporteminero.cl/noticia/noticias/2026/01/vertimiento-renovables-chile-2025](https://www.reporteminero.cl/noticia/noticias/2026/01/vertimiento-renovables-chile-2025)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** about 180 GWh a year, the rest between two counts for 2025. Solar, wind and hydro plants together lost [6,205 GWh](https://www.reporteminero.cl/noticia/noticias/2026/01/vertimiento-renovables-chile-2025) (Broker & Trader Energy Chile). Solar lost 4,405 GWh and wind 1,620 GWh by the operator's workbooks ([sum over 2025](../research/2026-05-08-chile-cen-annual-floor-2025.md)).
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Chile: hydro"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Broker & Trader Energy Chile less the operator's workbooks: about 0.18 TWh of hydro in 2025

## Discrepancy analysis

Until 2026-12-25 the row served 0.8 TWh a year, 16 GWh in the last 30 days before the change, credited to the operator's report for 2024. No such figure was found in the operator's reports.

The producers' association ACERA has [6,084 GWh](https://www.portalminero.com/acera-presenta-balance-2025-del-sistema-electrico-de-los-records-renovables-al-desafio-de-la-ejecucion) for 2025. It does not say whether hydro is in it. If it is, hydro lost 59 GWh.

## Known limitations

- A small difference between two large counts can be off by half or more, so this is a rough estimate.
- No months are given, so the volume is spread evenly over the year and the day. The former shape followed the rivers of the south.
- The operator's monthly workbook has a sheet for hydro. `src/data/chile-cen-reductions.ts` reads its solar and wind sheets only, because the layout of the hydro sheet has not been seen yet. That sheet would replace this estimate.
- The row's id says Atacama, but it is for all of Chile. Its marker stands among the dams of the centre and south.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_atacama-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
