# Validation — NorthWestern Energy Wind (Montana) (`nwmt-wind`)

Last updated: 2026-12-29 · Sprint: The loss of the western market · Paper section: Technical Validation §4.2

## Source

- **Region id:** `nwmt-wind`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** EIA NWMT wind output × 1.0%, the share that the Western Energy Imbalance Market turned down in the Intermountain West in 2025 (market monitor of the California ISO). The share is of all grids of the region together, not this grid's own count.
- **Source URL:** [https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf](https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf)
- **Loader:** [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "The western market outside California"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Since 2026-12-29 the loss is the live output × 1.0%. The market monitor of the California ISO shows by the month what the Western Energy Imbalance Market turned down in each of its regions in 2025 ([annual report](https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf), pp. 63 to 69). For the wind of the Intermountain West that is about 202 GWh, measured from the bars of the figures, on 20.9 TWh of output (Form EIA-930). The report gives no fuel for the part that plants without a price bid lost, so that part is split by output.

The EIA's hourly feed (Form EIA-930) has 4.48 TWh for 2025, and the plants reported 4.45 (Form EIA-923). That counts Clearwater Wind I and III, which stand beside Clearwater Wind II in Rosebud County and which the EIA's list files under Puget Sound Energy and Avista. How the two were compared: [`docs/research/2026-12-27-us-output-against-plant-records.md`](../research/2026-12-27-us-output-against-plant-records.md).

## Known limitations

- The share is of all the grids of the Intermountain West together. This grid may lose far more or less than its share, and no count of its own was found.
- It is the share of a whole year. Most of the loss falls in some months, so a month can be well above or below it.
- The feed is the EIA's, and it is about a day behind. An hour that its plants cannot have made is left out (`src/lib/eia-iso.ts`).

## Links

- Backfill archive: `data/historical/backfill/*_nwmt-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
