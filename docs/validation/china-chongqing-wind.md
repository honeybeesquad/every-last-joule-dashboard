# Validation — Chongqing Wind (`china-chongqing-wind`)

Last updated: 2026-12-27 · Sprint: Wind of six Chinese provinces · Paper section: Technical Validation §4.2

## Source

- **Region id:** `china-chongqing-wind`
- **Country:** CHN
- **Tier:** estimated
- **Kind:** wind
- **Source:** Ember China subnational generation (trailing 12mo) at curtailment rate 0.05% placeholder floor, published utilisation ~100%, not a published rate (12 months 2025-10..2026-09: monitoring-centre provincial tables to 2026-03, then the NEA national rate shared out on each province's pattern a year earlier; system-caused limits only); curtailed = generation × rate / (1 − rate); refreshed anchor, T3-modelled shape
- **Source URL:** [https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/data/china-curtailment-bulletins.csv](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/data/china-curtailment-bulletins.csv)
- **Loader:** [`china-chongqing.json.ts`](../../src/data/china-chongqing.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** [`docs/methodology/china-provinces.md`](../methodology/china-provinces.md), "Bulletin rates, month by month"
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

## Discrepancy analysis

New on 2026-12-27. The province had a row for its solar loss only, though the store has had its wind since November. No second source for the province's lost wind was looked for.

## Known limitations

- The published utilisation is 100.0% in every month. The tables round to 0.1 of a point, so the row has a placeholder of 0.05%, not a published rate.
- The marker stands in the north-east of the municipality.
- No hourly count is published, so the hours are modelled: see "The hours of the day" on the method page.
- The national rate since April 2026 is shared out between the provinces by their pattern of a year earlier, which is an estimate.

## Links

- Loader source: [`china-chongqing.json.ts`](../../src/data/china-chongqing.json.ts)
- Backfill archive: `data/historical/backfill/*_china-chongqing-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
