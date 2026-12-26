# Validation — Sweden South Solar (`sweden-south-solar`)

Last updated: 2026-12-26 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `sweden-south-solar`
- **Country:** SWE
- **Tier:** estimated
- **Kind:** solar
- **Source:** ENTSO-E: the solar output of the price area SE4. Waste unpublished.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the solar output that the grid operator Svenska kraftnät reports to ENTSO-E (B16) for the price area SE4 (`10Y1001A1001A47J`): 4.5 GWh in the 30 days to 25 December 2026.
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
Nobody publishes how much solar Sweden loses, as far as we could find. [A degree project with the grid operator](https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf) counts the wind that was lost in 2025, and no solar. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

Some is probably lost: the day-ahead price in SE4 was under 3 EUR/MWh in 920 hours of 2025, by the same study.

Until 2026-12-26 the row was the output × 7%, a rate without a source: 0.3 GWh in those 30 days.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The output is only what the grid operator reports to ENTSO-E. It was not checked against another source.
- ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build and is marked as cached or degraded.
<!-- END MANUAL -->

## Links

- Loader source: [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
