# Validation — Serbia Solar (`serbia-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `serbia-solar`
- **Country:** SRB
- **Tier:** estimated
- **Kind:** solar
- **Source:** No curtailment series collected; grid present, waste unpublished. The former 0.007 TWh/yr was an assumed 2% of the output, so it was dropped in December 2026.
- **Source URL:** [https://www.irena.org/Publications/2025/Mar/Renewable-capacity-statistics-2025](https://www.irena.org/Publications/2025/Mar/Renewable-capacity-statistics-2025)
- **Loader:** _(unpublished grid marker — see `src/lib/tso-grid-markers.ts`)_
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

Until 2026-12-25 the row served about 0.007 TWh a year, 0.58 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

The country's solar output was 0.16 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 4% of it.

Serbia belongs to the Energy Community, not to the EU, and its grid operator does not report solar output to ENTSO-E as the rules ask. A study of 2022 (USEA) expected cuts only with far more than 1 GW of solar, and Serbia had 241 to 318 MW when the row was made. The reports for 2025 of the regulator ([congestion](https://www.aers.rs/media/FILES/Odluke/TrzisteEnergije/Eng/2026%20AERS%20Congestion%20Report.pdf)), the utility ([yearbook](https://www.eps.rs/eng/Documents/technicalreports/TEH_Godisnjak2025_web_en_s_Fin%201.pdf)) and, as far as it could be read, the grid operator ([indicators](https://ems.rs/wp-content/uploads/2026/07/GTI-2025.pdf)) have no volume.

## Known limitations

- No published volume of curtailment was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_serbia-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
