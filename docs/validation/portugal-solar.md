# Validation — Portugal Solar (`portugal-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `portugal-solar`
- **Country:** PRT
- **Tier:** anchored
- **Kind:** solar
- **Source:** ENTSO-E solar output × 0.5%, from the renewables association APREN's counts of lost wind and solar in 2026
- **Source URL:** [https://www.apren.pt/wp-content/uploads/2026/10/Set2026_Boletim.pdf](https://www.apren.pt/wp-content/uploads/2026/10/Set2026_Boletim.pdf)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** solar output that was cut. APREN, the renewables association, does not say who ordered it.
- **Output:** the solar output that the grid operator REN reports to ENTSO-E (B16) for the last 30 days.
- **Loss:** 0.5% of it, the same in every hour. APREN's [monthly bulletins](https://www.apren.pt/wp-content/uploads/2026/10/Set2026_Boletim.pdf) have 108 GWh of lost wind and solar from April to September 2026, 1.2% of their output, but only 1.2 GWh in January. Over a year that is about 0.5%.
- **Why T2:** the output is live, but the rate is worked out from an association's counts.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Europe — ACER's yearly shares of curtailed output", under "Portugal"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** APREN: 108 GWh of wind and solar cut from April to September 2026, 1.2% of the output

## Discrepancy analysis

<!-- BEGIN MANUAL -->
In the 30 days to 24 December 2026 the row has 1.9 GWh, of an output of 381. The rate was 0.5% before 2026-12-25 too, as a placeholder.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The cuts are nearly all from April to September. So the row is too high in winter, and in summer it has less than half of what is lost. Its band is ±50%, not the ±20% of its tier, and a month can still be outside it.
- APREN gives no split between wind and solar. Both rows have the same rate.
<!-- END MANUAL -->

## Links

- Loader source: [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
