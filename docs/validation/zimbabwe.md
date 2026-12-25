# Validation — Zimbabwe (`zimbabwe`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `zimbabwe`
- **Country:** ZWE
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Zambezi River Authority, daily table: no water spilled at Lake Kariba, which was 27% full on 6 December 2026. Kariba South is the country's only large hydro station
- **Source URL:** [https://www.zambezira.org/hydrology/kariba-reservoir-data](https://www.zambezira.org/hydrology/kariba-reservoir-data)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** none. The table lists the water spilled at the dam every day.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Lake Kariba"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Zambezi River Authority, daily table: no spill at Lake Kariba
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The Zambezi River Authority's [daily table](https://www.zambezira.org/hydrology/kariba-reservoir-data) has no spill at Lake Kariba from 1 to 6 December 2026, when the lake was 27.5 to 26.7% full. It was 6.7 to 5.3% full on the same days of 2025 and 3.4 to 1.9% in 2024. The lake [last spilled around 2014](https://financialinsight.africa/fiz/articles/184/energy/zambia%27s-power-crisis-exposes-fatal-flaw-in-water-management).

Until 2026-12-25 the row served 0.3 TWh a year from an anchor that cited no spill figure, 25 GWh per 30 days.

## Known limitations

- The zero is typed in, not read from the table each day. The lake would have to be close to full before it spills, so look at the table again when it is about 80% full.
- Kariba South is the country's only large hydro station. Small stations are not in it.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_zimbabwe_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
