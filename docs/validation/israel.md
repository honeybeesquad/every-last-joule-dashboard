# Validation — Israel (`israel`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `israel`
- **Country:** ISR
- **Tier:** estimated
- **Kind:** solar
- **Source:** Ember, yearly electricity data: the country's yearly output. The grid operator (Noga) shows its output in a chart behind a check for robots. No figure for curtailed solar was found. Waste unpublished.
- **Source URL:** [https://ember-energy.org/data/yearly-electricity-data/](https://ember-energy.org/data/yearly-electricity-data/)
- **Loader:** [`israel.json.ts`](../../src/data/israel.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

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

The row shows the country's solar output of a year, 13.3 TWh in 2025, from the [table of yearly outputs](../../data/national-generation.json) (Ember). No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-27 this page named about 0.2 TWh of curtailed solar output for 2024, without a document behind it. None was found in December 2026.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.

## Links

- Backfill archive: `data/historical/backfill/*_israel_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
