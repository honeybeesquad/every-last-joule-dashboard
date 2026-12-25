# Validation — Finland Low Prices Wind (`finland-low-prices-wind`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `finland-low-prices-wind`
- **Country:** FIN
- **Tier:** anchored
- **Kind:** wind
- **Source:** Hours with a day-ahead price of zero or below × the loss per hour that gives Montel's volume for the first half of 2026; the hours are an estimate
- **Source URL:** [https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5)
- **Loader:** [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** wind power that was offered in the day-ahead auction at a price below zero and did not sell. What is curtailed for the grid is in [`finland-wind`](finland-wind.md).
- **Volume:** [23 GWh](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5) in the first half of 2026, by Montel.
- **Loss:** 0.47 GWh in every hour with a day-ahead price of zero or below, and nothing in any other hour. It is that volume over the 49 such hours of the half-year.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Output:** not shown here. [`finland-wind`](finland-wind.md) has it.
- **Why T2:** the prices are live, but the volume is one firm's count of a half-year.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Spain, the Netherlands, Belgium, Finland, Switzerland and Hungary"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Montel: 23 GWh in the first half of 2026, after 297 in 2025

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | Montel counts offers that did not sell, not deviations from a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in GWh |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used: the loss per hour is a volume over a number of hours |
| 4 | Blank or dash treated as zero | no | An hour without a price is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

<!-- BEGIN MANUAL -->
At the same loss per hour, the 611 such hours of 2025 give 287 GWh. Montel [counts 297](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf).
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Montel counts what was offered in the day-ahead auction at a price between the plants' technical minimum and zero and did not sell. It does not see plants that stop later or do not bid, so this is a low count.
- Montel does not name the plants. The volume goes to wind, because Finland has little solar.
- ACER's share of curtailed output, which [`finland-wind`](finland-wind.md) and [`finland-solar`](finland-solar.md) use, may have some of these stops in it. ACER does not define what it counts.
- Every such hour counts the same, whatever the price and the weather. So the row has a band of ±50%, not the ±20% of its tier.
<!-- END MANUAL -->

## Links

- Loader source: [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
