# Validation — South Korea Wind (`south-korea-wind`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `south-korea-wind`
- **Country:** KOR
- **Tier:** estimated
- **Kind:** wind
- **Source:** Korea Power Exchange (KPX) and the energy ministry, in answers to members of the National Assembly: wind output that the operator cut on the mainland, 0.2 GWh in 2024 and 8.2 in the first half of 2025
- **Source URL:** [https://content.forourclimate.org/files/research/aunioBf.pdf](https://content.forourclimate.org/files/research/aunioBf.pdf)
- **Loader:** [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** the Korea Power Exchange (KPX) counts the output that it tells plants to stop. Mainland wind lost 0.157 GWh in 2024 and 8.249 GWh from January to June 2025 ([Solutions for Our Climate, October 2025](https://content.forourclimate.org/files/research/aunioBf.pdf), table 1).
- **Last 30 days:** each day has an even share of the latest volume for its half-year. No count was found for July to December alone, so that half-year is held at the 0.157 GWh of the whole of 2024.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "South Korea"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** KPX: 0.008 TWh of mainland wind from January to June 2025
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Until 2026-12-25 the row served 0.149 TWh a year, 12 GWh in the last 30 days before the change. That was Ember's output of 2025, 3.64 TWh, times 4.1%, a share that a paper of 2024 (published by MDPI) credits to the IEA. The operator's count for the first half of 2025 is 8 GWh, and for the whole of 2024 it is 0.2 GWh.

## Known limitations

- No wind figure was found for July 2025 or later. The counts [for 2025](https://biz.heraldcorp.com/article/10723255) and [for the first half of 2026](https://segye.com/newsView/20260816511120) name solar only.
- The volume is spread evenly over the half-year and the day, so it is an estimate.
- The count has only what the operator orders. Output that owners hold back by themselves is not in it.
- When a new count is out, its half-year takes the place of the year before in `PUBLISHED`, `src/data/published-volumes.json.ts`.

## Links

- Loader source: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_south-korea-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
