# Validation — Dominican Republic (`dominican-republic`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `dominican-republic`
- **Country:** DOM
- **Tier:** estimated
- **Kind:** mixed
- **Source:** OC's monthly reports, as the press quotes them: 546 GWh of wind and solar output lost in January to September 2026, spread evenly over the days in the shape of a typical solar day. Generation is OC's hourly output of the whole system
- **Source URL:** [https://www.oc.org.do/](https://www.oc.org.do/)
- **Loader:** [`dominican-republic.json.ts`](../../src/data/dominican-republic.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Energy lost:** the system's coordinator (OC) counts the wind and solar output that the grid did not take. The press quotes 319.5 GWh for January to May 2026, 58.4 for June, about 85 for July, 60.6 for August and 22.5 for September: 546 GWh in 273 days. Every link is in the source log.
- **Last 30 days:** an even share of that, in the shape of a typical solar day. The cuts come when wind and solar output is highest. Nobody divides them by fuel, so the row does it by capacity: 1,700 MW of solar and 482 MW of wind in [June 2026](https://www.diariolibre.com/economia/energia/2026/06/11/el-14--de-la-capacidad-de-generar-energia-renovable-se-desperdicia/3562779), 78% and 22%.
- **Generation:** OC's hourly output of the whole system.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Dominican Republic"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** OC: 0.55 TWh from January to September 2026 and 0.20 TWh in 2025, wind and solar together
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Before 2026-12-25 the row showed the system's output and marked the waste as unpublished. OC publishes the lost energy in its monthly reports.

## Known limitations

- The volumes come from press articles that quote OC's reports. The reports themselves could not be read from here.
- No figure was found for October 2026 or later. The months went from 22.5 GWh in September to 107.8 in March, so a single month can be far from the average of 60 GWh per 30 days that the row shows.
- The hours follow a typical solar day. The lost wind output is in the same shape.
- OC's hourly output is that of the whole system, fuel plants included, so the site shows no share lost.

## Links

- Loader source: [`dominican-republic.json.ts`](../../src/data/dominican-republic.json.ts)
- Backfill archive: `data/historical/backfill/*_dominican-republic_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
