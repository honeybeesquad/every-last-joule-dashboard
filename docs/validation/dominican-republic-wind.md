# Validation — Dominican Republic Wind (`dominican-republic-wind`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `dominican-republic-wind`
- **Country:** DOM
- **Tier:** estimated
- **Kind:** wind
- **Source:** OC does not split its figures by fuel. The wind output that is lost is counted in dominican-republic. Waste unpublished for wind alone.
- **Source URL:** [https://www.oc.org.do/](https://www.oc.org.do/)
- **Loader:** [`dominican-republic.json.ts`](../../src/data/dominican-republic.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — nothing is estimated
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

OC gives one figure for wind and solar. It is on [dominican-republic](./dominican-republic.md).

## Known limitations

- No figure for wind alone was found.

## Links

- Loader source: [`dominican-republic.json.ts`](../../src/data/dominican-republic.json.ts)
- Backfill archive: `data/historical/backfill/*_dominican-republic-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
