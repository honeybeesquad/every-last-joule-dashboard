# Validation — Orkney Wind (`orkney-wind`)

Last updated: 2026-12-27 · Sprint: Small territories without a row · Paper section: Technical Validation §4.2

## Source

- **Region id:** `orkney-wind`
- **Country:** GBR
- **Tier:** estimated
- **Kind:** wind
- **Source:** Heat Smart Orkney, final report: what the grid's automatic control kept 23 wind turbines from making in 2019
- **Source URL:** [https://localenergy.scot/wp-content/uploads/2022/02/HSO-report-Final-Version-for-LECF-Nov-2020.pdf](https://localenergy.scot/wp-content/uploads/2022/02/HSO-report-Final-Version-for-LECF-Nov-2020.pdf)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 2.2 MW held back on average in 2019 from 23 wind turbines, which is about 19 GWh in the year. The islands' grid stops them by itself when its cables are full.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Small grids and missing territories"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** none by the grid operator. Heat Smart Orkney, 2019: 0.0193 TWh held back from 23 wind turbines
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-27. Heat Smart Orkney's [final report](https://localenergy.scot/wp-content/uploads/2022/02/HSO-report-Final-Version-for-LECF-Nov-2020.pdf) of November 2020 (table 6.1, p. 46) has the mean power that the 23 turbines (24.3 MW) delivered and what they were kept from delivering. In 2019 it was 7.8 and 2.2 MW, so they lost 22% of what they could have made. From 2014 to 2018 they lost 3.7, 2.6, 2.7, 1.7 and 2.5 MW.

`gb-scotland-wind` does not count this loss. It reads the national operator's file, which has the cuts that this operator orders on the main grid. Orkney's turbines are on the local network, and its own control holds them back.

## Known limitations

- No figure for a later year was found, so the row shows the loss of 2019.
- The report gives no hours, so the volume is spread evenly over the year.
- It covers the 23 turbines that the control can hold back, not all of the islands' wind power.

## Links

- Backfill archive: `data/historical/backfill/*_orkney-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
