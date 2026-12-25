# Validation — Philippines Solar (`philippines-solar`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `philippines-solar`
- **Country:** PHL
- **Tier:** estimated
- **Kind:** solar
- **Source:** IEMOP WESM RTD SCHED_MW (public ZIP). Generation collected; no available-capacity column so waste unpublished.
- **Source URL:** [https://www.iemop.ph/market-data/rtd-prices-and-schedules/](https://www.iemop.ph/market-data/rtd-prices-and-schedules/)
- **Loader:** [`philippines.json.ts`](../../src/data/philippines.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Live generation does not make waste T1a.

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

- **Only plants with SOL in their name are counted.** The operator's file has no column for the fuel. The row had 773 GWh of output for 30 days on 25 December 2026, where [Ember](https://ember-energy.org/data/monthly-electricity-data/) has 1,652 for the country in November. Plants with other names are missing, and so is what solar plants with batteries send out after dark. No waste figure depends on this.

## Links

- Loader source: [`philippines.json.ts`](../../src/data/philippines.json.ts)
- Backfill archive: `data/historical/backfill/*_philippines-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
