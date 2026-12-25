# Validation — Ecuador (`ecuador`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ecuador`
- **Country:** ECU
- **Tier:** estimated
- **Kind:** hydro
- **Source:** No spill series collected; grid present, waste unpublished. The operator counts the water that it spills, not the energy: 1,645 million m³ at Mazar-Amaluza and 1,213 at Daule Peripa in 2025 (CENACE, yearly report 2025, p. 67). Its former 0.05 TWh/yr anchor (IRENA Ecuador 2024) cited no spill figure, so it was dropped in December 2026.
- **Source URL:** [https://www.cenace.gob.ec/wp-content/uploads/downloads/2026/04/Informe-Anual-2025_Parte-1-1.pdf](https://www.cenace.gob.ec/wp-content/uploads/downloads/2026/04/Informe-Anual-2025_Parte-1-1.pdf)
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

The country's hydro output was 23 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 0.2% of it.

## Known limitations

- No published volume of spill was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_ecuador_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
