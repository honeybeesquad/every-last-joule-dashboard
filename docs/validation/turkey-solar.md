# Validation — Turkey (solar) (`turkey-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `turkey-solar`
- **Country:** TUR
- **Tier:** estimated
- **Kind:** solar
- **Source:** EPIAS Transparency Platform: the solar output of the newest day, about a fifth of what Ember counts for the country. Waste unpublished.
- **Source URL:** [https://seffaflik.epias.com.tr/electricity-service/v1/dashboard/realtime-generation](https://seffaflik.epias.com.tr/electricity-service/v1/dashboard/realtime-generation)
- **Loader:** [`turkey-output.json.ts`](../../src/data/turkey-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the solar output on the public dashboard of the market operator EPIAS, which has the current day only. The row takes the newest reading of each hour, today's or an earlier build's, and multiplies that day by 30: 423 GWh on 25 December 2026.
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
Nobody publishes how much is cut in Türkiye, as far as we could find. We looked in December 2026. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

In November 2026 the dashboard had 0.46 of the 2.18 TWh of solar that Ember counts for the country. Most small solar plants are missing from it.

Until 2026-12-25 the row was the output × 0.8%, a rate made from an assumed 0.5 TWh for 2024. It gave one day, and part of one at that, as the total of 30.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- One day stands for 30, so the output jumps from day to day.
- The dashboard starts the next day before it has the hour from 23:00 in Istanbul: none of the site's builds has ever found it. The row puts that hour halfway between its neighbours.
- An hour fills up while the plants report it. Its first reading can be a third too low, and the next build corrects it.
- A capture every night, or a free account at EPIAS, would give whole days and the past.
<!-- END MANUAL -->

## Links

- Loader source: [`turkey-output.json.ts`](../../src/data/turkey-output.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
