# Validation — Saskatchewan (`saskatchewan`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `saskatchewan`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** wind
- **Source:** Output of its wind farms in the year to March 2026, from SaskPower's annual report. SaskPower puts out one snapshot of its output by fuel a day, not a series. No figure for curtailed wind is collected, so the waste is unpublished. Until November 2026 the site showed about 0.15 TWh a year here. That figure had no source, so it was dropped.
- **Source URL:** [https://wcms.saskpower.com/-/media/saskpower/about-us/reports/report-annualreport-2025-26.pdf](https://wcms.saskpower.com/-/media/saskpower/about-us/reports/report-annualreport-2025-26.pdf)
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

The row shows the output of its wind farms, 2.74 TWh. SaskPower has 2,738 GWh for the year from April 2025 to March 2026 ([annual report](https://wcms.saskpower.com/-/media/saskpower/about-us/reports/report-annualreport-2025-26.pdf), pp. 4 and 30).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-11-18 the row served about 0.15 TWh a year, a typical shape whose loader never read SaskPower. This page named about 0.2 TWh of curtailed output for 2024, without a document behind it. None was found in December 2026.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The province's hydro (2.7 TWh) and solar output (0.1 TWh) of the same year are not in this row, which is for wind.

## Links

- Backfill archive: `data/historical/backfill/*_saskatchewan_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
