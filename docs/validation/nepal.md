# Validation — Nepal (`nepal`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `nepal`
- **Country:** NPL
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Nepal's Auditor General: 95.61 GWh from 18 private hydro plants not delivered in the fiscal year 2018-19, for want of power lines. The only official count found, and low for today
- **Source URL:** [https://kathmandupost.com/money/2020/07/22/electricity-going-to-waste-for-lack-of-power-lines-auditor-general-says](https://kathmandupost.com/money/2020/07/22/electricity-going-to-waste-for-lack-of-power-lines-auditor-general-says)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 95.61 GWh from 18 private hydro companies in the fiscal year 2018-19, which their plants could have made and the grid could not carry for want of power lines. The count is the Auditor General's ([Kathmandu Post, 22 July 2020](https://kathmandupost.com/money/2020/07/22/electricity-going-to-waste-for-lack-of-power-lines-auditor-general-says)). The utility's head said at the time that it happens in the monsoon only.
- **Season:** the volume follows a typical monsoon season, with its peak in July and August.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Nepal: hydro"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Auditor General of Nepal: 0.096 TWh of hydro in the fiscal year 2018-19

## Discrepancy analysis

Until 2026-12-25 the row served 0.5 TWh a year, 6.6 GWh in the last 30 days before the change, credited to the World Bank's Nepal Development Update of 2024. Neither of the two editions of that year has the figure ([first](https://documents1.worldbank.org/curated/en/099040124010511219/pdf/P500910-408e8a6c-9fda-439d-aa2d-d52cd32db742.pdf), [second](https://documents1.worldbank.org/curated/en/099439009302442870/pdf/IDU1bade747310f41144991a576183a9a3eb57d4.pdf)). The claim came from a language model's research in April 2026 and had not been checked.

Today's loss is probably larger than the count of 2018-19. Hydro capacity has more than tripled since then, to [about 4,300 MW](https://transparentgov.ai/wiki/seasonal-mismatch/), and the producers' association speaks of [about 900 MW](https://kathmandupost.com/national/2026/07/01/nea-directs-hydropower-projects-to-cut-output-amid-monsoon-surplus-and-transmission-constraints) that could not be used at times in the monsoon of 2026. That is power, not energy, and the utility publishes no volume.

## Known limitations

- The count is seven years old and covers private plants with contracts only, so it is low for today.
- The months and hours follow a typical shape, not a record of when the cuts happened.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_nepal_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
