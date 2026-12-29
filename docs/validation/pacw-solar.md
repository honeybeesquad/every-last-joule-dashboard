# Validation — PacifiCorp West Solar (`pacw-solar`)

Last updated: 2026-12-29 · Sprint: The loss of the western market · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pacw-solar`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** solar
- **Source:** EIA PACW solar output × 0.02%, the share that the Western Energy Imbalance Market turned down in the Pacific Northwest in 2025 (market monitor of the California ISO). The share is of all grids of the region together, not this grid's own count.
- **Source URL:** [https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf](https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf)
- **Loader:** [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "The western market outside California"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

<!-- BEGIN MANUAL -->
Since 2026-12-29 the loss is the live output × 0.02%. The market monitor of the California ISO shows by the month what the Western Energy Imbalance Market turned down in each of its regions in 2025 ([annual report](https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf), pp. 63 to 69). For the solar of the Pacific Northwest that is about 0.3 GWh, measured from the bars of the figures, on 1.5 TWh of output (Form EIA-930).

Until 2026-12-25 the row multiplied the output by an assumed 1.5% and was labelled anchored (T2). That gave 0.41 GWh in the last 30 days before the change, from an output of 28 GWh. The rate came from planning studies and named no count of curtailed output.

The [rate case in Oregon](https://edocs.puc.state.or.us/efdocs/HAG/ue433hag334956056.pdf) that names curtailed shares covers the wind farms in Wyoming, in PacifiCorp's eastern area.
<!-- END MANUAL -->

## Known limitations

- The share is of all the grids of the Pacific Northwest together. This grid may lose far more or less than its share, and no count of its own was found.
- It is the share of a whole year. Most of the loss falls in some months, so a month can be well above or below it.
- EIA-930 output is preliminary: grid operators report it within a day or two and may correct it later.
- One marker stands for a grid area that covers several states.

## Links

- Loader source: [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- Backfill archive: `data/historical/backfill/*_pacw-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
