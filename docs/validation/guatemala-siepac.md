# Validation — Central America (SIEPAC) (`guatemala-siepac`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `guatemala-siepac`
- **Country:** GTM
- **Tier:** estimated
- **Kind:** solar
- **Source:** No output to show: this is the line between Central America's grids, which has no plants of its own. No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Central America Interconnect 2024) and guatemala's 0.4 were together more than the 0.28 TWh of solar output that the site's table of that time (Our World in Data) had for Guatemala in 2024, so both were dropped on 2026-09-29.
- **Source URL:** [https://www.enteoperador.org/](https://www.enteoperador.org/)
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

The row shows no output. It stands for the line between the grids of Central America (SIEPAC), which has no plants of its own. The countries have rows of their own.

No figure for lost output is collected here either, so do not read the zeros as a finding.

Until 2026-09-29 the row served 0.1 TWh a year. The source line above says why it was dropped.

## Known limitations

- Neither an output nor a loss is known, so the row is only a place on the map.

## Links

- Backfill archive: `data/historical/backfill/*_guatemala-siepac_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
