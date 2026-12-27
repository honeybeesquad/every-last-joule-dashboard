# Validation — Timor-Leste (`east-timor`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `east-timor`
- **Country:** TLS
- **Tier:** estimated
- **Kind:** solar
- **Source:** United Nations, Energy Statistics Yearbook 2023: 2 GWh of hydro and 1 of solar, both estimates. No figure for lost output is collected, so the waste is unpublished. Its former 0.02 TWh/yr anchor (IRENA Timor-Leste 2024) cited no curtailment figure, so it was dropped in December 2026.
- **Source URL:** [https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf)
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

The row shows the output of 2023, 2 GWh of hydro and 1 of solar. Both are estimates of the United Nations' [energy statistics yearbook](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf) (table 33, p. 460). IRENA's table has no figure for the solar panels since 2020.

No figure for lost output is collected here either, so do not read the zeros as a finding.

Until 2026-12-25 the row served about 0.02 TWh a year, 1.6 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

The [table of yearly outputs](../../data/national-generation.json) has no figure for the country.

## Known limitations

- No figure for lost output is collected, so the waste is marked unpublished, not zero.
- The output is the yearbook's estimate, not a count.
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_east-timor_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
