# Validation — Gujarat (`india-gujarat`)

Last updated: 2026-12-30 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `india-gujarat`
- **Country:** IND
- **Tier:** anchored
- **Kind:** mixed
- **Source:** Grid-India, daily report on renewables: wind and solar that plants were told to hold back, 2,273 GWh from December 2025 to November 2026, 1,104 for the limits of the grid and 1,169 in emergencies. Days without a report are taken to be like the others. Emergency cuts are counted by grid station, in the state where it stands. Daily totals without hours. Cuts at plants with temporary access to the interstate grid are not in it (see India, other cuts).
- **Source URL:** [https://grid-india.in/](https://grid-india.in/)
- **Loader:** [`india.json.ts`](../../src/data/india.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What is counted:** two tables of Grid-India's daily report on renewables. The first one, "VRE Curtailment Details due to real time system constraints", has a row "Gujarat" for the state. The second one, "Emergency TRAS Down", has the pooling stations of the interstate grid, and those in Gujarat count here: Bachau, Bhuj, Bhuj 2, Gandhar, Jamkhambhalia, Kawas, Khavda, Radhaneshda. A plant over the border can be connected to such a station.
- **GWh by month:** 2,273 in twelve months, 563 of wind and 1,710 of solar. 338 of the 365 days have a count in the first table and 340 in the second. The others are taken to be like those of their month.

| | Dec 2025 | Jan 2026 | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Limits of the grid | 0 | 20.4 | 11.5 | 78.9 | 172 | 124 | 89.7 | 181 | 118 | 182 | 73.4 | 53.7 |
| Emergencies | 0.4 | 4.5 | 8.5 | 81.3 | 123 | 190 | 114 | 181 | 139 | 85.7 | 40.6 | 202 |

- **Last 30 days:** the count of the 30 days up to the newest report, 79.2 GWh to 26 December 2026. A day without a count is taken to be like the others. Fewer than 15 days with a count are refused.
- **Repeated days:** some reports repeat an earlier day's cuts to the last digit. Such a line has no count, and nor has the part of the second table for a whole regional grid. See [`docs/data-source-log.md`](../data-source-log.md), "India".
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — no rate. The energy is the operator's count. See [`docs/data-source-log.md`](../data-source-log.md), "India"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Grid-India, daily report: 2.27 TWh from December 2025 to November 2026
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** CREA counted 473 GWh of solar and 112 of wind in the first table for April to June 2026, and 1,286 and 211 in the second, all states together. Here they are 473.0 and 111.8, and 1,271 and 190, or 1,284 and 212 with the errors of the report

<!-- BEGIN MANUAL -->
## Bad-conversions check

See [`docs/methodology/tier-classification-guide.md#bad-conversions-you-must-reject`](../methodology/tier-classification-guide.md#bad-conversions-you-must-reject) for the checklist.

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The tables are Grid-India's lists of cuts, not of deviations from a schedule |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The energy is the report's own column in MU (1 MU = 1 GWh). The power column only serves to check it: energy that it could not have made in 24 hours is left out, and so is the state on a day when too much is wrong |
| 3 | Instruction percentage without a generation denominator | no | The report has energy, not percentages |
| 4 | Blank or dash treated as zero | no | A line with 0 MU is a zero. A day without a line, or with a repeated one, has no figure, and the 30 days are scaled up for it |
| 5 | Modelled fallback labelled as verified measurement | no | No estimate stands in for the count: with too few days the row keeps its last record, and the site marks it as stale. The even hours are stated in the note |
<!-- END MANUAL -->
## Discrepancy analysis

Until December 2026 the row took the average of the same daily series since January 2025, 65 GWh for any 30 days. It now has the count of the last 30 days: 62 GWh to 21 December 2026. In the monsoon and in spring the difference is larger: July 2026 had 181 GWh.

From 25 to 30 December 2026 the emergency cuts of all states were on the row [India, other cuts](./india-grid-india.md), because only the first table was read.

## Known limitations

- The report sometimes has the figures of Khandwa (Madhya Pradesh) and Khavda (Gujarat) the wrong way round, as on nine days from 29 October to 8 November 2026. They are put back, by the wind: there are only solar plants at Khandwa.
- Cuts at plants with temporary access to the interstate grid are in neither table. They are known for the whole country only, for some months: [India, other cuts](./india-grid-india.md).
- The report has no hours, so the row is even over the day. Most cuts are of solar and must fall in daylight.
- A report comes out two to four days later, and its files can only be read from India, so a relay there collects them. Not T1.
- The output beside the loss is a year's (2025, Ember). The sheets of the Central Electricity Authority end on 15 October 2026.
- The state's dispatch centre (`sldcguj.com`) has pages on blocked wind energy, but no table with units or a definition was found.

## Links

- Loader source: [`india.json.ts`](../../src/data/india.json.ts)
- Fetch and parse: [`scripts/fetch-nldc-remc-vre.py`](../../scripts/fetch-nldc-remc-vre.py), [`scripts/relay/parse_tras_down.py`](../../scripts/relay/parse_tras_down.py), [`docs/ops/bangalore-nldc-relay.md`](../ops/bangalore-nldc-relay.md)
- Daily tables: `data/historical/india-nldc-remc-vre-daily.csv`, `data/historical/india-nldc-tras-down-daily.csv`
- Backfill archive: `data/historical/backfill/*_india-gujarat_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
