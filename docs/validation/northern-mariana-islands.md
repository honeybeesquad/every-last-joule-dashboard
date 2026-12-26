# Validation — Northern Mariana Islands (`northern-mariana-islands`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `northern-mariana-islands`
- **Country:** MNP
- **Tier:** estimated
- **Kind:** solar
- **Source:** The utility (CUC) publishes yearly reports only. The EIA counted 5 MW of solar panels on roofs in 2023. No figure for their output or for curtailment was found, so the waste is unpublished.
- **Source URL:** [https://www.eia.gov/state/text/CQ_overview.html](https://www.eia.gov/state/text/CQ_overview.html)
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

The row shows no output. The EIA counted 5 MW of solar panels on roofs in 2023 ([territory overview](https://www.eia.gov/state/text/CQ_overview.html)). No figure for their output was found, and Ember's table has none.

No figure for lost output is collected here either, so do not read the zeros as a finding.

## Known limitations

- Neither an output nor a loss is known, so the row is only a place on the map.

## Links

- Backfill archive: `data/historical/backfill/*_northern-mariana-islands_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
