# Validation — France Wind (`france-wind`)

Last updated: 2026-12-25 · Sprint: cuts at negative prices · Paper section: Technical Validation §4.2

## Source

- **Region id:** `france-wind`
- **Country:** FRA
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** Wind output in hours with a negative day-ahead price × the loss per MWh that gives RTE's volume for the first half of 2026; the hours are an estimate
- **Source URL:** [https://assets.rte-france.com/prod/public/2026-07/2026-07-16-bilan-semestre1.pdf](https://assets.rte-france.com/prod/public/2026-07/2026-07-16-bilan-semestre1.pdf)
- **Loader:** [`france-negative-prices.json.ts`](../../src/data/france-negative-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** wind output that plants gave up because the price was negative. Their owners stop them, not the grid operator.
- **Output:** RTE's eco2mix, national wind output (`eolien`), for the 30 days up to yesterday.
- **Loss:** 0.80 MWh for every MWh generated in an hour with a negative day-ahead price, and nothing in any other hour. It is what RTE counted in the first half of 2026 (1.1 TWh) over the output in the 364 hours with a negative price (1.374 TWh).
- **A zero:** means that no hour of the 30 days had a negative price. The record's note says so.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "France"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** RTE, 2025: 1.3 TWh of wind on land given up at negative prices, after 0.9 in 2024
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** RTE, first half of 2026: 1.1 TWh, 0.1 of it at sea

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | RTE counts output given up at negative prices, not deviations from a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in TWh |
| 3 | Instruction percentage without a generation denominator | no | The loss per MWh is RTE's volume over the output in the same hours |
| 4 | Blank or dash treated as zero | no | An hour without an output or a price is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

The loss per MWh was set on the first half of 2026 alone. For 2025 it gives 1.38 TWh of wind, where RTE has 1.3 (on land only). For the first half of 2025 wind and solar come to 1.93 TWh together, where RTE has 1.9.

## Known limitations

- The hours are an estimate. RTE gives a volume for the half-year and says only that it estimates what the plants would have made.
- Every negative price counts the same. In reality more plants stop when the price falls further.
- From the middle of April 2026 plants under a purchase obligation can be told to stop too, 5.1 GW of wind by June, so the loss may be larger since then.
- The cuts that RTE orders to keep the grid in balance are not in the row, because it gives no dates: 18 GWh in 2024 and 0.15 to 0.2 TWh in the first half of 2026, for wind and solar together.
- Until 2026-12-25 the row was 3% of all output, a rate without a source, whatever the price.

## Links

- Loader source: [`france-negative-prices.json.ts`](../../src/data/france-negative-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
