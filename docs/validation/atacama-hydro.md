# Validation — Chile Hydro (`atacama-hydro`)

Last updated: 2026-12-29 · Sprint: The operators' own files · Paper section: Technical Validation §4.2

## Source

- **Region id:** `atacama-hydro`
- **Country:** CHL
- **Tier:** live
- **Kind:** hydro
- **Source:** CEN Chile monthly workbook of reductions, by plant and hour: river plants, and reservoirs while they spill, told to make less than they could. The latest month published
- **Source URL:** [https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/](https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/)
- **Loader:** [`chile-hydro.json.ts`](../../src/data/chile-hydro.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** the grid operator's count by plant and hour, from its newest monthly workbook: 156.8 GWh in November 2026, 41.5 of them at river plants and 115.3 at reservoirs.
- **A year:** 743.6 GWh from December 2025 to November 2026. It was 161.4 in 2025.
- **What counts:** a reservoir only while it spills. See [`docs/data-source-log.md`](../data-source-log.md), "Chile: hydro".
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a count, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Chile: hydro"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** CEN, monthly workbooks: 161.4 GWh in 2025 (143.0 river plants, 18.4 reservoirs), and 723.1 from January to November 2026
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Broker & Trader Energy Chile: 6.205 TWh of solar, wind and hydro cut in 2025, the operator's own total.

## Discrepancy analysis

Until 2026-12-29 the row had 180 GWh a year, spread evenly: a broker's total for 2025 less the operator's solar and wind. The operator's own hydro sheets have 161 GWh for that year. Until 2026-12-25 it had 0.8 TWh a year, credited to the operator's report for 2024, in which no such figure was found.

## Known limitations

- The row shows the newest month that the operator has published, up to three months old. The volume changes a lot with rain and snowmelt: 0.6 GWh in June 2026 and 237.5 in October.
- The count is the forecast less what the plant made while an order was in force. Water spilled without an order, or with the turbines full, is not in it.
- The row's id says Atacama, but it is for all of Chile. Its marker stands among the dams of the centre and south.

## Links

- Loader source: [`chile-hydro.json.ts`](../../src/data/chile-hydro.json.ts)
- Backfill archive: `data/historical/backfill/*_atacama-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
