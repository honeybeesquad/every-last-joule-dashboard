# Validation — Lithuania Wind (`lithuania-wind`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `lithuania-wind`
- **Country:** LTU
- **Tier:** estimated
- **Kind:** wind
- **Source:** ENTSO-E: the wind output that the grid operator Litgrid reports. Waste unpublished: the zeros that the site once gave for it were unverified.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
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

The output comes hour by hour from ENTSO-E's table of actual output by type (A75). No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-26 this row had no output. ENTSO-E was asked for the area `10YLT-1001A00070`, which does not exist, and answers such a code as it does an area without data. The code is `10YLT-1001A0008Q`.

## Known limitations

- The figures in ENTSO-E are as the grid operator reports them, and small plants may be missing.

## Links

- Backfill archive: `data/historical/backfill/*_lithuania-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
