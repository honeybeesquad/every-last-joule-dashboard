# Validation — Moldova Solar (`moldova-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `moldova-solar`
- **Country:** MDA
- **Tier:** estimated
- **Kind:** solar
- **Source:** ENTSO-E: the solar output that the grid operator Moldelectrica reports. Waste unpublished.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the solar output that the grid operator Moldelectrica reports to ENTSO-E (B16): 4.8 GWh in the 30 days to 24 December 2026.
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
Nobody publishes how much solar is cut in Moldova, as far as we could find. [A study of July 2026](https://watchdog.md/wp-content/uploads/2026/07/Studiu-energia-regenerabila.pdf) (section 6.3) says that no statistics exist. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

Little is lost to low prices so far: the day-ahead price was zero or below in 16 hours from January to November 2026, of the 5,113 that are published.

Until 2026-12-25 the row was the output × 2%, a rate without a source: 0.10 GWh in those 30 days.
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
