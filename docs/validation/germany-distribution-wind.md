# Validation — Germany Distribution Grids Wind (`germany-distribution-wind`)

Last updated: 2026-12-25 · Sprint: Germany's distribution grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `germany-distribution-wind`
- **Country:** DEU
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** SMARD hourly onshore wind output × the share turned down for limits in the distribution grids in the same quarter of the latest year with figures (Bundesnetzagentur); the hours are an estimate
- **Source URL:** [https://www.smard.de/page/home/topic-article/444/221652/volumen-gesunken-kosten-leicht-gestiegen](https://www.smard.de/page/home/topic-article/444/221652/volumen-gesunken-kosten-leicht-gestiegen)
- **Loader:** [`germany-distribution.json.ts`](../../src/data/germany-distribution.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Output:** Germany's hourly onshore wind output from SMARD, the regulator's site, for the 30 days up to yesterday.
- **Share cut:** the regulator's volume of renewable output turned down for limits in the distribution grids in the same quarter of the latest year with figures, over the output of that quarter: 1.7, 1.6, 1.6 and 1.8% for the first to the fourth quarter. The table with every figure and its link is under "Germany" in [`docs/data-source-log.md`](../data-source-log.md).
- **Wind or solar:** the regulator divided this volume by fuel once, for the second quarter of 2025. The other quarters take the same proportions, scaled to their own volume.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Germany"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Bundesnetzagentur, July 2025 to June 2026: 3.6 TWh for limits in the distribution grids, 1.9 TWh of it onshore wind by the division above
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The regulator counts output turned down on the grid companies' orders |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, from the regulator |
| 3 | Instruction percentage without a generation denominator | no | The share is GWh cut over TWh of output, both from the regulator and for the same quarter |
| 4 | Blank or dash treated as zero | no | An hour that SMARD has no value for is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If SMARD fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

The operators' file that the eight other German regions use has no row for these cuts. In 2023 it held 6,062 GWh of renewable cuts, by the count in a [study of redispatch power](https://arxiv.org/pdf/2508.06500), where the regulator counted 10,479 GWh for all grids, 38 to 44% of it for the distribution grids.

## Known limitations

- The hours are an estimate: each hour of output loses the same share. Real cuts come at the peaks, so windy hours should show more and calm ones none.
- The share is that of a year ago. From July 2025 to March 2026 the volume of each quarter was 46 to 67% above the year before, so the row is more likely too low than too high.
- The row covers all of Germany. Its marker stands where the regulator found much of the volume: Brandenburg had 167 of the 1,121 GWh in the second quarter of 2025, the most after Bavaria.

## Links

- Loader source: [`germany-distribution.json.ts`](../../src/data/germany-distribution.json.ts)
- Backfill archive: `data/historical/backfill/*_germany-distribution-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
