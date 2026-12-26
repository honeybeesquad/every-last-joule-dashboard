# Validation — Timor-Leste (`east-timor`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `east-timor`
- **Country:** TLS
- **Tier:** estimated
- **Kind:** solar
- **Source:** No output to show: IRENA has none for its solar panels since 2020. No figure for curtailed solar is collected, so the waste is unpublished. Its former 0.02 TWh/yr anchor (IRENA Timor-Leste 2024) cited no curtailment figure, so it was dropped in December 2026.
- **Source URL:** [https://www.irena.org/Data/Downloads/IRENASTAT](https://www.irena.org/Data/Downloads/IRENASTAT)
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

The row shows no output. IRENA's table of output has no figure for the country's solar panels since 2020.

No figure for lost output is collected here either, so do not read the zeros as a finding.

The row shows no output. IRENA's table of output has no figure for the country's solar panels since 2020.

No figure for lost output is collected here either, so do not read the zeros as a finding.

Until 2026-12-25 the row served about 0.02 TWh a year, 1.6 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

The [table of yearly outputs](../../data/national-generation.json) has no figure for the country.

## Known limitations

- Neither an output nor a loss is known, so the row is only a place on the map.

## Links

- Backfill archive: `data/historical/backfill/*_east-timor_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
