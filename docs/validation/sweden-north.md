# Validation — Sweden SE3 Wind (`sweden-north`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `sweden-north`
- **Country:** SWE
- **Tier:** estimated
- **Kind:** wind
- **Source:** ENTSO-E SE3 wind output × 1%. The share is assumed, not published.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Where:** the price area SE3 (`10Y1001A1001A46L`), in the middle of Sweden. The id says north, and so did the name until 2026-12-25. The north is `sweden-se1-wind` and `sweden-se2-wind`.
- **Output:** the wind output that the grid operator Svenska kraftnät reports to ENTSO-E (B19) for the last 30 days.
- **Loss:** 1% of it, the same in every hour: an assumed rate without a source.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Europe — ACER's yearly shares of curtailed output", under "Sweden"
- **Uniform across backfill years:** yes, at the old rate (see below)

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| 2020 | 8,682 | 0.082 | — | — | entsoe |
| 2021 | 8,695 | 0.078 | — | — | entsoe |
| 2022 | 8,758 | 0.085 | — | — | entsoe |
| 2023 | 8,760 | 0.091 | — | — | entsoe |
| 2024 | 8,784 | 0.101 | — | — | entsoe |
| 2025 | 8,759 | 0.104 | — | — | entsoe |
| 2026 | 2,723 | 0.038 | — | — | entsoe |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Degree project with Svenska kraftnät, 2026: 0.35 TWh of wind curtailed in SE3 and SE4 together in 2025, 2.15% of their output

## Discrepancy analysis

<!-- BEGIN MANUAL -->
For 2025 there is a count now. [A degree project with the grid operator](https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf) finds 2.90 TWh of curtailed wind in Sweden, 12% of it in SE3 and SE4 together, and 87% in hours with a price under 3 EUR/MWh. That is about twice this row's rate. Using it needs the prices of each area, which the row does not read yet.

The years in the table above are the output × 1%. The "minimal curtailment" in SE1 and SE2 that this page used to give as a published figure was about other areas and had no document behind it. It is gone.
<!-- END MANUAL -->

## Known limitations

- The rate is assumed: no document has it. A [degree project with the grid operator's analysts](https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf) (June 2026) has 2.9 TWh of wind lost in the whole country in 2025, 12% of it in the areas SE3 and SE4 together, and nearly all in hours with a price below 3 EUR/MWh. The row will go by it once the prices of the four areas can be read.

<!-- BEGIN MANUAL -->
- The rate of 1% has no source and is probably too low.
- ACER counts 1 GWh of curtailed output for all of Sweden [in 2023](https://aegis.acer.europa.eu/chest/dataitems/567/view).
<!-- END MANUAL -->

## Links

- Loader source: [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- Backfill archive: `data/historical/backfill/*_sweden-north_*.parquet` (7 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
