# Validation — Iraq (`iraq-mainland`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `iraq-mainland`
- **Country:** IRQ
- **Tier:** estimated
- **Kind:** solar
- **Source:** No output to show: Ember's 0.61 TWh of solar for Iraq in 2024 is not divided between the federal grid and Kurdistan's. No figure for curtailed solar is collected, so the waste is unpublished. Until December 2026 the site showed about 0.1 TWh a year here. That figure had no source, so it was dropped.
- **Source URL:** [https://moelc.gov.iq/](https://moelc.gov.iq/)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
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

The row shows no output. Iraq's solar output was 0.61 TWh in 2024 ([table of yearly outputs](../../data/national-generation.json), Ember). It is not divided between the federal grid and Kurdistan's, so neither row shows it.

No figure for lost output is collected here either, so do not read the zeros as a finding.

The row shows no output. Iraq's solar output was 0.61 TWh in 2024 ([table of yearly outputs](../../data/national-generation.json), Ember). It is not divided between the federal grid and Kurdistan's, so neither row shows it.

No figure for lost output is collected here either, so do not read the zeros as a finding.

Until 2026-12-25 the row served about 0.1 TWh a year, 8.2 GWh in the last 30 days before the change. Its loader read no data and served a typical shape. The source line above says why it was dropped.

The electricity ministry's public pages (`moelc.gov.iq`) have no curtailment figures.

## Known limitations

- Neither an output nor a loss is known, so the row is only a place on the map.

## Links

- Backfill archive: `data/historical/backfill/*_iraq-mainland_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
