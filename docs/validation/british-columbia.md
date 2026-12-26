# Validation — British Columbia (`british-columbia`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `british-columbia`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Output of its hydro plants, about 58 TWh in 2025, worked out from Statistics Canada's change on the year before: 6.1 TWh more, or 11.7% (16 October 2026). No figure for spilled water is collected, so the waste is unpublished. BC Hydro reports none, and bought more power than it sold in the two years to March 2026 (Annual Service Plan Report 2025/26, p. 26). Until December 2026 the site showed about 1.5 TWh a year here. That figure had no source, so it was dropped.
- **Source URL:** [https://www150.statcan.gc.ca/daily-quotidien/261016/dq261016b-eng.htm](https://www150.statcan.gc.ca/daily-quotidien/261016/dq261016b-eng.htm)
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

The row shows the output of its hydro plants, 58.2 TWh. [Statistics Canada](https://www150.statcan.gc.ca/daily-quotidien/261016/dq261016b-eng.htm) says that the province's hydro plants made 6.1 TWh more in 2025 than in 2024, or 11.7%. That gives 58.2 TWh for 2025. As both numbers are rounded, it can be anything from 57.5 to 58.9.

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

The row shows the output of its hydro plants, 58.2 TWh. [Statistics Canada](https://www150.statcan.gc.ca/daily-quotidien/261016/dq261016b-eng.htm) says that the province's hydro plants made 6.1 TWh more in 2025 than in 2024, or 11.7%. That gives 58.2 TWh for 2025. As both numbers are rounded, it can be anything from 57.5 to 58.9.

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-25 the row served about 1.5 TWh a year, 30 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. The source line above says why it was dropped.

Net imports were 8,356 GWh in the year to March 2025 and 4,344 GWh in the year after. BC Hydro's [report](https://www.bcbudget.gov.bc.ca/Annual_Reports/2025_2026/pdf/agency/bchydro.pdf) (p. 26) has the imports. BC Hydro's [report](https://www.bcbudget.gov.bc.ca/Annual_Reports/2025_2026/pdf/agency/bchydro.pdf) (p. 26) has the imports.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The output is worked out from a change, not read from a table.

## Links

- Backfill archive: `data/historical/backfill/*_british-columbia_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
