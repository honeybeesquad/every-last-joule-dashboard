# Validation — India, other cuts (`india-grid-india`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `india-grid-india`
- **Country:** IND
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Wind and solar cut in India beyond the daily counts of Gujarat, Maharashtra and Rajasthan, about 10.7 TWh from December 2025 to November 2026: the government's answer to parliament for April to June 2026, and counts of Grid-India's reports by CREA, Ember and JMK Research for the other months. A lower bound: from July on, cuts at plants with temporary access to the interstate grid are missing. The output is the whole country's (CEA).
- **Source URL:** [https://www.energetica-india.net/news/india-curtails-8133-gwh-of-solar-power-in-april-june-amid-grid-constraints](https://www.energetica-india.net/news/india-curtails-8133-gwh-of-solar-power-in-april-june-amid-grid-constraints)
- **Loader:** [`india.json.ts`](../../src/data/india.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What is counted:** what plants in India were told to hold back, less the volumes of [Gujarat](./india-gujarat.md), [Maharashtra](./india-maharashtra.md) and [Rajasthan](./india-rajasthan.md), which have rows of their own. So India's rows add up to the published totals.

| Period | All of India, GWh | Less the three states | On this row | Source of the total |
|---|---:|---:|---:|---|
| December 2025 | 50 | 0 | 50 | [JMK Research](https://jmkresearch.com/96-9-gw-of-solar-and-21-7-gw-of-wind-capacity-affected-by-curtailment-in-september-2026/): "below 50" |
| January to March 2026 | 470 | (not in it) | 470 | [Ember](https://ember-energy.org/latest-insights/transmission-gaps-are-beginning-to-constrain-indias-rapid-renewables-integration/), interstate plants only |
| April | 2,523.5 | 249.3 | 2,274.2 | [government](https://www.energetica-india.net/news/india-curtails-8133-gwh-of-solar-power-in-april-june-amid-grid-constraints) for solar, [CREA](https://energyandcleanair.org/wp/wp-content/uploads/2026/07/Q1-2026-27-India-Energy-Snapshot.pdf) for wind |
| May | 3,345.0 | 216.8 | 3,128.2 | the same |
| June | 2,587.5 | 149.2 | 2,438.3 | the same |
| July | 1,166.5 | 270.7 | 895.9 | [JMK Research](https://jmkresearch.com/monthly-renewable-sector-update-utility-scale-solar-wind/monthly-re-update-august-2026/) |
| August | 667.8 | 167.4 | 500.4 | the same page |
| September | 378.5 | 188.5 | 190.0 | [JMK Research](https://jmkresearch.com/96-9-gw-of-solar-and-21-7-gw-of-wind-capacity-affected-by-curtailment-in-september-2026/) |
| October | 189.2 | 93.9 | 95.3 | [JMK Research](https://jmkresearch.com/monthly-renewable-sector-update-utility-scale-solar-wind/monthly-re-update-november-2026/) |
| November | 824.7 | 159.0 | 665.7 | the same page |
| **Twelve months** | | | **10,708** | |

- **Last 30 days:** each day has an even share of the latest volume for the same month or quarter of the year, 172 GWh on 25 December 2026.
- **Fuels:** 95% solar and 5% wind, the split of what is on this row from April to October 2026. The hours are a typical solar day, with the wind even.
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
- **Other:** [Prayas (Energy Group)](https://www.businesstoday.in/industry/story/bt-big-story-wasted-green-power-and-rising-coal-define-indias-energy-paradox-573137-2026-12-15) estimates 16,038 GWh for January to August 2026, where the four Indian rows have 10,890

<!-- BEGIN MANUAL -->
## Bad-conversions check

See [`docs/methodology/tier-classification-guide.md#bad-conversions-you-must-reject`](../methodology/tier-classification-guide.md#bad-conversions-you-must-reject) for the checklist.

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | All sources count curtailed energy. The authority's table of deviations is not used |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volumes are published as energy (GWh or MU) |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used |
| 4 | Blank or dash treated as zero | no | December 2025 is known only as "below 50" and is taken as 50, not zero. A month with a count for less than half of its days is refused |
| 5 | Modelled fallback labelled as verified measurement | no | The row is T3 with the provenance `official-lead`, and the note calls it an estimate and a lower bound |
<!-- END MANUAL -->
## Discrepancy analysis

Until December 2026 the row showed the output only, and its waste was unpublished. The site had 274 GWh for all of India in 30 days: 77 on the three states with a count and 197 at assumed rates. That is about 3.3 TWh a year. The published volumes come to 12.3 TWh for December 2025 to November 2026 with the three states.

The figure is a lower bound. The government's answer has about 6,900 GWh of solar for the year to March 2026, without the months ([OPIS](https://www.opis.com/resources/energy-market-news-from-opis/india-approves-floating-solar-scheme-with-mandatory-storage-amid-rising-curtailment/)). December to March have 520 GWh on this row, so the winter is probably far too low.

## Known limitations

- From July 2026 on, cuts at plants with temporary access to the interstate grid are missing. No source has them by month.
- The output sheets end on 15 October 2026, so the site marks the row as stale. The volumes of the cuts are newer.
- January to March 2026 has the plants on the interstate grid only.
- The volumes come from four publishers with their own ways of counting. JMK Research has 23 GWh less than the daily table for September 2026, in the part that can be compared.
- The last 30 days take the newest volume for the same part of the year, up to a year old. For December that is the winter of 2025, before many new solar plants.
- The cuts are shown at one point, near Delhi. Most of them are in Rajasthan and Gujarat: Ember has 178 GWh in the north and 122 in the west for plants with temporary access from January to March 2026.

## Links

- Loader source: [`india.json.ts`](../../src/data/india.json.ts)
- Published volumes and how the days get their share: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_india-grid-india_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
