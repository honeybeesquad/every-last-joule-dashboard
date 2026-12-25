# Validation — Malaysia (`malaysia`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `malaysia`
- **Country:** MYS
- **Tier:** estimated
- **Kind:** solar
- **Source:** Grid System Operator (GSO): solar output in Peninsular Malaysia, every ten minutes. Waste unpublished: no count of what solar plants are told to turn down was found. The former 0.15 TWh a year, 1% of output, named no document
- **Source URL:** [https://www.gso.org.my/SystemData/CurrentGen.aspx](https://www.gso.org.my/SystemData/CurrentGen.aspx)
- **Loader:** [`malaysia-output.json.ts`](../../src/data/malaysia-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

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
Until 2026-12-25 the row multiplied the output by 1%, which was set to give 0.15 TWh a year. That figure was credited to the energy commission and IRENA, but no document was named. It came to 12 GWh in the last 30 days before the change, from the typical shape that stood in for the feed.

A web search in December 2026 found no count by the grid operator (GSO), the utility (TNB) or the regulator.
<!-- END MANUAL -->

## Known limitations

- No published volume was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero. Do not read its zero `profile` as a finding.
- The grid operator's page has not answered our builds since 24 November 2026, so the row shows the 30 days to that date and reads `degraded`.
- The feed covers Peninsular Malaysia. Sabah and Sarawak have rows of their own, without figures.

## Links

- Loader source: [`malaysia-output.json.ts`](../../src/data/malaysia-output.json.ts)
- Backfill archive: `data/historical/backfill/*_malaysia_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
