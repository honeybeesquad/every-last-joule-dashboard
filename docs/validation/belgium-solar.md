# Validation — Belgium Solar (`belgium-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `belgium-solar`
- **Country:** BEL
- **Tier:** anchored
- **Kind:** solar
- **Source:** Hours with a day-ahead price of zero or below × the loss per hour that gives Montel's volume for the first half of 2026, shared by wind and solar in line with Elia's output; the hours are an estimate
- **Source URL:** [https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5)
- **Loader:** [`belgium-low-prices.json.ts`](../../src/data/belgium-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** solar power that was offered in the day-ahead auction at a price below zero and did not sell.
- **Volume:** [17 GWh](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5) of wind and solar in the first half of 2026, by Montel.
- **Loss:** 75 MWh in every hour with a day-ahead price of zero or below, shared by wind and solar in line with their output in that hour, and nothing in any other hour. It is that volume over the 228 such hours of the half-year.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Output:** Elia's solar output, scaled up from metered plants ([ods209](https://opendata.elia.be/explore/dataset/ods209)), for the hours that also have a price.
- **Prices:** SMARD, the site of the German regulator (series 4996).
- **Why T2:** the prices and the output are live, but the volume is one firm's count of a half-year.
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
- **Other:** Montel: 17 GWh of wind and solar in the first half of 2026, after 58 in 2025

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | Montel counts offers that did not sell, not deviations from a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in GWh |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used: the loss per hour is a volume over a number of hours |
| 4 | Blank or dash treated as zero | no | An hour without a price or an output is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

<!-- BEGIN MANUAL -->
At the same loss per hour, the 575 such hours of 2025 give 43 GWh of wind and solar. Montel [counts 58](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf).

The 44 GWh that the record gives for the year 2025 is three quarters of those 58: solar's share of the output in the low-price hours of that year, worked out from the output of each month and the height of the sun.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Montel counts what was offered in the day-ahead auction at a price between the plants' technical minimum and zero and did not sell. It does not see plants that stop later or do not bid, so this is a low count.
- Montel does not name the plants. The split between wind and solar is an assumption.
- Every such hour counts the same, whatever the price and the weather. So the row has a band of ±50%, not the ±20% of its tier.
- What Elia orders is not in the row. ACER has [0.02% of renewable output](https://aegis.acer.europa.eu/chest/dataitems/823/view) as curtailed in 2024.
- Until 2026-12-25 the row was the output × 2%, a rate without a source, whatever the price.
<!-- END MANUAL -->

## Links

- Loader source: [`belgium-low-prices.json.ts`](../../src/data/belgium-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
