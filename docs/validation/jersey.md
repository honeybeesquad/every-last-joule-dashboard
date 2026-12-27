# Validation — Jersey (`jersey`)

Last updated: 2026-12-27 · Sprint: Small territories without a row · Paper section: Technical Validation §4.2

## Source

- **Region id:** `jersey`
- **Country:** JEY
- **Tier:** estimated
- **Kind:** solar
- **Source:** Jersey Electricity, annual report 2026: output of its own solar farms. Waste unpublished.
- **Source URL:** [https://www.jec.co.uk/media/wotpr4n4/je-annual-report-2026.pdf](https://www.jec.co.uk/media/wotpr4n4/je-annual-report-2026.pdf)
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

New on 2026-12-27. Ember's yearly data, which decides which country gets a row, leaves the territory out. Jersey Electricity's own solar farms made 9.7 GWh in the year to September 2026, and 5.8 the year before ([annual report 2026](https://www.jec.co.uk/media/wotpr4n4/je-annual-report-2026.pdf), p. 43). The row says 2025, the year in which these twelve months begin.

## Known limitations

- No figure for curtailed solar is collected, so the waste is marked unpublished, not zero.
- Panels of other owners are not counted.
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_jersey_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
