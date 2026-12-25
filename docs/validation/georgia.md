# Validation — Georgia (`georgia`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `georgia`
- **Country:** GEO
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Galt & Taggart, 20 October 2026: about 0.5 TWh of hydro output not made from May to July 2026, for lack of demand. An estimate for those three months, not measured
- **Source URL:** [https://bm.ge/en/news/power-generation-cuts-cause-major-losses-in-georgia](https://bm.ge/en/news/power-generation-cuts-cause-major-losses-in-georgia)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** about 0.5 TWh of hydro output not made from May to July 2026, because demand was low. That was 6.1% of the renewable output of the first eight months. The estimate is by the investment bank Galt & Taggart, quoted by [BM.ge](https://bm.ge/en/news/power-generation-cuts-cause-major-losses-in-georgia) and [Madloba](https://madloba.info/business-news/energy/galt-taggart-electricity-curtailment-estimate/) in October 2026.
- **Season:** a third of the volume falls in each of the three months. The other nine months read zero.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Georgia: hydro"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Galt & Taggart: about 0.5 TWh of hydro from May to July 2026

## Discrepancy analysis

Until 2026-12-25 the row served 0.2 TWh a year of "mixed" waste, 16 GWh in the last 30 days before the change, in every season. That was an assumed 2% of what the plants in IRENA's capacity statistics could make. The row is hydro now, because the published estimate is for hydro.

## Known limitations

- It is one estimate for one year, by a bank and not by the grid operator (GSE). No count by the operator was found.
- Outside May to July the row reads zero because the estimate names no other months. Smaller losses there are possible.
- The months and hours are even, so the row does not show when the cuts happened.
- Wind and solar are small and not part of the estimate.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_georgia_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
