# Validation — Dominion Energy South Carolina Wind (`sceg-wind`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `sceg-wind`
- **Country:** USA
- **Tier:** estimated
- **Kind:** wind
- **Source:** This grid has no wind farm of 1 MW or more in the EIA's list of power plants of October 2026 (Form EIA-860M). So there is no wind output, and none to curtail.
- **Source URL:** [https://www.eia.gov/electricity/data/eia860m/](https://www.eia.gov/electricity/data/eia860m/)
- **Loader:** [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished, as on every row without a figure. The grid has no wind farm of 1 MW or more, so there is no wind output to lose.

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

The EIA's list of power plants of October 2026 ([Form EIA-860M](https://www.eia.gov/electricity/data/eia860m/)) has no wind farm of 1 MW or more on this grid. The EIA's hourly feed (Form EIA-930) has no wind for it either: every hour from July 2024 to 7 December 2026 is zero or empty.

## Known limitations

- Turbines under 1 MW are not in the EIA's list.

## Links

- Backfill archive: `data/historical/backfill/*_sceg-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
