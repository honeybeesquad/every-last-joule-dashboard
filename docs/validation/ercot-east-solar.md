# Validation — ERCOT East Solar (`ercot-east-solar`)

Last updated: 2026-12-27 · Sprint: US output against plant records · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ercot-east-solar`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** solar
- **Source:** EIA ERCO solar output × 6.1%, the loss of 2025 (S&P Global, from ERCOT's data) over that year's output. The rest of the state has half of the loss (Berkeley Lab, 2025) and 63% of the output, as its plants reported for 2025.
- **Source URL:** [https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data](https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data)
- **Loader:** [`ercot.json.ts`](../../src/data/ercot.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Loss:** S&P Global counted 9.8 TWh of lost wind and solar in ERCOT's data for 2025, "nearly 42%" of it solar ([article](https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/05/renewable-energy-curtailment-offers-a-surplus-opportunity-for-texas-data-centers)). That makes 4.1 TWh of solar, 6.1% of the 67.5 TWh of output that the EIA has for the year.
- **Share of the loss:** half. By Berkeley Lab's model of the plants, "approximately half" of the solar output lost in 2025 was in West Texas, and the rest of the state had what was left ([slide 58](https://emp.lbl.gov/sites/default/files/2026-10/Utility%20Scale%20Solar%202026%20Edition%20Slides.pdf)).
- **Share of the output:** 63%. The EIA's hourly feed has one figure for the whole grid. Of the 64.7 TWh of solar that the plants reported for 2025, those outside West Texas and the Panhandle made 40.6.
- **Where the two parts meet:** at 99° W and 30° N. West Texas and the Panhandle are the land west and north of these lines. `scripts/research/texas_west_and_east.py` adds up the plants on each side.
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

Until 2026-12-27 the row had 34% of both the loss and the output of the grid, for wind and for solar alike. That split came from the book's research, without a source for each fuel. In the 30 days to 25 December 2026 it gave 105 GWh lost beside 1,747 made. It is 156 beside 3,237 now.

The market monitor's "roughly 6%" for solar, used until then, fits S&P Global's count as a share of what the plants could have made: 4.1 of 71.6 TWh is 5.7%.

## Known limitations

- The output is read live, and how much is lost is not: the rate is the whole grid's for 2025. A month can be well above or below it. That is why the row is T1b with ±50%, and since 2026-12-25 no longer T1a.
- The share of the loss moves from year to year. West Texas had 82% of the lost solar in 2023 by the Massachusetts study ([table 1](https://doi.org/10.1145/3679240.3734627)), and about two thirds in 2024 by Berkeley Lab.
- ERCOT publishes no count by place. The study, the model and the plants' reports each draw West Texas a little differently.
- The shares are the same in every hour, so West and East have the same shape of day.

## Links

- Loader source: [`ercot.json.ts`](../../src/data/ercot.json.ts)
- Backfill archive: `data/historical/backfill/*_ercot-east-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
