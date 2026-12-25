# Validation — Hungary Solar (`hungary-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `hungary-solar`
- **Country:** HUN
- **Tier:** anchored
- **Kind:** solar
- **Source:** Hours with a day-ahead price of zero or below × the loss per hour that gives Montel's volume for 2025; the hours are an estimate
- **Source URL:** [https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf)
- **Loader:** [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** solar power that was offered in the day-ahead auction at a price below zero and did not sell.
- **Volume:** [54 GWh](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf) in 2025, by Montel.
- **Loss:** up to 0.20 GWh in an hour with a day-ahead price of zero or below, by the height of the sun, and nothing in any other hour. It is that volume over the 344 such hours of 2025, which count as 274 hours of full sun.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Output:** the solar output that the grid operator MAVIR reports to ENTSO-E (B16). ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build, and the note says up to which day.
- **Why T2:** the prices are live, but the volume is one firm's count of a year.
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
- **Other:** Montel: 54 GWh in 2025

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
Until 2026-12-25 the row was the output × 3%, a rate without a source, whatever the price: 4.5 GWh in 30 days of December 2026 without a single hour at zero or below.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Too low, by an unknown amount. Montel says that most of Hungary's cuts happen at prices above zero, which it does not count.
- Montel counts what was offered in the day-ahead auction at a price between the plants' technical minimum and zero and did not sell. It does not see plants that stop later or do not bid, so this is a low count.
- Montel does not name the plants. The volume goes to solar, because no such hour was at night in 2025 or 2026.
- Every such hour counts the same, whatever the price and the weather. So the row has a band of ±50%, not the ±20% of its tier.
<!-- END MANUAL -->

## Links

- Loader source: [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
