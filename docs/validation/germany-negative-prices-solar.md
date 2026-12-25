# Validation — Germany Negative Prices Solar (`germany-negative-prices-solar`)

Last updated: 2026-12-25 · Sprint: cuts at negative prices · Paper section: Technical Validation §4.2

## Source

- **Region id:** `germany-negative-prices-solar`
- **Country:** DEU
- **Tier:** anchored
- **Kind:** solar
- **Source:** SMARD solar output in hours with a negative day-ahead price × the loss per MWh that gives Lion Hirth's estimate for January to October 2026; the hours are an estimate
- **Source URL:** [https://arxiv.org/abs/2609.10053](https://arxiv.org/abs/2609.10053)
- **Loader:** [`germany-negative-prices.json.ts`](../../src/data/germany-negative-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** solar output that plants gave up because the price was negative. Their owners stop them, not a grid operator.
- **Output:** Germany's hourly solar output from SMARD, the regulator's site (series 4068), for the 30 days up to yesterday.
- **Loss:** 0.10 MWh for every MWh generated in an hour with a negative day-ahead price, and nothing in any other hour. It is the volume of the paper for January to October 2026 (1.76 TWh) over the output in the 462 hours with a negative price (17.141 TWh).
- **A zero:** means that no hour of the 30 days had a negative price. The record's note says so.
- **Why T2:** output and prices are live, but the volume is one paper's estimate. No operator or agency counts these cuts.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Germany"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Lion Hirth (arXiv 2609.10053): 1.76 TWh from January to October 2026, after 0.63 in 2025

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The paper compares what the weather allowed with what was generated |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in TWh |
| 3 | Instruction percentage without a generation denominator | no | The loss per MWh is the paper's volume over the output in the same hours |
| 4 | Blank or dash treated as zero | no | An hour without an output or a price is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

The paper has 0.63 TWh for 2025, which would be 0.04 MWh lost per MWh. Plants react more every year, so the row uses 2026 alone. The number of negative hours agrees with the paper's: 573 in 2025 and 462 from January to October 2026.

## Known limitations

- The hours are an estimate. The paper gives volumes by the year.
- Every negative price counts the same. In the paper solar gives up 2% of what it could make at -10 to 0 EUR/MWh and 8% below -100. Set against those steps, the row's months of 2024 and 2025 are 0.9 to 1.6 times as large; the sum of a year is the same. So the row has a band of ±50%, not the ±20% of its tier.
- Whatever the paper's weather model gets wrong is in its volume. It has -0.14 TWh for 2023 and -0.27 for 2024, where nothing below zero is possible, so an error of 0.3 TWh is possible in 2026 too.
- The cuts that grid operators order are taken off first, so the row does not count them. The paper gives no figure for those of solar, so this could not be checked.

## Links

- Loader source: [`germany-negative-prices.json.ts`](../../src/data/germany-negative-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
