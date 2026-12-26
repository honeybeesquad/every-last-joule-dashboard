# Validation — Cyprus (`cyprus`)

Last updated: 2026-12-26 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `cyprus`
- **Country:** CYP
- **Tier:** live
- **Kind:** solar
- **Source:** EAC, distribution system operator: energy cut each day at the plants on its grid, mostly solar, and at rooftop systems (monthly reports)
- **Source URL:** [https://www.eac.com.cy/EL/RegulatedActivities/Distribution/DistributionSystemOperation/Pages/res-e_curtailments.aspx](https://www.eac.com.cy/EL/RegulatedActivities/Distribution/DistributionSystemOperation/Pages/res-e_curtailments.aspx)
- **Loader:** [`cyprus-curtailment.json.ts`](../../src/data/cyprus-curtailment.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Energy:** the report for a month has a block for every day with a cut, with the energy that the plants lost: the output expected of them less what their meters showed, in 15-minute steps ([method](https://www.eac.com.cy/app/uploads/2026/05/Annex_A_Curtailment_Calculation_Methodology.pdf)).
- **Rooftop systems:** on most days the operator also switches off small solar systems by remote control (RIPPLE and IoT), one area after the other. The block has the operator's estimate of their energy, and the row adds it: 7.6 GWh in November 2026 beside the 26.9 GWh of the metered plants.
- **Hours:** between the start and the end of a cut, a day's energy follows the height of the sun. The plants' hours are in the title of the day's chart. The rooftop systems have hours of their own, which often run from before sunrise until after sunset.
- **Window:** the last 30 days of the month that the newest report covers. A day without a block had no cut and counts as zero. The report for a month comes out in the first two weeks of the next, so the newest day is one to seven weeks old.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Cyprus"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** 167 GWh in 2024 (CyprusGrid) and 307 GWh in 2025 (EAC, the sum of 356 daily reports)
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Cyprus Mail: 306 GWh in 2025, an industry estimate from published figures

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The operator counts the output that plants lost on its orders |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in MWh |
| 3 | Instruction percentage without a generation denominator | no | No rate is used. The percentage that a report prints only serves to find the lost energy among the day's amounts |
| 4 | Blank or dash treated as zero | no | A day without a block had no cut. A block that cannot be read stops the loader, and the last good copy is served |
| 5 | Modelled fallback labelled as verified measurement | no | There is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

For the metered plants, the eleven reports for January to November 2026 add up to 345 GWh. The ones for January to May have 163.8 GWh, and [CyprusGrid](https://cybermediacreations.com/cyprus-curtails-65-of-solar-generation-in-january-may-2026/) has about 162 GWh for the same months. June's says that its figures can be incomplete, because the operator was changing its system. The reports for 2025 add up to 306.9 GWh ([the days](../research/2026-12-26-cyprus-curtailment-days-2025.csv)), and an industry estimate has 306. The figure for 2024 and that estimate are from [Balkan Green Energy News](https://balkangreenenergynews.com/cyprus-curtails-as-much-renewable-electricity-in-first-half-of-2025-as-whole-last-year/) and the [Cyprus Mail](https://cyprus-mail.com/2026/03/19/why-cyprus-wastes-nearly-half-its-solar-energy-and-what-battery-storage-could-fix).

**The rooftop systems are counted since 2026-12-26.** The metered plants' figures cannot hold them: the output that a report expects on a day (1,745 MWh on 8 November 2026) is that of some 450 MW of solar parks. Three figures agree on the size. The transmission operator puts all of Cyprus's curtailment in 2025 at [395 GWh](https://en.sigmalive.com/imported-oil-and-grid-limits-drive-energy-crisis/). The metered plants' 307 and the 9.5 of the [wind farms on its grid](./cyprus-wind.md) leave 79 GWh, a quarter of the plants' loss. [CyprusGrid](https://www.energymag.gr/energeia/ape/116215_oi-perikopes-stis-kypriakes-ape-xeperasan-kai-tin-ellada-o-prokopioy-cyprusgrid) says that household systems lost 10% of their output in 2025. In the reports of May and November 2026 the rooftop systems come to 29% and 28% of the plants' loss.

Until 2026-12-25 the row was ENTSO-E's solar output, scaled to an assumed 0.15 TWh a year. That gave 12.3 GWh per 30 days in December 2026, where the operator has 34.5 GWh for November.

## Known limitations

- Cuts at plants on the transmission grid are not in the reports. [`cyprus-wind`](./cyprus-wind.md) has a yearly figure for them.
- The energy is the operator's estimate of what each plant would have produced, less what its meter showed.
- The hours within a day are an estimate, because a report gives one amount for the whole cut.
- The rooftop systems have no meter that shows the loss, and the reports do not say how their energy is estimated. The operator's [method](https://www.eac.com.cy/app/uploads/2026/05/Annex_A_Curtailment_Calculation_Methodology.pdf) covers the metered plants.
- **`tsoc.org.cy`, the transmission operator's site, is not machine-reachable.** It answers 403 to any client that is not a browser, and its wind and solar page has only the current day. See the source log.

## Links

- Loader source: [`cyprus-curtailment.json.ts`](../../src/data/cyprus-curtailment.json.ts)
- Backfill archive: `data/historical/backfill/*_cyprus_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
