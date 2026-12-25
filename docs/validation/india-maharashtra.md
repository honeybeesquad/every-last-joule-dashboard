# Validation — Maharashtra (`india-maharashtra`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `india-maharashtra`
- **Country:** IND
- **Tier:** anchored
- **Kind:** mixed
- **Source:** Grid-India, daily report on renewables: what plants on the state's grid were told to hold back for the limits of the grid in real time, 159 GWh from December 2025 to November 2026 with the days without a report taken to be like the others. Daily totals without hours. Emergency cuts, and cuts at plants with temporary access to the interstate grid, are not in it (see India, other cuts).
- **Source URL:** [https://grid-india.in/](https://grid-india.in/)
- **Loader:** [`india.json.ts`](../../src/data/india.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What is counted:** the row "Maharashtra" in the first table of Grid-India's daily report on renewables, "VRE Curtailment Details due to real time system constraints". It is for plants on the state's own grid. Stations of the interstate grid
  in Maharashtra have lines of their own, and those cuts are on the row [India, other cuts](./india-grid-india.md).
- **GWh by month:** 159 in twelve months, 14 of wind and 145 of solar. 347 of the 365 days have a count, 137 GWh together, and the others are taken to be like those of their month.

| Dec 2025 | Jan 2026 | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 0.3 | 0 | 0 | 1.0 | 3.6 | 0.4 | 48.4 | 22.2 | 6.4 | 0 | 77.1 |

- **Last 30 days:** the count of the 30 days up to the newest report, 3.0 GWh to 21 December 2026. A day without a count is taken to be like the others. Fewer than 15 days with a count are refused.
- **Repeated days:** a report sometimes repeats an earlier day's cuts to the last digit, power and energy alike. Such a day has no count (5 days since January 2025). When the whole table is that of an earlier day, no state has one: eight days since January 2025.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — no rate. The energy is the operator's count. See [`docs/data-source-log.md`](../data-source-log.md), "India"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Grid-India, daily report: 0.16 TWh from December 2025 to November 2026, for the limits of the grid
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** CREA counted 473 GWh of solar and 112 of wind in the first table for April to June 2026, all states and stations together. The daily table has 473.0 and 111.8

<!-- BEGIN MANUAL -->
## Bad-conversions check

See [`docs/methodology/tier-classification-guide.md#bad-conversions-you-must-reject`](../methodology/tier-classification-guide.md#bad-conversions-you-must-reject) for the checklist.

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The table is Grid-India's list of cuts for the limits of the grid, not of deviations from a schedule |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The energy is the report's own column in MU (1 MU = 1 GWh). The power column only serves to check it |
| 3 | Instruction percentage without a generation denominator | no | The report has energy, not percentages |
| 4 | Blank or dash treated as zero | no | A line with 0 MU is a zero. A day without a line, or with a repeated one, has no figure, and the 30 days are scaled up for it |
| 5 | Modelled fallback labelled as verified measurement | no | No estimate stands in for the count: with too few days the row keeps its last record, and the site marks it as stale. The even hours are stated in the note |
<!-- END MANUAL -->
## Discrepancy analysis

Until December 2026 the row took the monthly reports of the state's own dispatch centre (MSLDC): 33.3 GWh in the 15 months that were published between January 2025 and June 2026, or 2.2 GWh for any 30 days. The daily report has 36.7 GWh for the same 15 months, and 12 of them are within 0.1 GWh. They differ in February 2025 (5.8 GWh in the state's report, 1.8 in the daily one), May 2025 (4.1 and 1.5) and October 2025 (12.0 and 22.1). The daily report goes on after June 2026, where the state's reports end: it counts 45 GWh in July 2026 and 59 in November.

## Known limitations

- Emergency cuts (the report's second table) and cuts at plants with temporary access to the interstate grid are not in the row. They are part of [India, other cuts](./india-grid-india.md).
- The report has no hours, so the row is even over the day. Most cuts are of solar and must fall in daylight.
- A report comes out two to four days later, and its files can only be read from India, so a relay there collects them. Not T1.
- The state's output is not shown. The sheets of the Central Electricity Authority end on 15 October 2026, and they hold all plants in the state, not only those on its own grid.
- The state's own reports stay in `data/historical/india-maharashtra-sldc-curtailed-daily.csv` as a check. They have the causes of the cuts, which the daily report has not.

## Links

- Loader source: [`india.json.ts`](../../src/data/india.json.ts)
- Fetch and parse: [`scripts/fetch-nldc-remc-vre.py`](../../scripts/fetch-nldc-remc-vre.py), [`docs/ops/bangalore-nldc-relay.md`](../ops/bangalore-nldc-relay.md)
- Daily table: `data/historical/india-nldc-remc-vre-daily.csv`
- Backfill archive: `data/historical/backfill/*_india-maharashtra_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
