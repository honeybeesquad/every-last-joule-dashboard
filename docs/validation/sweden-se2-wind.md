# Validation — Sweden SE2 Wind (`sweden-se2-wind`)

Last updated: 2026-12-26 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `sweden-se2-wind`
- **Country:** SWE
- **Tier:** anchored
- **Kind:** wind
- **Source:** Hours with a day-ahead price under 3 EUR/MWh × the loss per hour that gives the 1.64 TWh of wind that a degree project with the grid operator Svenska kraftnät found for 2025; the hours are an estimate
- **Source URL:** [https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf](https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf)
- **Loader:** [`sweden-low-prices.json.ts`](../../src/data/sweden-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Where:** the price area SE2 (`10Y1001A1001A45N`), north of the middle, with the most wind power of the four.
- **What it counts:** wind power that was not made in hours with a day-ahead price under 3 EUR/MWh.
- **Volume:** 1,639 GWh in 2025. [A degree project with the grid operator Svenska kraftnät](https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf) finds 2.90 TWh of lost wind in the country, 64.77% of it in SE2, and 2.53 TWh of it in hours with such a price. The row has that share of the 2.53.
- **Loss:** 624 MWh in every hour with such a price, and nothing in any other hour. It is that volume over the 2,626 such hours of 2025.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Output:** the wind output that Svenska kraftnät reports to ENTSO-E (B19). ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build, and the note says up to which day.
- **Why T2:** the prices are live, but the volume is one study's count of a year.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Sweden — wind that stops at prices under 3 EUR/MWh"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Degree project with Svenska kraftnät, 2026: 1.88 TWh of wind curtailed in SE2 in 2025, 11.6% of its output

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The study compares the output with what the weather allowed, not with a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in TWh |
| 3 | Instruction percentage without a generation denominator | no | No share of the output is used: the loss per hour is a volume over a number of hours |
| 4 | Blank or dash treated as zero | no | An hour without a price is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->

## Discrepancy analysis

<!-- BEGIN MANUAL -->
64.77% of 2.90 TWh is 1.88 TWh, 11.6% of the area's output of 16.14 TWh. The row leaves out what was lost at prices of 3 to 10 EUR/MWh. No other count by price area was found.

In the 30 days to 25 December 2026 41 hours had such a price, all from 4 to 7 December: 26 GWh, next to an output of 2,066.

Until 2026-12-26 the row showed its output and no loss.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The study is a student's work, done with the operator's analysts. The operator publishes no count of its own.
- The volume is likely a little high. Below 10 EUR/MWh the study takes the larger of the output and its model's result as what was possible, so an error of the model can only add to the loss.
- What stopped for another reason in such an hour, for example by order of the grid operator, is in the volume too.
- What was lost at prices of 3 to 10 EUR/MWh is not in the row. That is 0.37 TWh in the whole country.
- The study gives the areas' shares for all prices together. The row uses them for prices under 3 EUR/MWh.
- Every such hour counts the same, whatever the price and the wind. So the row has a band of ±50%, not the ±20% of its tier.
<!-- END MANUAL -->

## Links

- Loader source: [`sweden-low-prices.json.ts`](../../src/data/sweden-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
