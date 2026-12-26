# Validation — Ontario Solar (`ontario-solar`)

Last updated: 2026-12-26 · Sprint: rates without a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ontario-solar`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** solar
- **Source:** IESO: hourly output of the solar plants of 20 MW or more. Waste unpublished.
- **Source URL:** [https://reports-public.ieso.ca/public/GenOutputCapability/](https://reports-public.ieso.ca/public/GenOutputCapability/)
- **Loader:** [`ontario-output.json.ts`](../../src/data/ontario-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the hourly output of seven plants, about 20 GWh in the 30 days to 25 December 2026.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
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

<!-- BEGIN MANUAL -->
No count of solar that Ontario's grid operator turns down was found. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

Until 2026-12-26 the row was the output × 2%, a share without a source: 0.4 GWh in those 30 days.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Most of Ontario's solar is on roofs and on the distribution grids, and not in the report.
- The report's forecast follows the output by an hour, so it does not show what a plant could have made.
<!-- END MANUAL -->

## Links

- Loader source: [`ontario-output.json.ts`](../../src/data/ontario-output.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
