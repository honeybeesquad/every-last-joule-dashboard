# Validation — Cuba (`cuba`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `cuba`
- **Country:** CUB
- **Tier:** estimated
- **Kind:** mixed
- **Source:** No curtailment series collected; grid present, waste unpublished. The energy minister said in May 2026 that solar parks have to be limited, but gave no volume. Its former 0.1 TWh/yr anchor (UNE and Ember, 2024) cited no curtailment figure, so it was dropped in December 2026. The output shown is solar, wind and hydro together.
- **Source URL:** [https://www.cubanet.org/ministro-admite-que-cuba-no-puede-aprovechar-plenamente-la-energia-de-sus-parques-solares/](https://www.cubanet.org/ministro-admite-que-cuba-no-puede-aprovechar-plenamente-la-energia-de-sus-parques-solares/)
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

Until 2026-12-25 the row served about 0.1 TWh a year, 8.2 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

The country's solar, wind and hydro output was 0.43 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 23% of it.

## Known limitations

- No published volume of curtailment was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_cuba_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
