# Validation — Ontario Solar (`ontario-solar`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ontario-solar`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** solar
- **Source:** IESO hourly solar output × 2%. The share is assumed, not published.
- **Source URL:** [https://reports-public.ieso.ca/public/GenOutputCapability/](https://reports-public.ieso.ca/public/GenOutputCapability/)
- **Loader:** [`ontario.json.ts`](../../src/data/ontario.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** nowhere: the rate is assumed
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

No solar-only backfill is archived, and no published volume is there to compare with.

## Known limitations

- The rate is assumed: no document has it, and the operator, IESO, publishes no figure for what it cuts.
- The hours follow the output. Cuts come when the province has more power than it can use, and not in step with it.

## Links

- Loader source: [`ontario.json.ts`](../../src/data/ontario.json.ts)
- Backfill archive: `data/historical/backfill/*_ontario-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
