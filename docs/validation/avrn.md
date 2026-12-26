# Validation — Avangrid Renewables (`avrn`)

Last updated: 2026-12-27 · Sprint: US output against plant records · Paper section: Technical Validation §4.2

## Source

- **Region id:** `avrn`
- **Country:** USA
- **Tier:** estimated
- **Kind:** mixed
- **Source:** EIA-930 AVRN output: wind and solar farms on the Columbia, which the EIA files under wind together. Waste unpublished.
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

The EIA's hourly feed (Form EIA-930) has 5.28 TWh for 2025, all of it as wind. The power plants that the EIA lists under Avangrid reported 3.64 TWh of wind and 1.16 of solar (Form EIA-923), 4.80 together. In the summer of 2026 the feed's "wind" was 933 MW at noon and 549 at dawn, while that of the neighbouring Bonneville grid was at its lowest at noon. So it holds the solar farms too, and there is one row for both. How the two were compared: [`docs/research/2026-12-27-us-output-against-plant-records.md`](../research/2026-12-27-us-output-against-plant-records.md).

Do not read the zero `profile` as a finding: no figure for lost energy is collected here.

## Known limitations

- The feed is the EIA's, and it is about a day behind. An hour that its plants cannot have made is left out (`src/lib/eia-iso.ts`).
- Wind and solar cannot be told apart, because the EIA files them under one code.

## Links

- Backfill archive: `data/historical/backfill/*_avrn_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
