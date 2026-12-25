# Validation — New Zealand Hydro (`new-zealand-hydro`)

Last updated: 2026-12-25 · Sprint: every figure has a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `new-zealand-hydro`
- **Country:** NZL
- **Tier:** anchored
- **Kind:** hydro
- **Source:** Energy Link, Hydro Watch (weekly report): water spilled past the stations on the Waitaki, the Clutha and at Takapō and Manapōuri, as far as their turbines had room for it
- **Source URL:** [https://energylink-nz.s3.ap-southeast-2.amazonaws.com/public/Uploads/HydroWatch/2026-12-17_HydroWatch_Weekly.pdf](https://energylink-nz.s3.ap-southeast-2.amazonaws.com/public/Uploads/HydroWatch/2026-12-17_HydroWatch_Weekly.pdf)
- **Loader:** [`new-zealand-hydro-spill.json.ts`](../../src/data/new-zealand-hydro-spill.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Spill:** the week's average in cumecs (cubic metres a second) at Lake Takapō, Lake Pūkaki, on the Clutha and at the Māraroa Weir below Lake Manapōuri.
- **Energy:** the spill × the MW that a cumec makes in the stations it misses, from a [University of Auckland paper](https://www.epoc.org.nz/papers/EMBEROnlineCompanion.pdf) (tables 6 and 7).
- **What is counted:** the spill up to the stations' capacity less their average output in the week, which is in the same report. The rest is water that the turbines could not have used. The record's note has the sum with it.
- **Lake Pūkaki:** its water only misses Ōhau A, B and C (688 MW), and the report's output has Benmore, Aviemore and Waitaki too. Those three get the spilled water as well, so their part of the output is worked out from the MW per cumec, and the rest is Ōhau's. The [data source log](../data-source-log.md) has the sum.
- **No share of output is shown.** In a flood the loss is capacity less output, so a share would only repeat the output.
- **Window:** the 30 days up to the newest report, from five reports. Each week's average holds for all of its hours.
- **Why T2:** the reports are current, but they are a consultancy's weekly averages and not the operators' own record, and the energy comes from a paper's factors.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume of water, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "New Zealand's hydro spill"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Meridian puts the average spill of a year at about 800 GWh on the Waitaki and at Manapōuri together, all water counted ([August 2026, slide 11](https://www.meridianenergy.co.nz/public/Investors/Reports-and-presentations/Annual-results-and-reports/2026/Transcript-Annual-Results-2026.pdf))

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The report has spill as its own figure |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The energy comes from the water. Capacity only sets the most that is counted |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used. The output of the same stations is in the same report |
| 4 | Blank or dash treated as zero | no | The report says in words when a river did not spill. A river without its sentence stops the loader |
| 5 | Modelled fallback labelled as verified measurement | no | There is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

All 64 reports from 2 October 2025 to 17 December 2026 were read. In the 52 weeks to 1 October 2026 the water spilled would have made 4,052 GWh, and the turbines had room for 2,094. It was a wet year: Meridian had its highest inflows [since 1998](https://www.meridianenergy.co.nz/news-and-events/meridian-energy-monthly-operating-report-for-june-2026).

- Pūkaki's spill from December 2025 to February 2026 comes to 522 GWh. [Meridian's results](https://www.meridianenergy.co.nz/public/Investors/Reports-and-presentations/Interim-results-and-reports/2026/Transcript-of-interim-results-announcement-25-Feb-2026.pdf) have 521 GWh for "the most recent spill event", in a passage about that lake (slide 19).
- The stations' output in the reports is within 1% of what Meridian publishes for its own.
- The room at Ōhau can also be worked out from the flow of the Waitaki River, which the reports have. Pūkaki then comes to 502 GWh in those 52 weeks, where the row's method has 479.
- The reports also have the inflow and the storage of the lakes in GWh. At Manapōuri those leave 2,828 GWh for the spill over the 64 weeks. The row's factor gives 2,918.

Until 2026-12-25 the row was the output at nodes with a price of $0 or less. That is power sold for nothing and not spill, and it read zero while the lakes were spilling.

## Known limitations

- **What puts it too high:** turbines that stood still for repairs count as room, and so does room in hours without spill.
- **What puts it too low:** water let out of Lake Takapō also misses the three Ōhau stations, and only Takapō's own two are counted. The output of Ōhau A, B and C is not published. It is worked out without the rivers that join below them, and by the flow of the Waitaki River there was 5% more to count at Lake Pūkaki.
- The Clutha's spill and the flow at the Māraroa Weir are Energy Link's estimates.
- Some of the water at the Māraroa Weir comes from the Mararoa River, which is not let into the lake when it is muddy.
- The North Island is missing. The report has the Waikato's output but no spill there.
- The hours are flat within a week.

## Links

- Loader source: [`new-zealand-hydro-spill.json.ts`](../../src/data/new-zealand-hydro-spill.json.ts)
- Backfill archive: `data/historical/backfill/*_new-zealand-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
