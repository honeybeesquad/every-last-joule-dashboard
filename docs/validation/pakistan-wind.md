# Validation — Pakistan Wind (`pakistan-wind`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pakistan-wind`
- **Country:** PAK
- **Tier:** estimated
- **Kind:** wind
- **Source:** NEPRA, Performance Evaluation Report of power plants for the year to June 2025: wind output that the grid could not take, 519 GWh
- **Source URL:** [https://nepra.org.pk/M&E/PER/Generation/2026/PER%20GENERATION%20FY%202024-25.pdf](https://nepra.org.pk/M&E/PER/Generation/2026/PER%20GENERATION%20FY%202024-25.pdf)
- **Loader:** [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** the regulator (NEPRA) counts the output that wind farms could have made and the grid did not take ("non-project missed volume"). In the year to June 2025 that was 184, 89, 84 and 162 GWh by quarter, 519 GWh in all, next to an output of 3,843 GWh from 36 plants (page 9). The plants were paid 13.2 billion rupees for it (page 13).
- **Last 30 days:** each day has an even share of the volume of its quarter in that year.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Pakistan: wind"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** NEPRA, July 2024 to June 2025: 0.52 TWh of wind
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Until 2026-12-25 the row served 1.2 TWh a year, 99 GWh in the last 30 days before the change. That was nine tenths of the 1,337 GWh that NEPRA's State of Industry Report 2024 has for the year to June 2024. The count of the year after is less than half of it.

NEPRA's State of Industry Report 2025 has 492 GWh for the year to June 2025, for wind and solar together ([Renewables First](https://uploads.renewablesfirst.org/Pakistan%20Electricity%20Review%202026.pdf), slide 47). The report on plant performance, used here, has the quarters and names wind alone.

## Known limitations

- The volume is a year and a half old, and it can change a lot from year to year.
- It is spread evenly over the quarter and the day, so it is an estimate.
- When a new report is out, its quarters take the place of the older ones in `PUBLISHED`, `src/data/published-volumes.json.ts`.

## Links

- Loader source: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_pakistan-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
