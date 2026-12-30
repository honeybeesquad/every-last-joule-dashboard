# Validation — India rest (`india-rest`)

Last updated: 2026-12-30 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `india-rest`
- **Country:** IND
- **Tier:** estimated
- **Kind:** solar
- **Source:** Central Electricity Authority (CEA): daily output of solar in Chandigarh, Delhi, Jammu and Kashmir, Ladakh, Goa, Puducherry, Daman and Diu, Dadra and Nagar Haveli, Arunachal Pradesh, Manipur, Meghalaya, Mizoram, Nagaland and Tripura. Waste unpublished: Grid-India's daily report has next to no cuts here, and leaves out plants with temporary access to the interstate grid. The former loss, 1% of the output, was credited to Ember without a document.
- **Source URL:** [https://gen-re.cea.gov.in/](https://gen-re.cea.gov.in/)
- **Loader:** [`india.json.ts`](../../src/data/india.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

<!-- BEGIN MANUAL -->
- **Output:** the State-Wise sheet of the Central Electricity Authority's daily workbook: 5.6 GWh in the 30 days to 15 October 2026, and 0.09 TWh of solar in the year before that date (362 days with a sheet).
- **Cuts:** the first table of Grid-India's daily report has no cut here since January 2025. The second one, for emergencies, has no station of the interstate grid here. Cuts at plants with temporary access to the interstate grid are in neither, and are only known for the whole country ([India, other cuts](./india-grid-india.md)).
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

Until December 2026 the row showed 0.1 GWh for 30 days: 1% of the solar output, as a share of what could have been made. The rate was credited to "Ember India 2024", and no document with it was found. Ember's reports on cuts in India have national and regional totals only.

## Known limitations

- Grid-India's report has next to no cuts here. That is not taken as a zero, because it leaves out plants with temporary access to the interstate grid.
- The output sheets end on 15 October 2026, and the site marks the row as stale. The relay's copies are refused, because they end earlier and hold wrong values.
- The sheets have daily energy. The solar part follows a typical solar day and the wind part is even.

## Links

- Loader source: [`india.json.ts`](../../src/data/india.json.ts)
- Backfill archive: `data/historical/backfill/*_india-rest_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
