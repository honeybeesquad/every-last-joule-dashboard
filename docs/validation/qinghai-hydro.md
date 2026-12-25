# Validation — Qinghai Hydro (`qinghai-hydro`)

Last updated: 2026-12-25 · Sprint: China's hydro by province · Paper section: Technical Validation §4.2

## Source

- **Region id:** `qinghai-hydro`
- **Country:** CHN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Ember's monthly output by province, pumped storage included, and the spill that the regulator's (NEA) yearly utilisation of the upper Yellow River implies for it, spread over the wet season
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

- **TSO annual curtailment (latest published):** NEA: about 4.0 TWh spilled in 2020, the last year with a figure for the province
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** NEA, utilisation of the usable water in 2025: 98.44% on the upper Yellow River. This is the river's rate, not the province's.

## Discrepancy analysis

New on 2026-12-25. The province's hydro made 46.4 TWh in the twelve months to November 2026 and had no row until then. Tried on 2020, with that year's rate and output, the method gives 4.2 TWh, where the regulator has about 4.0 ([NEA, January 2021](https://www.nea.gov.cn/2021-01/30/c_139708580.htm)).

## Known limitations

- The spill is an estimate, 0.73 TWh a year. It takes the loss of the river in 2025 for all of the province's output, pumped storage and dams on other rivers included.
- The regulator counts water that could have made power but for a lack of demand or of lines. Floods above the turbines' capacity are not in it.
- The season comes from the regulator's volumes for all main rivers together, most of them in Sichuan. The spill of the last 30 days is not known.
- The output is Ember's, by month and about a month behind. It counts pumped storage as hydro and leaves out small plants. No hours are published, so the day is flat.
- The marker is for the whole province. Its place on the globe: the Longyangxia dam on the Yellow River.

## Links

- Loader source: [`china-hydro.json.ts`](../../src/data/china-hydro.json.ts)
- Backfill archive: `data/historical/backfill/*_qinghai-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
