# Validation — Northern Mariana Islands (`northern-mariana-islands`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `northern-mariana-islands`
- **Country:** MNP
- **Tier:** estimated
- **Kind:** solar
- **Source:** United Nations, Energy Statistics Yearbook 2023: solar output, an estimate. The EIA counted 5 MW of panels on roofs in that year. No figure for curtailed solar is collected, so the waste is unpublished.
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

The row shows 5 GWh of solar in 2023, an estimate of the United Nations' [energy statistics yearbook](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf) (table 33, p. 478). The EIA counted 5 MW of solar panels on roofs in that year ([territory overview](https://www.eia.gov/state/text/CQ_overview.html)). Ember's table has no figure.

No figure for lost output is collected here either, so do not read the zeros as a finding.

## Known limitations

- No figure for curtailed solar is collected, so the waste is marked unpublished, not zero.
- The output is the yearbook's estimate, not a count.
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_northern-mariana-islands_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
