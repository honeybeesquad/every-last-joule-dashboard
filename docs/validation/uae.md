# Validation — UAE (`uae`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `uae`
- **Country:** ARE
- **Tier:** estimated
- **Kind:** solar
- **Source:** No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.3 TWh/yr. It named the statistical report of EWEC, the state's power buyer. The edition for 2025 gives the solar output but no curtailment, so the figure was dropped.
- **Source URL:** [https://ewec.ae/uploads/mediakit/0.20050600%201790682381/Statistical%20Report%202025.pdf](https://ewec.ae/uploads/mediakit/0.20050600%201790682381/Statistical%20Report%202025.pdf)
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

Until 2026-12-25 the row served about 0.3 TWh a year, 25 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. The source line above says why it was dropped.

The country's solar output was 15.21 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 2% of it.

The utilities DEWA and EWEC publish capacity and output each year, but no curtailment.

## Known limitations

- No published volume of curtailment was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_uae_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
