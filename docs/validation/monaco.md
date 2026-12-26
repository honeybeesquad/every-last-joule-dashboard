# Validation — Monaco (`monaco`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `monaco`
- **Country:** MCO
- **Tier:** estimated
- **Kind:** solar
- **Source:** Output of its solar panels in 2022, from Monaco's first transparency report to the UN (p. 36). No figure for curtailed solar is collected, so the waste is unpublished. Its former 0.005 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.
- **Source URL:** [https://unfccc.int/sites/default/files/resource/BTR%201_Monaco.pdf](https://unfccc.int/sites/default/files/resource/BTR%201_Monaco.pdf)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The row shows the output of its solar panels, 2.2 GWh. The country's first transparency report to the UN has 2.2 GWh for 2022 ([report](https://unfccc.int/sites/default/files/resource/BTR%201_Monaco.pdf), p. 36).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

The row shows the output of its solar panels, 2.2 GWh. The country's first transparency report to the UN has 2.2 GWh for 2022 ([report](https://unfccc.int/sites/default/files/resource/BTR%201_Monaco.pdf), p. 36).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-25 the row served about 0.005 TWh a year, 0.41 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The output is of 2022.

## Links

- Backfill archive: `data/historical/backfill/*_monaco_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
