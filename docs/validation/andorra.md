# Validation — Andorra (`andorra`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `andorra`
- **Country:** AND
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Output of its hydro plants in 2024, from IRENA's Renewable Energy Statistics 2026 (p. 14). No figure for spilled water is collected, so the waste is unpublished. Its former 0.01 TWh/yr anchor (IRENA Andorra 2024) cited no spill figure, so it was dropped in December 2026.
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

The row shows the output of its hydro plants, 88 GWh. IRENA has 88 GWh for 2024 and 70 for 2023 ([Renewable Energy Statistics 2026](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf), p. 14). The utility FEDA has 84.9 GWh for 2025 ([press file](https://www.feda.ad/fitxers/documents/2025Dossierdepremsa.pdf/at_download/file)).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

The row shows the output of its hydro plants, 88 GWh. IRENA has 88 GWh for 2024 and 70 for 2023 ([Renewable Energy Statistics 2026](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf), p. 14). The utility FEDA has 84.9 GWh for 2025 ([press file](https://www.feda.ad/fitxers/documents/2025Dossierdepremsa.pdf/at_download/file)).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-25 the row served about 0.01 TWh a year, 0.82 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.

## Links

- Backfill archive: `data/historical/backfill/*_andorra_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
