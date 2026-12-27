# Validation — El Paso Electric Wind (`epe-wind`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `epe-wind`
- **Country:** USA
- **Tier:** estimated
- **Kind:** wind
- **Source:** Output of this grid's only wind farm of 1 MW or more, Macho Springs in New Mexico, from the EIA's yearly record of power plants (Form EIA-923). The EIA's hourly feed has no wind for this grid. No figure for curtailed wind is collected, so the waste is unpublished.
- **Source URL:** [https://www.eia.gov/electricity/data/eia923/](https://www.eia.gov/electricity/data/eia923/)
- **Loader:** [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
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

The EIA's list of power plants of October 2026 ([Form EIA-860M](https://www.eia.gov/electricity/data/eia860m/)) has one wind farm of 1 MW or more on this grid, Macho Springs (50.4 MW) in Luna County, New Mexico. It reported 115 GWh for 2025 ([Form EIA-923](https://www.eia.gov/electricity/data/eia923/)), and the row shows that. The EIA's hourly feed (Form EIA-930) has no wind for the grid. The row stands where the farm is.

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- Plants under 1 MW are not in the EIA's list.

## Links

- Backfill archive: `data/historical/backfill/*_epe-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
