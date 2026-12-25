# Validation — Saudi Arabia (solar) (`saudi-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `saudi-solar`
- **Country:** SAU
- **Tier:** estimated
- **Kind:** solar
- **Source:** No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.8 TWh/yr. It came from a 5.2% curtailment rate that this project's audit of June 2026 traced to solar irradiance (about 5.2 kWh a day per kW), not to curtailment, so it was dropped.
- **Source URL:** [https://www.se.com.sa/](https://www.se.com.sa/)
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

Until 2026-12-25 the row served about 0.8 TWh a year, 66 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. The source line above says why it was dropped.

The country's solar output was 8.23 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 10% of it.

The utility (SEC) and the regulator publish capacity and output each year, but no curtailment. How the rate was traced to solar irradiance is in [`docs/research/2026-06-16-global-tso-audit.md`](../research/2026-06-16-global-tso-audit.md).

## Known limitations

- No published volume of curtailment was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_saudi-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
