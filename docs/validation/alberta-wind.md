# Validation — Alberta Wind (`alberta-wind`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `alberta-wind`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** wind
- **Source:** Alberta Market Surveillance Administrator, quarterly reports: wind output that the grid could not carry, 2,112 GWh in the year to September 2026
- **Source URL:** [https://www.albertamsa.ca/assets/Documents/Wholesale-Market-Report-Q3-2026.pdf](https://www.albertamsa.ca/assets/Documents/Wholesale-Market-Report-Q3-2026.pdf)
- **Loader:** [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** the Market Surveillance Administrator counts "constrained intermittent generation" every quarter: output that the system operator limited because the grid could not carry it. Wind lost 715.4, 558.7, 604.9 and 233.5 GWh from the last quarter of 2025 to the third of 2026. The reports are listed in the source log.
- **Last 30 days:** each day has an even share of the latest volume for its quarter, so this December reads as last December did until its own volume is out.
- **Source provenance:** `official-lead` — the volumes are the administrator's, and their spread over the days is an estimate.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Alberta"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Market Surveillance Administrator, October 2025 to September 2026: 2.11 TWh of wind
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The administrator counts output limited by the grid |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in GWh |
| 3 | Instruction percentage without a generation denominator | no | No rate is used |
| 4 | Blank or dash treated as zero | no | The volumes are typed in from the reports |
| 5 | Modelled fallback labelled as verified measurement | no | The row is T3, an estimate |
<!-- END MANUAL -->
## Discrepancy analysis

For the calendar year 2025 the administrator's quarters add up to 1,468 GWh of wind and solar. The system operator has [1,277 GWh](https://www.aeso.ca/assets/Annual-Market-Stats-2025.pdf), and the Pembina Institute [over 1,400 GWh](https://www.pembina.org/sites/default/files/2026-05/Lost_In_Transmission_May_2026.pdf), 8% of what could have been produced.

Until 2026-12-25 the row took the wind output at the moment of the build, repeated it over 30 days, multiplied it by an assumed 5%, and was labelled live. That came to 143 GWh per 30 days in December 2026. The last quarter of 2025 averaged 233 GWh per 30 days.

## Known limitations

- The spread over days and hours is even, so it is an estimate. Real cuts come in windy hours.
- The volume for a quarter is up to a year old, and it can change a lot: wind and solar lost 161 GWh in the first quarter of 2025 and 562 GWh in that of 2026.
- The report for the last quarter of 2025 gives no total for solar. The 13.6 GWh follow from the six solar plants that lost the most, which were 76% of it, and wind has the rest of the 729 GWh.
- When a new report is out, its quarter takes the place of the year before in `PUBLISHED`, `src/data/published-volumes.json.ts`.

## Links

- Loader source: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_alberta-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
