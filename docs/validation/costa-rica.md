# Validation — Costa Rica (`costa-rica`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `costa-rica`
- **Country:** CRI
- **Tier:** estimated
- **Kind:** hydro
- **Source:** No spill series collected; grid present, waste unpublished. The regional energy organisation (OLACDE, June 2025, p. 3) speaks of up to 800 GWh of spill in earlier years, but names no year. Its former 0.3 TWh/yr anchor (IRENA Costa Rica 2024) cited no spill figure, so it was dropped in December 2026.
- **Source URL:** [https://www.olacde.org/wp-content/uploads/2025/06/Vertimientos-de-energia-renovable-OLADE_Jun20.pdf](https://www.olacde.org/wp-content/uploads/2025/06/Vertimientos-de-energia-renovable-OLADE_Jun20.pdf)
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

Until 2026-12-25 the row served about 0.3 TWh a year, 25 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

The country's hydro output was 8 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 4% of it.

## Known limitations

- No published volume of spill was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_costa-rica_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
