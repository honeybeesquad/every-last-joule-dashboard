# Validation — Greece Solar (`greece-solar`)

Last updated: 2026-12-29 · Sprint: The operators' own files · Paper section: Technical Validation §4.2

## Source

- **Region id:** `greece-solar`
- **Country:** GRC
- **Tier:** live-domestic-anchored
- **Kind:** solar
- **Source:** The grid operator IPTO's two plans for each day: wind and solar output that plants have to leave out, by the quarter-hour, added up as the Green Tank does. Three quarters of a year's volume is taken as solar, by the consultancy Ricardo's estimate for 2025.
- **Source URL:** [https://www.admie.gr/en/market/market-statistics/detail-data](https://www.admie.gr/en/market/market-statistics/detail-data)
- **Loader:** [`greece.json.ts`](../../src/data/greece.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** what the grid operator IPTO's two plans for each day tell wind and solar plants to leave out, by the quarter-hour. The Green Tank, a think tank in Athens, adds up the same plans by the month, and the loader gives its volume for each month from December 2025 to October 2026.
- **Last 30 days:** 30.9 GWh to 28 December 2026. The two rows together have 56.9.
- **A year:** 1,796 GWh to November 2026, three quarters of 2,394.5.
- **Output:** the solar output that IPTO reports to ENTSO-E (B16): 734 GWh in the 30 days to 25 December 2026. The volume does not depend on it.
- **Source provenance:** `official-lead` — the operator's plans, and an estimate of the split by fuel.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Greece — the grid operator's plans for each day"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Green Tank: 899 GWh of wind and solar in 2024, 1,867 in 2025, 2,313.5 from January to October 2026

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The volumes are output that the operator's plan tells plants to leave out, not deviations from a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volumes are energy, in GWh |
| 3 | Instruction percentage without a generation denominator | no | No rate is used |
| 4 | Blank or dash treated as zero | no | A plan with a quarter-hour missing is refused, and a day without a plan is left out |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

<!-- BEGIN MANUAL -->
The bulletins do not say how much was wind. The consultancy [Ricardo](https://www.ricardo.com/en/news-and-insights/industry-insights/renewable-curtailments-at-7-in-2025-mounting-pressure-on-greek-renewables-and-the-case-for-storage) puts the loss of 2025 at about 4% of what an average wind farm could have made, and 10% for a solar plant. On Ember's output for that year, 10.5 TWh of wind and 11.5 of solar, that is 0.44 and 1.28 TWh. So a quarter goes to wind.

Until 2026-12-25 the row was the output × 2%, a rate without a source: 14.7 GWh in those 30 days. That was too much for a December and too little for a year. The two rows came to 0.64 TWh in the twelve months to November 2026, about a quarter of the volume.

From 2026-12-25 to 2026-12-29 the two rows had the Green Tank's monthly volumes, spread evenly over the days, and last year's until a month was out: 6.9 GWh for the 30 days to 27 December 2026.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- A plan is made hours ahead. What plants left out in the end can differ.
- Nobody publishes the split by fuel. Solar has 76% by day and nothing in the dark, in every month. The share of [`greece-wind`](greece-wind.md) moves with this one.
- ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build, and the note says up to which day.
- The yearly figure is typed in: `LOST_GWH` in `src/data/greece.json.ts`.
<!-- END MANUAL -->

## Links

- Loader source: [`greece.json.ts`](../../src/data/greece.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
