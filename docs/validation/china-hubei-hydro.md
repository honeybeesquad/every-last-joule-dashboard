# Validation — Hubei Hydro (`china-hubei-hydro`)

Last updated: 2026-12-25 · Sprint: China's hydro by province · Paper section: Technical Validation §4.2

## Source

- **Region id:** `china-hubei-hydro`
- **Country:** CHN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Ember's monthly output by province, pumped storage included, and the spill that the regulator's (NEA) yearly utilisation of the upper Yangtze implies for it, spread over the wet season
- **Source URL:** [https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/data/china-river-utilisation.csv](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/data/china-river-utilisation.csv)
- **Loader:** [`china-hydro.json.ts`](../../src/data/china-hydro.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** [`docs/methodology/china-provinces.md`](../methodology/china-provinces.md), "Hydro by province"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** NEA, utilisation of the usable water in 2025: 99.96% on the upper Yangtze. This is the river's rate, not the province's.

## Discrepancy analysis

Until 2026-12-25 this row was in T2 with 0.51 TWh a year: 34% of an assumed 1.5 TWh that the province's hydro, wind and solar were said to lose together. The NEA's bulletin, which the row cited, has a rate for eight rivers and no volume of spill for a province. The rate of the river gives 0.05 TWh a year. The province's hydro made 136.6 TWh in the twelve months to November 2026.

## Known limitations

- The spill is an estimate, 0.05 TWh a year. It takes the loss of the river in 2025 for all of the province's output, pumped storage and dams on other rivers included.
- The regulator counts water that could have made power but for a lack of demand or of lines. Floods above the turbines' capacity are not in it.
- The season comes from the regulator's volumes for all main rivers together, most of them in Sichuan. The spill of the last 30 days is not known.
- The output is Ember's, by month and about a month behind. It counts pumped storage as hydro and leaves out small plants. No hours are published, so the day is flat.

## Links

- Loader source: [`china-hydro.json.ts`](../../src/data/china-hydro.json.ts)
- Backfill archive: `data/historical/backfill/*_china-hubei-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
