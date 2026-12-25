# Validation — Germany Negative Prices Wind (`germany-negative-prices-wind`)

Last updated: 2026-12-25 · Sprint: cuts at negative prices · Paper section: Technical Validation §4.2

## Source

- **Region id:** `germany-negative-prices-wind`
- **Country:** DEU
- **Tier:** anchored
- **Kind:** wind
- **Source:** SMARD wind output in hours with a negative day-ahead price × the loss per MWh that gives Lion Hirth's estimate for January to October 2026; the hours are an estimate
- **Source URL:** [https://arxiv.org/abs/2609.10053](https://arxiv.org/abs/2609.10053)
- **Loader:** [`germany-negative-prices.json.ts`](../../src/data/germany-negative-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** wind output that plants gave up because the price was negative. Their owners stop them, not a grid operator.
- **Output:** Germany's hourly wind output from SMARD, the regulator's site (series 1225 and 4067, at sea and on land), for the 30 days up to yesterday.
- **Loss:** 0.37 MWh for every MWh generated in an hour with a negative day-ahead price, and nothing in any other hour. It is the volume of the paper for January to October 2026 (2.50 TWh) over the output in the 462 hours with a negative price (6.710 TWh).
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
- **Other:** Lion Hirth (arXiv 2609.10053): 2.50 TWh from January to October 2026, after 2.11 in 2025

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

The paper has 2.11 TWh for 2025, which would be 0.23 MWh lost per MWh. Plants react more every year, so the row uses 2026 alone. The number of negative hours agrees with the paper's: 573 in 2025 and 462 from January to October 2026.

## Known limitations

- The hours are an estimate. The paper gives volumes by the year.
- Every negative price counts the same. In the paper wind gives up 15% of what it could make at -10 to 0 EUR/MWh and 57% below -100. Set against those steps, the row's months of 2024 and 2025 are 0.7 to 1.4 times as large; the sum of a year is the same. So the row has a band of ±50%, not the ±20% of its tier.
- Whatever the paper's weather model gets wrong is in its volume. In the years before plants reacted to prices (2010 to 2014) that was up to 0.1 TWh a year.
- The cuts that grid operators order are not in it. The paper takes them off first: 6.57 TWh of wind in 2025, the regulator's total for all grids.

## Links

- Loader source: [`germany-negative-prices.json.ts`](../../src/data/germany-negative-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
