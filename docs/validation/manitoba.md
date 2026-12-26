# Validation — Manitoba (`manitoba`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `manitoba`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Output of its hydro plants in the year to March 2025, from Manitoba Hydro's annual report. It leaves out the wind farms. No figure for curtailment or spill is collected, so the waste is unpublished. Until December 2026 the site showed about 0.2 TWh a year here. That figure had no source, so it was dropped.
- **Source URL:** [https://www.hydro.mb.ca/docs/corporate/annual_report_2024_25.pdf](https://www.hydro.mb.ca/docs/corporate/annual_report_2024_25.pdf)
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

The row shows the output of its hydro plants, 31.0 TWh. Manitoba Hydro has 31.0 TWh for the year from April 2024 to March 2025 ([annual report](https://www.hydro.mb.ca/docs/corporate/annual_report_2024_25.pdf), pp. 26 and 42). The federal government counts 97% of the province's 37.8 TWh of 2022 as hydro ([overview](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-manitoba.html)).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

The row shows the output of its hydro plants, 31.0 TWh. Manitoba Hydro has 31.0 TWh for the year from April 2024 to March 2025 ([annual report](https://www.hydro.mb.ca/docs/corporate/annual_report_2024_25.pdf), pp. 26 and 42). The federal government counts 97% of the province's 37.8 TWh of 2022 as hydro ([overview](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-manitoba.html)).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-25 the row served about 0.2 TWh a year, 16 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. The source line above says why it was dropped.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The province's wind farms are not in the output: no figure for one year was found.

## Links

- Backfill archive: `data/historical/backfill/*_manitoba_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
