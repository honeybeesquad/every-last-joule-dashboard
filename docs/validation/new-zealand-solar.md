# Validation — New Zealand Solar (`new-zealand-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `new-zealand-solar`
- **Country:** NZL
- **Tier:** estimated
- **Kind:** solar
- **Source:** Electricity Authority (EMI) Generation_MD: half-hourly output of New Zealand's solar farms. Waste unpublished: no count of what they are told to turn down was found. The former rate of 1.3% had no source
- **Source URL:** [https://emidatasets.blob.core.windows.net/publicdata/Datasets/Wholesale/Generation/Generation_MD](https://emidatasets.blob.core.windows.net/publicdata/Datasets/Wholesale/Generation/Generation_MD)
- **Loader:** [`new-zealand-output.json.ts`](../../src/data/new-zealand-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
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

<!-- BEGIN MANUAL -->
Until 2026-12-25 the row multiplied the output by an assumed 1.3% and was labelled live (T1a). That gave 0.17 GWh in the 30 days to 30 November 2026, from an output of 13 GWh. The rate had no source.

Two kinds of report could name it and do not: the Electricity Authority's [weekly report on trading](https://www.ea.govt.nz/documents/10589/Trading_conduct_report_19-25_July_2026.pdf), read for a week in July 2026, and Transpower's [monthly report as system operator](https://www.ea.govt.nz/documents/9067/November_2025_-_System_operator_monthly_report.pdf), read for November 2025.
<!-- END MANUAL -->

## Known limitations

- No published volume was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero. Do not read its zero `profile` as a finding.
- The Authority puts a month's file out 24 to 50 days after the month, so the output is one to three months old. The row reads `degraded` when the newest hour is more than 85 days old.
- The file lists power plants. Rooftop solar is not in it.

## Links

- Loader source: [`new-zealand-output.json.ts`](../../src/data/new-zealand-output.json.ts)
- Backfill archive: `data/historical/backfill/*_new-zealand-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
