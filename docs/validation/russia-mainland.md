# Validation — Russia Hydro (`russia-mainland`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `russia-mainland`
- **Country:** RUS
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

Until 2026-12-25 the row served about 1 TWh a year, 30 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. That figure had no source.

The country's hydro output was 210.54 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 0.5% of it.

The system operator's public pages (`so-ups.ru`) show no spill, and access from abroad has been limited since 2022. Until 2026-12-25 the row was called "Russia (European grid)" and stood near Moscow. The country's whole hydro fleet had no row of its own.

## Known limitations

- No published volume of spill was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- The marker is for the whole country. Its place on the globe: the Krasnoyarsk dam on the Yenisei.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_russia-mainland_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
