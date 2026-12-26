# Validation — Kosovo Solar (`kosovo-solar`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `kosovo-solar`
- **Country:** XKX
- **Tier:** estimated
- **Kind:** solar
- **Source:** ENTSO-E: the solar output that the grid operator KOSTT reports, or Ember's for a year while it reports none. Waste unpublished.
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

The site asks ENTSO-E's table of actual output by type (A75) for the hourly output. In December 2026 it had none for the 30 days before. While that is so, the row shows Kosovo's solar output of a year, 24 GWh in 2025, from the [table of yearly outputs](../../data/national-generation.json) (Ember). No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-26 ENTSO-E was asked for the area `10YCS-KOSTT-----B`, which does not exist, and answers such a code as it does an area without data. The code is `10Y1001C--00100H`.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total, until ENTSO-E has the hours.

## Links

- Backfill archive: `data/historical/backfill/*_kosovo-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
