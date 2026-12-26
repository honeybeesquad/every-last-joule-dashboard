# Validation — Portland General Electric Wind (`pge-wind`)

Last updated: 2026-12-27 · Sprint: US output against plant records · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pge-wind`
- **Country:** USA
- **Tier:** estimated
- **Kind:** wind
- **Source:** EIA-923: what its wind farms made in a year. Its hourly figures in EIA-930 are zeros. Waste unpublished.
- **Source URL:** [https://www.eia.gov/electricity/data/eia923/](https://www.eia.gov/electricity/data/eia923/)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The EIA's hourly feed (Form EIA-930) has only zeros for the wind of this grid. Its wind farms, Biglow Canyon and Tucannon River (716 MW), reported 1.638 TWh for 2025 (Form EIA-923). The row shows that yearly output. How the two were compared: [`docs/research/2026-12-27-us-output-against-plant-records.md`](../research/2026-12-27-us-output-against-plant-records.md).

Do not read the zero `profile` as a finding: no figure for lost energy is collected here.

## Known limitations

- The output is of a calendar year, so it has no hours and no 30-day total.

## Links

- Backfill archive: `data/historical/backfill/*_pge-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
