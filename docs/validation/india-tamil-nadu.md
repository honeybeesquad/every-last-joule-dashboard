# Validation — Tamil Nadu (`india-tamil-nadu`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `india-tamil-nadu`
- **Country:** IND
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Central Electricity Authority (CEA): daily output of wind and solar. Waste unpublished: any cuts are only in the national total (see India, other cuts). The former loss, 5% of the wind output, was credited to Ember without a document.
- **Source URL:** [https://gen-re.cea.gov.in/](https://gen-re.cea.gov.in/)
- **Loader:** [`india.json.ts`](../../src/data/india.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

<!-- BEGIN MANUAL -->
- **Output:** the State-Wise sheet of the Central Electricity Authority's daily workbook: 3,519 GWh in the 30 days to 15 October 2026, and 18.0 TWh of solar and 23.7 of wind in the year before that date (362 days with a sheet).
- **Cuts:** the first table of Grid-India's daily report has no cut after 25 September 2025, and 12.8 GWh in that year. The second one, for emergencies, is not in the repo yet. JMK Research has 12.93 GWh in [September](https://jmkresearch.com/96-9-gw-of-solar-and-21-7-gw-of-wind-capacity-affected-by-curtailment-in-september-2026/) and 1.74 in [October 2026](https://jmkresearch.com/wp-content/uploads/2026/11/RE-Monthly-Report-October-2026_JMK-Research.pdf) from both tables, and no split by state for other months. These GWh are in the national total on the row [India, other cuts](./india-grid-india.md).
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — no waste is estimated. See [`docs/data-source-log.md`](../data-source-log.md), "India"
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

<!-- BEGIN MANUAL -->
## Bad-conversions check

See [`docs/methodology/tier-classification-guide.md#bad-conversions-you-must-reject`](../methodology/tier-classification-guide.md#bad-conversions-you-must-reject) for the checklist.

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | No curtailment figure is served. The authority's table of deviations is not used |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The output is energy (MU), not capacity |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used |
| 4 | Blank or dash treated as zero | no | The waste is marked unpublished, not zero, also where the first table has a zero. A day without both amounts is left out of the output |
| 5 | Modelled fallback labelled as verified measurement | no | The waste is unpublished. The hours of the output are a typical shape, and the note says so |
<!-- END MANUAL -->
## Discrepancy analysis

Until December 2026 the row showed 102 GWh for 30 days: 5% of the wind output, as a share of what could have been made. The rate was credited to "Ember India 2024", and no document with it was found. Ember's reports on cuts in India have national and regional totals only.

## Known limitations

- The published cuts are not split by state for most months, so the row has no figure.
- The output sheets end on 15 October 2026, and the site marks the row as stale. The relay's copies are refused, because they end earlier and hold wrong values.
- The sheets have daily energy. The solar part follows a typical solar day and the wind part is even.
- The state's dispatch centre (`tnsldc.com`) timed out in May 2026, also from an address in India.

## Links

- Loader source: [`india.json.ts`](../../src/data/india.json.ts)
- Backfill archive: `data/historical/backfill/*_india-tamil-nadu_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
