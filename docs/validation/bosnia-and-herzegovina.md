# Validation — Bosnia & Herzegovina Hydro (`bosnia-and-herzegovina`)

Last updated: 2026-12-25 · Sprint: Labels that say what is behind a figure · Paper section: Technical Validation §4.2

## Source

- **Region id:** `bosnia-and-herzegovina`
- **Country:** BIH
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

Until 2026-12-25 this row was labelled live, on ENTSO-E's feed, and showed a loss of zero. The loader asked ENTSO-E for nothing: hydro spill had been left out of its method. It is now a marker for the country's hydro fleet, which made 5.5 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data).

## Known limitations

- No figure for spilled water is collected, so the waste is marked unpublished, not zero.
- The marker is for the whole country. Its place on the globe: the Drina at Višegrad.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_bosnia-and-herzegovina_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
