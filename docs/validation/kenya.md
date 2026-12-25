# Validation — Kenya (`kenya`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `kenya`
- **Country:** KEN
- **Tier:** estimated
- **Kind:** geo
- **Source:** EPRA, Energy and Petroleum Statistics Report 2026: geothermal steam vented at night, 392 GWh in the year to June 2026
- **Source URL:** [https://www.epra.go.ke/sites/default/files/2026-09/Energy%20&%20Petroleum%20Statistics%20Report%202026.pdf](https://www.epra.go.ke/sites/default/files/2026-09/Energy%20&%20Petroleum%20Statistics%20Report%202026.pdf)
- **Loader:** [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** the energy regulator (EPRA) counts curtailed output by the month. For geothermal plants it is steam let off into the air.
- **Hours:** the report says that most of it happens between midnight and 5 am, when demand is low. The row has a smooth bump between those hours, 21:00 to 02:00 UTC.
- **Last 30 days:** each day has an even share of the latest volume for its month, so this December reads as last December did until its own volume is out.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Kenya"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** EPRA, July 2025 to June 2026: 0.39 TWh of geothermal output not used
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Kenya lost 403.94 GWh of geothermal and wind output in the year to June 2026, 39.6% less than the 668.70 GWh of the year before. Until 2026-12-25 the row used the figures of that earlier year, which gave 43.5 GWh per 30 days in December 2026. It is 18.8 GWh now.

## Known limitations

- The volume for a month is up to a year old. In that year the months went from 9 to 64 GWh.
- The report gives the months for geothermal and wind together. Geothermal was 97% of the year, and the row takes that share of every month.
- The charts in the report label the months MWh. They add up to the 403.94 GWh in the text, so the figures are GWh.
- Until 2026-12-25 the row was labelled hydro, for want of a label for geothermal.

## Links

- Loader source: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_kenya_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
