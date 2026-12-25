# Validation — Iraq (`iraq-mainland`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `iraq-mainland`
- **Country:** IRQ
- **Tier:** estimated
- **Kind:** solar
- **Source:** No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.1 TWh/yr. That figure had no source, so it was dropped.
- **Source URL:** [https://moelc.gov.iq/](https://moelc.gov.iq/)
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

Until 2026-12-25 the row served about 0.1 TWh a year, 8.2 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. The source line above says why it was dropped.

The electricity ministry's public pages (`moelc.gov.iq`) have no curtailment figures.

## Known limitations

- No published volume of curtailment is known. None was looked for in particular (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"). So the waste is marked unpublished, not zero.
- The row is a part of a country, and the output table has whole countries only, so it shows no output.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_iraq-mainland_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
