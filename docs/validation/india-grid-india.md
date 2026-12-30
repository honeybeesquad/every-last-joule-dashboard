# Validation — India, other cuts (`india-grid-india`)

Last updated: 2026-12-30 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `india-grid-india`
- **Country:** IND
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Wind and solar cut in India beyond the daily counts of eight states, about 6.5 TWh a year, for the most part at solar plants with temporary access to the interstate grid: the government's answer to parliament for solar in April to June 2026, and Ember's figure for January to March. Nothing is published for July to December, so the year is a lower bound, and the 30 days have no figure in these months. The output is the whole country's (CEA).
- **Source URL:** [https://www.energetica-india.net/news/india-curtails-8133-gwh-of-solar-power-in-april-june-amid-grid-constraints](https://www.energetica-india.net/news/india-curtails-8133-gwh-of-solar-power-in-april-june-amid-grid-constraints)
- **Loader:** [`india.json.ts`](../../src/data/india.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What is counted:** what is published for the country beyond the two tables of Grid-India's daily report, which are on the rows of eight states. Most of it is solar at plants with temporary access to the interstate grid.

| Period | Published, GWh | In the two tables | On this row | Source |
|---|---:|---:|---:|---|
| January to March 2026 | 470 | 299 | 171 | [Ember](https://ember-energy.org/latest-insights/transmission-gaps-are-beginning-to-constrain-indias-rapid-renewables-integration/), interstate plants only, less the emergency cuts |
| April, solar | 2,417 | 687 | 1,730 | [government](https://www.energetica-india.net/news/india-curtails-8133-gwh-of-solar-power-in-april-june-amid-grid-constraints) |
| May, solar | 3,235 | 759 | 2,476 | the same |
| June, solar | 2,481 | 390 | 2,091 | the same |
| July to December | nothing | | no figure | |
| **A year** | | | **6,469** | |

- **Last 30 days:** each day has an even share of the latest volume for the same month or quarter of the year. When more than half of the 30 days are in July to December, there is no figure, because nothing is published.
- **Hours:** a typical solar day.
- **Output:** the whole country's, from the daily sheets of the Central Electricity Authority: 26,434 GWh in the 30 days to 15 October 2026. It is not shown as a share, because the cuts are for other days.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — published volumes, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "India"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Government of India, answer to the Rajya Sabha of 28 July 2026, from Grid-India: 8.13 TWh of solar from April to June 2026
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** [Prayas (Energy Group)](https://www.businesstoday.in/industry/story/bt-big-story-wasted-green-power-and-rising-coal-define-indias-energy-paradox-573137-2026-12-15) estimates 16,038 GWh for January to August 2026, where the nine Indian rows with a figure have 10,631

<!-- BEGIN MANUAL -->
## Bad-conversions check

See [`docs/methodology/tier-classification-guide.md#bad-conversions-you-must-reject`](../methodology/tier-classification-guide.md#bad-conversions-you-must-reject) for the checklist.

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | All sources count curtailed energy. The authority's table of deviations is not used |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volumes are published as energy (GWh or MU) |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used |
| 4 | Blank or dash treated as zero | **yes, and stated** | Nothing is published for July to December, and the year is the sum of the other months, so it is a lower bound. The 30 days are unpublished in these months and not zero. A month with a count for less than half of its days is refused |
| 5 | Modelled fallback labelled as verified measurement | no | The row is T3 with the provenance `official-lead`, and the note calls it an estimate and a lower bound |
<!-- END MANUAL -->
## Discrepancy analysis

From 25 to 30 December 2026 the row also had the emergency cuts of all states, 10.7 TWh a year in all. They came from national totals by CREA and JMK Research, because only the first table of the daily report was read. Now eight states have both tables. Before that the row showed the output only.

JMK Research's 1,166.52 GWh for July 2026 has an error of Grid-India's report in it: 463.82 GWh at Neemuch on 8 July, where the cut was 128 MW at most. That was on this row and is gone.

The figure is a lower bound. The government's answer has about 6,900 GWh of solar for the year to March 2026, without the months ([OPIS](https://www.opis.com/resources/energy-market-news-from-opis/india-approves-floating-solar-scheme-with-mandatory-storage-amid-rising-curtailment/)). January to March have 171 GWh on this row, so the winter is probably far too low.

## Known limitations

- Cuts at plants with temporary access to the interstate grid are missing from July 2026 on, and in December 2025. No source has them by month.
- The output sheets end on 15 October 2026, so the site marks the row as stale.
- January to March 2026 has the plants on the interstate grid only.
- The last 30 days take the newest volume for the same part of the year, up to a year old.
- The cuts are shown at one point, near Delhi. Most of them are in Rajasthan and Gujarat: Ember has 178 GWh in the north and 122 in the west for plants with temporary access from January to March 2026.

## Links

- Loader source: [`india.json.ts`](../../src/data/india.json.ts)
- Published volumes and how the days get their share: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_india-grid-india_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
