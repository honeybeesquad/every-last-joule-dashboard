# Validation — Luxembourg Solar (`luxembourg-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `luxembourg-solar`
- **Country:** LUX
- **Tier:** estimated
- **Kind:** solar
- **Source:** ENTSO-E: the solar output that the grid operator Creos reports. Waste unpublished.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the solar output that the grid operator Creos reports to ENTSO-E (B16): 7.0 GWh in the 30 days to 24 December 2026.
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
Nobody publishes how much solar is cut in Luxembourg, as far as we could find. We looked in December 2026, also in the reports of ACER, the agency of the EU's energy regulators, and of Montel, which counts cuts at negative prices. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

Some is probably lost: Luxembourg has one price with Germany, and it was negative in 573 hours of 2025 and in 462 from January to October 2026.

Until 2026-12-25 the row was the output × 2%, a rate without a source: 0.14 GWh in those 30 days.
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
