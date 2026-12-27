# Validation — JEA (Jacksonville) Solar (`jea-solar`)

Last updated: 2026-12-27 · Sprint: US output against plant records · Paper section: Technical Validation §4.2

## Source

- **Region id:** `jea-solar`
- **Country:** USA
- **Tier:** estimated
- **Kind:** solar
- **Source:** EIA-930 JEA generation. Waste unpublished.
- **Source URL:** [https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data](https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data)
- **Loader:** [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The EIA's hourly feed (Form EIA-930) has 0.057 TWh for 2025, and the plants reported 0.056 (Form EIA-923). Since October 2026 the feed has more than three times as much as a year before, 13.8 GWh in that month. The EIA's list of October has no new farm in this grid yet. How the two were compared: [`docs/research/2026-12-27-us-output-against-plant-records.md`](../research/2026-12-27-us-output-against-plant-records.md).

Do not read the zero `profile` as a finding: no figure for lost energy is collected here.

## Known limitations

- The feed is the EIA's, and it is about a day behind. An hour that its plants cannot have made is left out (`src/lib/eia-iso.ts`).

## Links

- Backfill archive: `data/historical/backfill/*_jea-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
