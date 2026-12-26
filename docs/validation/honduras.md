# Validation — Honduras (`honduras`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `honduras`
- **Country:** HND
- **Tier:** estimated
- **Kind:** mixed
- **Source:** The grid operator's quarterly reports (ODS): 201.87 GWh of wind and solar output limited in 2023. Not found again in December 2026, so unchecked
- **Source URL:** [https://cnd.enee.hn/limitaciones-renovables/](https://cnd.enee.hn/limitaciones-renovables/)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 201.87 GWh of wind and solar output limited in 2023, credited to the quarterly reports of the grid operator (ODS). The reports were not found again in December 2026, so the figure is unchecked.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Honduras"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** ODS, 2023: 0.20 TWh, unchecked

## Discrepancy analysis

The figure is the one that the row had before, 16 GWh per 30 days. Until 2026-12-25 it came from a loader that opened the operator's home page, read nothing there and served this figure every time. The loader is gone, and the row says that the figure is unchecked.

What was read without finding a yearly volume: OLACDE's report on the region (June 2025), the energy secretariat's statistics for 2024 and [2025](https://sen.hn/wp-content/uploads/2026/09/IEASEN_2025.pdf), the expansion plans, and the operator's [guide to limiting renewables](https://cnd.enee.hn/wp-content/uploads/2024/05/Guia-Para-Limitacion-de-Generacion-Renovable-Variable-240524.pdf) of May 2024.

The guide says (section 4.1) that the control room writes every limit into a database, with its power and hours. A [daily report](https://cnd.enee.hn/wp-content/uploads/informes/RLGRV_01052023.pdf) of 1 May 2023 lists 103 MWh from nine plants. So a count exists, and the [operator's page](https://cnd.enee.hn/limitaciones-renovables/) links to it. This project cannot reach that server yet.

## Known limitations

- The figure is for 2023. Output in 2025 was 1,094 GWh of solar and 833 GWh of wind, so it would be about a tenth of the output.
- Wind and solar are not split. 39% of the volume count as wind, by the output of 2023 (0.69 TWh of wind and 1.09 of solar, Ember). The wind's part is spread evenly over the day, and the solar part follows a typical solar day.
- The operator's daily count would replace it once its server can be read.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_honduras_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
