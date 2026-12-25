# Validation — United States Hydro (`us-hydro`)

Last updated: 2026-12-25 · Sprint: Output without a region · Paper section: Technical Validation §4.2

## Source

- **Region id:** `us-hydro`
- **Country:** USA
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Our World in Data (Ember, Energy Institute): the country's yearly output. Waste unpublished.
- **Source URL:** [https://ourworldindata.org/grapher/electricity-prod-source-stacked](https://ourworldindata.org/grapher/electricity-prod-source-stacked)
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

New on 2026-12-25. The fleet made 237.04 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data) and had no row until then.

## Known limitations

- No figure for spilled water is collected, so the waste is marked unpublished, not zero. One was looked for in December 2026 and not found: see [`docs/data-source-log.md`](../data-source-log.md), "Hydro fleets: where a spill figure was looked for".
- The marker is for the whole country. Its place on the globe: the Grand Coulee dam on the Columbia.
- Only the yearly output is served, no hourly series.
- Water that the law keeps from the turbines, such as the spill for fish on the Columbia and the Snake, would not count as waste.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_us-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
