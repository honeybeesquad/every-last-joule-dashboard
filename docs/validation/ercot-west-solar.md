# Validation — ERCOT West Solar (`ercot-west-solar`)

Last updated: 2026-12-29 · Sprint: Texas by the hour · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ercot-west-solar`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** solar
- **Source:** ERCOT's hourly files since 19 December 2026: what its solar farms could have made, less what they made. Earlier hours are the EIA's output × the share held back at that hour and month in the year to October 2026, from ERCOT's record of every plant. This row is West Texas and the Panhandle, ERCOT's load zone West.
- **Source URL:** [https://www.ercot.com/mp/data-products/data-product-details?id=NP4-737-CD](https://www.ercot.com/mp/data-products/data-product-details?id=NP4-737-CD)
- **Loader:** [`ercot.json.ts`](../../src/data/ercot.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Hours since 19 December 2026:** ERCOT's report [NP4-737-CD](https://www.ercot.com/mp/data-products/data-product-details?id=NP4-737-CD) has what all solar farms made in each hour and what they could have made (their "high sustained limit"). `scripts/capture/ercot.ts` keeps the hours every day in `data/historical/ercot-hsl/`, because the files go away after a week.
- **What comes off:** a farm often gives a little less than it could without an order. In the year to October 2026 that was 0.3% of the solar output. It is taken off by month and hour. The published limit is also about 11 minutes late, too low at sunrise and too high at sunset, and each hour is corrected for that.
- **Hours before that:** the EIA's output for ERCOT × the share held back at that hour of the day in that month, from November 2025 to October 2026.
- **Where that share is from:** ERCOT's [60-day record of every dispatch](https://www.ercot.com/mp/data-products/data-product-details?id=NP3-965-ER), every five minutes and for every plant: what the plant could have made less what ERCOT told it to make. `scripts/research/ercot_loss_by_plant.py` adds it up.
- **West and East:** each plant's load zone, from ERCOT's list of settlement points. This row has 64% of the lost solar of that year and 34% of the output, and the shares differ by month and hour.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/methodology/flare-ercot-brazil.md`](../methodology/flare-ercot-brazil.md#ercot) and [`docs/data-source-log.md`](../data-source-log.md), "ERCOT"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** S&P Global, from ERCOT's data, 2025: 4.1 TWh of solar lost in the whole grid

## Discrepancy analysis

ERCOT's record of every plant gives 4.21 TWh of lost solar for 2025, beside 67.5 made. S&P Global counted 4.1 in ERCOT's data ([article](https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/05/renewable-energy-curtailment-offers-a-surplus-opportunity-for-texas-data-centers)). The market monitor has "roughly 6%" for the share lost ([2025 report](https://www.potomaceconomics.com/wp-content/uploads/2026/06/2025-State-of-the-Market-Report-for-ERCOT.pdf)), and the record gives 5.9% of what the farms could have made.

From 2026-12-27 to 2026-12-29 the row was one rate for the year (6.1%) with a fixed share for its part of the state. In the 30 days to 25 December 2026 that gave 156 GWh.

## Known limitations

- Until 18 January 2027 a part of the 30 days is an estimate, by the same month a year before. A month can be well above or below that.
- The hourly files are for the whole grid. How much of an hour belongs to the West is an estimate from the year before, so the row stays T1b with ±50%.
- What a farm could have made is its own report to ERCOT.
- The hourly files have no orders. Against the record of every plant, their difference between possible and made output, less the usual shortfall, was 3% too high from November 2025 to October 2026, and up to 13% too high in summer months, when little is lost.

## Links

- Loader source: [`ercot.json.ts`](../../src/data/ercot.json.ts)
- Backfill archive: `data/historical/backfill/*_ercot-west-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
