# Validation — Avangrid Renewables (`avrn`)

Last updated: 2026-12-29 · Sprint: The loss of the western market · Paper section: Technical Validation §4.2

## Source

- **Region id:** `avrn`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** mixed
- **Source:** EIA AVRN wind and solar output (the EIA files its solar farms under wind) × 0.2%, the share that the Western Energy Imbalance Market turned down in the Pacific Northwest in 2025 (market monitor of the California ISO). The share is of all grids of the region together, not this grid's own count.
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

Since 2026-12-29 the loss is the live output × 0.2%. The market monitor of the California ISO shows by the month what the Western Energy Imbalance Market turned down in each of its regions in 2025 ([annual report](https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf), pp. 63 to 69). For the wind of the Pacific Northwest that is about 23 GWh, measured from the bars of the figures, on 14.9 TWh of output (Form EIA-930).

The EIA's hourly feed (Form EIA-930) has 5.28 TWh for 2025, all of it as wind. The power plants that the EIA lists under Avangrid reported 3.64 TWh of wind and 1.16 of solar (Form EIA-923), 4.80 together. In the summer of 2026 the feed's "wind" was 933 MW at noon and 549 at dawn, while that of the neighbouring Bonneville grid was at its lowest at noon. So it holds the solar farms too, and there is one row for both. How the two were compared: [`docs/research/2026-12-27-us-output-against-plant-records.md`](../research/2026-12-27-us-output-against-plant-records.md).

## Known limitations

- The share is of all the grids of the Pacific Northwest together. This grid may lose far more or less than its share, and no count of its own was found.
- It is the share of a whole year. Most of the loss falls in some months, so a month can be well above or below it.
- The feed is the EIA's, and it is about a day behind. An hour that its plants cannot have made is left out (`src/lib/eia-iso.ts`).
- Wind and solar cannot be told apart, because the EIA files them under one code.

## Links

- Backfill archive: `data/historical/backfill/*_avrn_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
