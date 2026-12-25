# Validation — Hungary Wind (`hungary-wind`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `hungary-wind`
- **Country:** HUN
- **Tier:** estimated
- **Kind:** wind
- **Source:** ENTSO-E: the wind output that the grid operator MAVIR reports. Waste unpublished.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the wind output that the grid operator MAVIR reports to ENTSO-E (B19): 50 GWh in the 30 days to 24 December 2026.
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
Nobody publishes how much wind is cut in Hungary, as far as we could find. Montel counts [54 GWh](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf) of offers below zero that did not sell in 2025. They are in [`hungary-solar`](hungary-solar.md), because no such hour was at night. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

Some is probably lost: the day-ahead price was zero or below in 344 hours of 2025 and in 262 from January to November 2026.

Until 2026-12-25 the row was the output × 1%, a rate without a source: 0.50 GWh in those 30 days.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The fleet is small, about 330 MW, because Hungary stopped giving permits for wind farms in 2016.
- The output is only what the grid operator reports to ENTSO-E. It was not checked against another source.
- ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build and is marked as cached or degraded.
<!-- END MANUAL -->

## Links

- Loader source: [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
