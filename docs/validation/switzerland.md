# Validation — Switzerland (`switzerland`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `switzerland`
- **Country:** CHE
- **Tier:** anchored
- **Kind:** solar
- **Source:** Hours with a day-ahead price of zero or below × the loss per hour that gives Montel's volume for the first half of 2026; the hours are an estimate
- **Source URL:** [https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5)
- **Loader:** [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** solar power that was offered in the day-ahead auction at a price below zero and did not sell.
- **Volume:** [50 GWh](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5) in the first half of 2026, by Montel.
- **Loss:** up to 0.34 GWh in an hour with a day-ahead price of zero or below, by the height of the sun, and nothing in any other hour. It is that volume over the 188 such hours of the half-year, which count as 147 hours of full sun.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Output:** the solar output that Swissgrid reports to ENTSO-E (B16). ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build, and the note says up to which day.
- **Why T2:** the prices are live, but the volume is one firm's count of a half-year.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Spain, the Netherlands, Belgium, Finland, Switzerland and Hungary"
- **Uniform across backfill years:** yes, at the old rate (see below)

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| 2020 | 4,991 | 0.036 | — | — | entsoe |
| 2021 | 4,891 | 0.038 | — | — | entsoe |
| 2022 | 4,708 | 0.046 | — | — | entsoe |
| 2023 | 4,897 | 0.053 | — | — | entsoe |
| 2024 | 4,896 | 0.065 | — | — | entsoe |
| 2025 | 7,580 | 0.077 | — | — | entsoe |
| 2026 | 1,876 | 0.014 | — | — | entsoe |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Montel: 50 GWh in the first half of 2026, after 173 in 2025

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
At the same loss per hour, the 309 such hours of 2025 give 88 GWh. Montel [counts 173](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf), so less was given up per hour in 2026.

The years in the table above are ENTSO-E's output × 1.5%, the rate that the row had until 2026-12-25. It had no source. The 0.1 TWh for 2024 that this page used to give as Swissgrid's figure had no document behind it, and is gone.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Montel counts what was offered in the day-ahead auction at a price between the plants' technical minimum and zero and did not sell. It does not see plants that stop later or do not bid, so this is a low count.
- Montel does not name the plants. The volume goes to solar, because no such hour was at night in 2025 or 2026. Some of it may be water.
- Every such hour counts the same, whatever the price and the weather. So the row has a band of ±50%, not the ±20% of its tier.
- Water spilled at dams is not in the row. [`switzerland-hydro`](switzerland-hydro.md) has the output of hydro.
<!-- END MANUAL -->

## Links

- Loader source: [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Backfill archive: `data/historical/backfill/*_switzerland_*.parquet` (7 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
