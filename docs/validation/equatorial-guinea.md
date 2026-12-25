# Validation — Equatorial Guinea (`equatorial-guinea`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `equatorial-guinea`
- **Country:** GNQ
- **Tier:** estimated
- **Kind:** hydro
- **Source:** No spill series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Equatorial Guinea 2024) cited no spill figure, so it was dropped in December 2026.
- **Source URL:** [https://www.irena.org/Data/Downloads/IRENASTAT](https://www.irena.org/Data/Downloads/IRENASTAT)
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

Until 2026-12-25 the row served about 0.05 TWh a year, 4.1 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

The country's hydro output was 0.4 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 12% of it.

Until then the row was "mixed". It is hydro now, the fuel that the output table has.

## Known limitations

- No published volume of spill is known. None was looked for in particular (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"). So the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_equatorial-guinea_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
