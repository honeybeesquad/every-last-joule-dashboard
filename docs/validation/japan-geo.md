# Validation — Japan Geothermal (`japan-geo`)

Last updated: 2026-12-25 · Sprint: Output without a region · Paper section: Technical Validation §4.2

## Source

- **Region id:** `japan-geo`
- **Country:** JPN
- **Tier:** estimated
- **Kind:** geo
- **Source:** Ministry of Economy, Trade and Industry (METI), energy supply and demand in fiscal 2024: the country's yearly output. Waste unpublished.
- **Source URL:** [https://www.meti.go.jp/press/2026/04/20260414001/20260414001-1.pdf](https://www.meti.go.jp/press/2026/04/20260414001/20260414001-1.pdf)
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

New on 2026-12-25. The fleet made 3.9 TWh in 2024 (the source above) and had no row until then.

## Known limitations

- No figure for vented steam is collected, so the waste is marked unpublished, not zero.
- The marker is for the whole country. Its place on the globe: Hatchobaru on Kyushu.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_japan-geo_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
