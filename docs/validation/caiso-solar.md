# Validation — California Solar (`caiso-solar`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `caiso-solar`
- **Country:** USA
- **Tier:** live
- **Kind:** solar
- **Source:** CAISO Daily Renewable Report measured curtailment; EIA-930 CISO generation; last measured snapshot served as cached if the report is unavailable
- **Source URL:** [https://www.caiso.com/library/daily-wind-solar-real-time-dispatch-curtailment-reports](https://www.caiso.com/library/daily-wind-solar-real-time-dispatch-curtailment-reports)
- **Loader:** [`caiso.json.ts`](../../src/data/caiso.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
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

_Pending: no backfill parquet yet for this region. Once HB.1 / HB.2 land the per-year totals for this region, this section will summarise the Δ vs TSO/Ember/IRENA and flag any year exceeding ±25%._

## Known limitations

- When the daily reports cannot be read, the site serves the last measured copy as `cached`. Until 2026-12-25 it then served the output that EIA-930 has × an assumed 4.25%, still labelled as measured.
- `docs/data-source-log.md`, "California — CAISO's Daily Renewable Report", has what the count covers.

## Links

- Loader source: [`caiso.json.ts`](../../src/data/caiso.json.ts)
- Backfill archive: `data/historical/backfill/*_caiso-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
