# Validation — Marshall Islands (`marshall-islands`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `marshall-islands`
- **Country:** MHL
- **Tier:** estimated
- **Kind:** solar
- **Source:** All its renewable output in 2024, none of it from hydro, from IRENA's Renewable Energy Statistics 2026 (p. 9). No figure for curtailed solar is collected, so the waste is unpublished. Its former 0.002 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.
- **Source URL:** [https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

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

The row shows the output of its renewable plants, 4 GWh. IRENA has 4 GWh of renewable output for 2024, none of it from hydro ([Renewable Energy Statistics 2026](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf), p. 9).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

The row shows the output of its renewable plants, 4 GWh. IRENA has 4 GWh of renewable output for 2024, none of it from hydro ([Renewable Energy Statistics 2026](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf), p. 9).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-25 the row served about 0.002 TWh a year, 0.16 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The figure is for all renewables together. Nearly all of these plants are solar.

## Links

- Backfill archive: `data/historical/backfill/*_marshall-islands_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
