# Validation — North Macedonia Wind (`north-macedonia-wind`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `north-macedonia-wind`
- **Country:** MKD
- **Tier:** estimated
- **Kind:** wind
- **Source:** ENTSO-E: the wind output that the grid operator MEPSO reports. Waste unpublished.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the wind output that the grid operator MEPSO reports to ENTSO-E (B19): 36 GWh in the 30 days to 24 December 2026.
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
Nobody publishes how much wind is cut in North Macedonia, as far as we could find. We looked in December 2026, also in the reports of ACER, the agency of the EU's energy regulators, and of Montel, which counts cuts at negative prices. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

Little can be lost to low prices: the day-ahead price was zero or below in only 4 hours from January 2025 to November 2026.

Until 2026-12-25 the row was the output × 3%, a rate without a source: 1.1 GWh in those 30 days.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- MEPSO reports to ENTSO-E voluntarily, and its reports stop at times. None came in from 4 August 2026 for at least two weeks. By 23 December there were 30 days again.
- The output is only what the grid operator reports to ENTSO-E. It was not checked against another source.
- ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build and is marked as cached or degraded.
<!-- END MANUAL -->

## Links

- Loader source: [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
