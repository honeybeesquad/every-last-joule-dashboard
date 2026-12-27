# Validation — New Brunswick (`new-brunswick`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `new-brunswick`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Output of NB Power's hydro plants in the year to March 2026, from its annual report, which has no figure for wind. No figure for curtailment or spill is collected, so the waste is unpublished.
- **Source URL:** [https://nbpower.com/media/1494210/2025-26-nb-power-annual-report-en-final.pdf](https://nbpower.com/media/1494210/2025-26-nb-power-annual-report-en-final.pdf)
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

The row shows the output of NB Power's hydro plants, 2.17 TWh. NB Power has 2,175 GWh for the year from April 2025 to March 2026 ([annual report](https://nbpower.com/media/1494210/2025-26-nb-power-annual-report-en-final.pdf), p. 56).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The report has no figure for wind, so the province's wind farms are not in the output.

## Links

- Backfill archive: `data/historical/backfill/*_new-brunswick_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
