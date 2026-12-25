# Validation — Pakistan Solar (`pakistan-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pakistan-solar`
- **Country:** PAK
- **Tier:** estimated
- **Kind:** solar
- **Source:** No curtailment series collected; grid present, waste unpublished. The regulator (NEPRA) counts the wind output that the grid could not take, but gives no figure for solar. The former 0.134 TWh/yr was an assumed tenth of the total, so it was dropped in December 2026.
- **Source URL:** [https://nepra.org.pk/M&E/PER/Generation/2026/PER%20GENERATION%20FY%202024-25.pdf](https://nepra.org.pk/M&E/PER/Generation/2026/PER%20GENERATION%20FY%202024-25.pdf)
- **Loader:** _(unpublished grid marker — see `src/lib/tso-grid-markers.ts`)_
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — nothing is estimated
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

Until 2026-12-25 the row served about 0.134 TWh a year, 11 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. The source line above says why it was dropped.

The country's solar output was 19.83 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 0.7% of it.

## Known limitations

- No published volume of curtailment was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_pakistan-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
