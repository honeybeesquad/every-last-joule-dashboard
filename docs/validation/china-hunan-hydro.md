# Validation — Hunan Hydro (`china-hunan-hydro`)

Last updated: 2026-12-25 · Sprint: China's hydro by province · Paper section: Technical Validation §4.2

## Source

- **Region id:** `china-hunan-hydro`
- **Country:** CHN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Ember's monthly output by province, pumped storage included. Waste unpublished: the regulator's (NEA) table of river utilisation does not cover the province's dams
- **Source URL:** [https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_chn_subnational_generation_monthly.csv](https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_chn_subnational_generation_monthly.csv)
- **Loader:** [`china-hydro.json.ts`](../../src/data/china-hydro.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — nothing is estimated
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

Until 2026-12-25 this row was in T2 with 0.38 TWh a year: 20% of an assumed 1.9 TWh that the province's hydro, wind and solar were said to lose together. The NEA's bulletin, which the row cited, has a rate for eight rivers and no volume of spill for a province. None of the eight is in Hunan, so the waste is now marked unpublished. The province's hydro made 39.8 TWh in the twelve months to November 2026.

## Known limitations

- No figure for spilled water: the regulator's yearly table has eight rivers, and few of the province's dams are on them, or none. The waste is marked unpublished, not zero.
- The output is Ember's, by month and about a month behind. It counts pumped storage as hydro and leaves out small plants. No hours are published, so the day is flat.

## Links

- Loader source: [`china-hydro.json.ts`](../../src/data/china-hydro.json.ts)
- Backfill archive: `data/historical/backfill/*_china-hunan-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
