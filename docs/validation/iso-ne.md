# Validation — ISO-NE (whole ISO) (`iso-ne`)

Last updated: 2026-12-24 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `iso-ne`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** mixed
- **Source:** EIA ISNE wind+solar (whole-ISO aggregate; dashboard splits into ME/VT + rest)
- **Source URL:** [https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data](https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data)
- **Loader:** [`iso-ne.json.ts`](../../src/data/iso-ne.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** yes (per HB methodology §"Rate application over time")

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| 2020 | 13,868 | 0.114 | — | — | eia |
| 2021 | 13,882 | 0.118 | — | — | eia |
| 2022 | 14,897 | 0.133 | — | — | eia |
| 2023 | 15,772 | 0.115 | — | — | eia |
| 2024 | 15,395 | 0.131 | 0.034 | +283.9% | eia |
| 2025 | 16,313 | 0.167 | — | — | eia |
| 2026 | 5,011 | 0.070 | — | — | eia |

## Published anchors

- **TSO annual curtailment (latest published):** ISO-NE 2024 renewable dispatch-down ~0.034 TWh (ISO-NE IMM 2024 Annual Markets Report). 93% concentrated in Maine/Vermont congestion pocket.
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** ISO-NE Internal Market Monitor 2024 Annual Markets Report

## Discrepancy analysis

<!-- BEGIN MANUAL -->
The old rates were too high. Until 24 December 2026 the loader took 3% of wind and 2% of solar, and this archive still does. The market monitor counts the whole region and every reason ([2025 Annual Markets Report](https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf), pages 75 and 76). From 2021 to 2025 about 79% of the volume came from transmission limits, 8% from negative prices and 13% from offers above the price.

| Year | Wind, GWh | Solar, GWh | This archive, GWh |
|---|---|---|---|
| 2021 | 79 | — | 118 |
| 2022 | 56 | — | 133 |
| 2023 | 44 | 1 | 115 |
| 2024 | 28 | 4 | 131 |
| 2025 | 94 | 19 | 167 |

The live loader now takes the monitor's volumes for 2025 over EIA-930 output: 2.1% of wind (94 of 4,531 GWh) and 1.2% of solar (19 of 1,577). The monitor covers the plants that take "do-not-exceed" dispatch, solar only since December 2023. It also counts 3 to 5 GWh of hydro a year, which has no region.
<!-- END MANUAL -->

## Known limitations

*   **One rate all year**: The volume moves a lot from year to year: 28 GWh of wind in 2024, 94 in 2025.
*   **Upstream Data Evolution**: While our backfill avoids EIA definitional shifts pre-2020, ongoing changes in EIA reporting methodologies or API structures could introduce future interpretation challenges.
*   **Cross-cutting Limitations**: General limitations affecting all backfilled regions, such as reporting-latency holes in upstream feeds, are detailed in `docs/methodology/historical-backfill.md` §"Known limitations".

## Links

- Loader source: [`iso-ne.json.ts`](../../src/data/iso-ne.json.ts)
- Backfill archive: `data/historical/backfill/*_iso-ne_*.parquet` (7 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
