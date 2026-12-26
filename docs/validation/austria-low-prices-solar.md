# Validation — Austria Low Prices Solar (`austria-low-prices-solar`)

Last updated: 2026-12-27 · Sprint: Stops at low prices in three more countries · Paper section: Technical Validation §4.2

## Source

- **Region id:** `austria-low-prices-solar`
- **Country:** AUT
- **Tier:** anchored
- **Kind:** solar
- **Source:** Hours with a day-ahead price of zero or below × the loss per hour that gives Montel's volumes for 2025 and the first half of 2026 together; the hours are an estimate
- **Source URL:** [https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5)
- **Loader:** [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** solar power that was offered in Austria's day-ahead auction at a price below zero and did not sell. The share that ACER gives as curtailed is in [`austria-solar`](austria-solar.md) and [`austria-wind`](austria-wind.md).
- **Volume:** [35 GWh](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf) in 2025 and [64 GWh](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5) in the first half of 2026, by Montel.
- **Loss:** up to 0.18 GWh in an hour with a day-ahead price of zero or below, by the height of the sun, and nothing in any other hour. It is the 99 GWh of both periods over their 671 such hours, which count as 538 hours of full sun.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Prices:** [SMARD](https://www.smard.de/en), series 4170, because Ember's prices for Austria have been wrong since October 2025.
- **Output:** the row shows what all solar plants of the country made in a year (Ember).
- **Why T2:** the prices are live, but the volume is one firm's count of a year and a half.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Great Britain, Poland and Austria"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Montel: 35 GWh in 2025 and 64 in the first half of 2026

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
Per hour, the volume was 0.09 GWh in the first half of 2025, 0.05 in the second and 0.29 in the first half of 2026. Montel puts the last down to a few days with much German solar on the market.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Montel counts what was offered in the day-ahead auction at a price between the plants' technical minimum and zero and did not sell. It does not see plants that stop later or do not bid, so this is a low count.
- Montel does not name the plants. The volume goes to solar, because no hour with such a price was at night in 2025. Some of it may be wind, or water from the dams on the rivers.
- The loss per hour changed more than in the other countries, from 0.4 to 1.9 times the average.
- Every such hour counts the same, whatever the price. So the row has a band of ±100%, not the ±20% of its tier.
<!-- END MANUAL -->

## Links

- Loader source: [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
