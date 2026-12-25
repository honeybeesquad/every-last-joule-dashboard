# Validation — Chile Wind (`chile-wind`)

Last updated: 2026-08-20 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `chile-wind`
- **Country:** CHL
- **Tier:** live
- **Kind:** wind
- **Source:** CEN Chile daily operation summary PDFs (wind reduction, MWh/day) on the monthly XLSX hourly shape; monthly XLSX if the daily PDFs fail
- **Source URL:** [https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/](https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/)
- **Loader:** [`chile-wind.json.ts`](../../src/data/chile-wind.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** CEN monthly ERV workbooks publish plant-level hourly wind reductions after month close; latest loader snapshot parsed the February 2026 workbook
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** CEN Reducciones ERV monthly XLSX wind sheet

## Discrepancy analysis

_No historical backfill parquet yet. The live snapshot comes from CEN's daily operation summaries and monthly wind-reduction workbooks rather than a typical wind profile._

## Known limitations

Each day's volume is the wind reduction in CEN's daily operation summary, which comes out one to four days later. The summary has no hours, so the volume is spread over the day in the proportions of the latest monthly workbook (the `Resumen-DiarioHorario-Eolico` sheet, `PE-` plant rows added up). CEN publishes the workbook after month close; when the daily summaries cannot be read, its own hours are served and the region is marked degraded.

## Links

- Loader source: [`chile-wind.json.ts`](../../src/data/chile-wind.json.ts)
- Backfill archive: `data/historical/backfill/*_chile-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
