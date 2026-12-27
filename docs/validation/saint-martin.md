# Validation — Saint Martin (`saint-martin`)

Last updated: 2026-12-27 · Sprint: Small territories without a row · Paper section: Technical Validation §4.2

## Source

- **Region id:** `saint-martin`
- **Country:** MAF
- **Tier:** estimated
- **Kind:** solar
- **Source:** EDF, the utility: solar output in 2022. Waste unpublished.
- **Source URL:** [https://edf.gp/sites/sei_gp/files/2023-11/BP_23_Saint_Martin.pdf](https://edf.gp/sites/sei_gp/files/2023-11/BP_23_Saint_Martin.pdf)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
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

New on 2026-12-27. Ember's yearly data, which decides which country gets a row, leaves the territory out. EDF, the utility, has 1.7 GWh of solar for 2022 ([plan of 2023](https://edf.gp/sites/sei_gp/files/2023-11/BP_23_Saint_Martin.pdf), p. 10).

## Known limitations

- No figure for curtailed solar is collected, so the waste is marked unpublished, not zero.
- The row is the French side of the island. No figure was found for Sint Maarten, the Dutch side.
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_saint-martin_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
