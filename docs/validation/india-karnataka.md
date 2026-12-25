# Validation — Karnataka (`india-karnataka`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `india-karnataka`
- **Country:** IND
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Central Electricity Authority (CEA): daily output of wind and solar. Waste unpublished: any cuts are only in the national total (see India, other cuts). The former loss, 2% of the solar output, was credited to Ember without a document.
- **Source URL:** [https://gen-re.cea.gov.in/](https://gen-re.cea.gov.in/)
- **Loader:** [`india.json.ts`](../../src/data/india.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

<!-- BEGIN MANUAL -->
- **Output:** the State-Wise sheet of the Central Electricity Authority's daily workbook: 2,541 GWh in the 30 days to 15 October 2026, and 17.7 TWh of solar and 13.6 of wind in the year before that date (362 days with a sheet).
- **Cuts:** the first table of Grid-India's daily report has no cut here since January 2025. The second one, for emergencies, is not in the repo yet. JMK Research has 21.07 GWh in [September](https://jmkresearch.com/96-9-gw-of-solar-and-21-7-gw-of-wind-capacity-affected-by-curtailment-in-september-2026/) and 8.84 in [October 2026](https://jmkresearch.com/wp-content/uploads/2026/11/RE-Monthly-Report-October-2026_JMK-Research.pdf) from both tables, and no split by state for other months. These GWh are in the national total on the row [India, other cuts](./india-grid-india.md).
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
| 3 | Instruction percentage without a generation denominator | **yes, so nothing is taken from them** | The dispatch centre's instructions have a percentage of the plant's power or schedule, and no energy. The guide has this case as its example for item 3. It is one reason why the row has no figure |
| 4 | Blank or dash treated as zero | no | The waste is marked unpublished, not zero, also where the first table has a zero. A day without both amounts is left out of the output |
| 5 | Modelled fallback labelled as verified measurement | no | The waste is unpublished. The hours of the output are a typical shape, and the note says so |
<!-- END MANUAL -->
## Discrepancy analysis

Until December 2026 the row showed 30 GWh for 30 days: 2% of the solar output, as a share of what could have been made. The rate was credited to "Ember India 2024", and no document with it was found. Ember's reports on cuts in India have national and regional totals only.

## Known limitations

- The published cuts are not split by state for most months, so the row has no figure.
- The output sheets end on 15 October 2026, and the site marks the row as stale. The relay's copies are refused, because they end earlier and hold wrong values.
- The sheets have daily energy. The solar part follows a typical solar day and the wind part is even.
- The state's dispatch centre publishes one-page instructions to cut (`kptclsldc.in/recurtail.aspx`), with percentages and hours but no energy. The other site, `ksldc.in`, needs a login. See the [inventory of the instructions](../research/2026-05-07-karnataka-curtailment-instruction-inventory.md) and the [search for an output to go with them](../research/2026-05-07-karnataka-denominator-search.md).

## Links

- Loader source: [`india.json.ts`](../../src/data/india.json.ts)
- Backfill archive: `data/historical/backfill/*_india-karnataka_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
