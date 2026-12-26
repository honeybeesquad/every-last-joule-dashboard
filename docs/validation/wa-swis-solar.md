# Validation — Western Australia Solar (SWIS) (`wa-swis-solar`)

Last updated: 2026-12-26 · Sprint: rates without a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `wa-swis-solar`
- **Country:** AUS
- **Tier:** estimated
- **Kind:** solar
- **Source:** AEMO, WEM Facility SCADA: solar output every five minutes. Waste unpublished.
- **Source URL:** [https://data.wa.aemo.com.au/](https://data.wa.aemo.com.au/)
- **Loader:** [`wa-swis-output.json.ts`](../../src/data/wa-swis-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the output of the solar farms on the south-western grid every five minutes, about 50 GWh in the 30 days to 23 December 2026. The files come out a day or two later.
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
AEMO publishes no count of what is turned down here. It says that wind farms made 22 MW more in the second quarter of 2025 than a year before "mainly due to less curtailment" ([WA Electricity Consultative Forum, 7 August 2025](https://www.aemo.com.au/-/media/files/stakeholder_consultation/working_groups/wa_meetings/waecf/2025/waecf-meeting-papers-7-august-2025.pdf), slide 31), so there are cuts. The row carries its output and no waste. Do not read its zero `profile` as a finding.

Until 2026-12-26 the row was the output × 8%: 4 GWh in those 30 days. That share was credited to a figure of AEMO's for 2024, about 0.4 TWh lost, and no document with that figure was found.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Solar on roofs, by far the larger part in this state, is not in the feed.
- The farm at Cunderdin has a battery, so the row has a little output at night.
- Idea for a count: AEMO's dispatch files for this market, in the folders beside this feed, have the limits on each farm.
<!-- END MANUAL -->

## Links

- Loader source: [`wa-swis-output.json.ts`](../../src/data/wa-swis-output.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
