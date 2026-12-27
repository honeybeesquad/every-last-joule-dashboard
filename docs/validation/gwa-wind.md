# Validation — NaturEner Wind (Montana) (`gwa-wind`)

Last updated: 2026-12-27 · Sprint: US output against plant records · Paper section: Technical Validation §4.2

## Source

- **Region id:** `gwa-wind`
- **Country:** USA
- **Tier:** estimated
- **Kind:** wind
- **Source:** EIA-923: what the wind farms Glacier and Rim Rock made in a year. Their hourly figures in EIA-930 (GWA) do not agree with it. Waste unpublished.
- **Source URL:** [https://www.eia.gov/electricity/data/eia923/](https://www.eia.gov/electricity/data/eia923/)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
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

The EIA's hourly feed (Form EIA-930, `GWA`) agreed with the wind farms Glacier 1 and 2 until October 2025, when Rim Rock joined them from a grid of its own (`WWA`). Since then it cannot be right: 85 GWh in August 2026, when the three farms reported 37 (Form EIA-923). For 2025 they reported 0.938 TWh. The row shows that yearly output and not the feed. How the two were compared: [`docs/research/2026-12-27-us-output-against-plant-records.md`](../research/2026-12-27-us-output-against-plant-records.md).

Do not read the zero `profile` as a finding: no figure for lost energy is collected here.

## Known limitations

- The output is of a calendar year, so it has no hours and no 30-day total.

## Links

- Backfill archive: `data/historical/backfill/*_gwa-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
