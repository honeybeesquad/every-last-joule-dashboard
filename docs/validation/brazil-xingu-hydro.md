# Validation — Xingu Hydro (Belo Monte) (`brazil-xingu-hydro`)

Last updated: 2026-12-24 · Sprint: Brazil hydro on ONS usable spill · Paper section: Technical Validation §4.2

## Source

- **Region id:** `brazil-xingu-hydro`
- **Country:** BRA
- **Tier:** live
- **Kind:** hydro
- **Source:** ONS hourly spill the turbines could have used (energia vertida turbinável), Belo Monte
- **Source URL:** [https://dados.ons.org.br/dataset/energia-vertida-turbinavel](https://dados.ons.org.br/dataset/energia-vertida-turbinavel)
- **Loader:** [`brazil-hydro.json.ts`](../../src/data/brazil-hydro.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Fields used:** `val_energiavertidaturbinavel` (spill the turbines could have used) and `val_geracao` (generation), MW averaged over each hour, by plant. Hours are Brasília time (UTC−3), stamped at the start.
- **Plants:** Belo Monte, the only plant ONS lists in this basin (`nom_bacia` XINGU). Usable spill since 2018: 41.2 TWh.
- **Waste status:** measured, or measured-zero when the plants had no usable spill in the window.
- **Definition, checks and all regions by year:** [`2026-12-24-brazil-ons-usable-hydro-spill.md`](../research/2026-12-24-brazil-ons-usable-hydro-spill.md)
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** none. No rate is applied; the figure is the sum of the ONS hourly values.
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no hourly backfill archive; the yearly totals below are summed from the ONS files)_ | | | | | |

<!-- BEGIN MANUAL -->
| Year | Usable spill, TWh | Generation, TWh | Spill as a share of generation |
|---|---:|---:|---:|
| 2018 | 3.42 | 18.41 | 18.6% |
| 2019 | 5.10 | 25.20 | 20.3% |
| 2020 | 9.65 | 27.66 | 34.9% |
| 2021 | 3.70 | 30.34 | 12.2% |
| 2022 | 6.27 | 35.78 | 17.5% |
| 2023 | 6.54 | 30.16 | 21.7% |
| 2024 | 0.88 | 21.45 | 4.1% |
| 2025 | 4.69 | 29.42 | 16.0% |
| 2026 (to 22 December) | 0.95 | 24.90 | 3.8% |
<!-- END MANUAL -->
## Published anchors

- **TSO annual curtailment (latest published):** ONS, 2025: 4.69 TWh of usable spill
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The column is ONS's own usable-spill figure, not a schedule deviation |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | Hourly MW from ONS, summed over the hours |
| 3 | Instruction percentage without a generation denominator | no | Energy, not a percentage; generation comes from the same rows |
| 4 | Blank or dash treated as zero | no | A row without both figures is left out of both sums |
| 5 | Modelled fallback labelled as verified measurement | no | If ONS fails, the last measured copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

Usable spill follows the rains. From 2018 to 2025 it averaged 5.03 TWh a year, from 0.88 in 2024 to 9.65 in 2020. The largest month was May 2020 at 3.99 TWh, and 44 of the 108 months from January 2018 were zero.
Belo Monte has almost no storage: its spill falls between December and June, and is nil from July to November. In April and May 2020 it spilled more than it generated. In such a window the dashboard shows both totals and no percentage.

## Known limitations

- There is no hourly backfill archive for this region, so the envelope is the T1a default of ±15% of `peakGW`.
- Only plants that ONS dispatches are in its file. Small hydro outside it is not counted.
- ONS does not say why a plant spilled with turbines idle. Low demand, a transmission limit and capacity held in reserve all count.
- Water the turbines could not have used is not counted, however large the flood.

## Links

- Loader source: [`brazil-hydro.json.ts`](../../src/data/brazil-hydro.json.ts)
- Backfill archive: `data/historical/backfill/*_brazil-xingu-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
