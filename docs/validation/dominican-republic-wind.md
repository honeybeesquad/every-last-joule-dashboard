# Validation — Dominican Republic Wind (`dominican-republic-wind`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `dominican-republic-wind`
- **Country:** DOM
- **Tier:** estimated
- **Kind:** wind
- **Source:** Ember, yearly electricity data: the country's yearly output. The grid operator (OC) does not split its figures by fuel, so the wind output that is lost is counted in the row Dominican Republic. Waste unpublished for wind alone.
- **Source URL:** [https://ember-energy.org/data/yearly-electricity-data/](https://ember-energy.org/data/yearly-electricity-data/)
- **Loader:** [`dominican-republic.json.ts`](../../src/data/dominican-republic.json.ts)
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

The row shows the country's wind output of a year, 1.43 TWh in 2025, from the [table of yearly outputs](../../data/national-generation.json) (Ember). No figure for lost output is collected here, so do not read the zero `profile` as a finding.

The grid operator (OC) gives one figure for the lost output of wind and solar. It is on [dominican-republic](./dominican-republic.md).

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- No figure for the lost wind output alone was found.

## Links

- Backfill archive: `data/historical/backfill/*_dominican-republic-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
