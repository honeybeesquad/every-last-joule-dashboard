# Validation — Spain Low Prices Solar (`spain-low-prices-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `spain-low-prices-solar`
- **Country:** ESP
- **Tier:** anchored
- **Kind:** solar
- **Source:** Hours with a day-ahead price of zero or below × the loss per hour that gives the 4.92 TWh of solar that found no buyer in 2025, by the count of the association APPA less the wind; the hours are an estimate
- **Source URL:** [https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf](https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf)
- **Loader:** [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** solar power that was offered in the day-ahead auction and found no buyer, because the price was zero or below. What the grid could not take is in [`spain-solar`](spain-solar.md).
- **Volume:** 4.92 TWh in 2025. The association APPA counts [7.19 TWh without a buyer](https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf) (chart 8.3), and 2.27 of it is wind.
- **Loss:** up to 8.5 GWh in an hour with a day-ahead price of zero or below, by the height of the sun, and nothing in any other hour. It is that volume over the 800 such hours of 2025, which count as 578 hours of full sun.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Output:** not shown here. [`spain-solar`](spain-solar.md) has it.
- **Why T2:** the prices are live, but the volume is an association's count of a year.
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
- **Other:** APPA with Deloitte: 7.19 TWh of wind and solar that found no buyer in 2025, after 6.10 in 2024

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | APPA counts lost output, not deviations from a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in TWh |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used: the loss per hour is a volume over a number of hours |
| 4 | Blank or dash treated as zero | no | An hour without a price is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

<!-- BEGIN MANUAL -->
For 2024 the same rule gives 6.4 TWh for the two rows together, where APPA counts 6.10.

Nothing is counted twice. `spain-wind` and `spain-solar` have what the grid could not take, 4.67 TWh in 2025. APPA has 12.50 TWh of wind and solar panels turned down by the operator, for the grid and for balance, and the 7.19 TWh without a buyer on top.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The hours are an estimate. APPA and AEE give volumes by the year.
- Every such hour counts the same, whatever the price and the weather. So the row has a band of ±50%, not the ±20% of its tier.
- The split between wind and solar is uncertain. A [count of the offers in the auction](https://alexandredanthine.substack.com/p/five-years-of-spanish-curtailment) has 42% solar from January to November 2025, where these rows have 68%.
- 2026 may be too low. On 22 December 2026 APPA put the market's part at [about 8% of what could have been produced](https://www.merca2.es/2026/12/22/vertidos-renovables-espana-2586597/). By our arithmetic that is some 13 TWh. The two rows have 8.9 TWh from January to November.
<!-- END MANUAL -->

## Links

- Loader source: [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
