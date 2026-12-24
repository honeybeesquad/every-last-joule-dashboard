# Validation — Madeira Basin Hydro (`brazil-madeira-hydro`)

Last updated: 2026-12-24 · Sprint: Brazil hydro on ONS usable spill · Paper section: Technical Validation §4.2

## Source

- **Region id:** `brazil-madeira-hydro`
- **Country:** BRA
- **Tier:** live
- **Kind:** hydro
- **Source:** ONS hourly spill the turbines could have used (energia vertida turbinável), Madeira, Jamari, Guaporé, Comemoração and Aripuanã basins
- **Source URL:** [https://dados.ons.org.br/dataset/energia-vertida-turbinavel](https://dados.ons.org.br/dataset/energia-vertida-turbinavel)
- **Loader:** [`brazil-hydro.json.ts`](../../src/data/brazil-hydro.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Fields used:** `val_energiavertidaturbinavel` (spill the turbines could have used) and `val_geracao` (generation), MW averaged over each hour, by plant. Hours are Brasília time (UTC−3), stamped at the start.
- **Plants:** 6 in the ONS file. ONS basins (`nom_bacia`): MADEIRA, JAMARI, GUAPORE, COMEMORACAO, ARIPUANA. Most usable spill since 2018, TWh: Jirau 15.9, Santo Antônio 14.4, Dardanelos 2.1.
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
| 2018 | 3.73 | 37.23 | 10.0% |
| 2019 | 2.88 | 37.03 | 7.8% |
| 2020 | 1.57 | 35.60 | 4.4% |
| 2021 | 1.12 | 37.57 | 3.0% |
| 2022 | 1.28 | 34.49 | 3.7% |
| 2023 | 8.23 | 27.72 | 29.7% |
| 2024 | 1.71 | 30.49 | 5.6% |
| 2025 | 5.59 | 35.74 | 15.6% |
| 2026 (to 22 December) | 6.59 | 34.57 | 19.1% |
<!-- END MANUAL -->
## Published anchors

- **TSO annual curtailment (latest published):** ONS, 2025: 5.59 TWh of usable spill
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

Usable spill follows the rains. From 2018 to 2025 it averaged 3.26 TWh a year, from 1.12 in 2021 to 8.23 in 2023. The largest month was May 2023 at 2.01 TWh, and no month since January 2018 was zero.
CNN Brasil [reported](https://www.cnnbrasil.com.br/infra/brasil-desperdica-energia-hidreletrica-equivalente-a-uma-jirau-por-ano/) about 300 MW of average usable spill at Jirau in 2025, almost 17% of its output. This series gives 303 MW and 16.7%.

## Known limitations

- There is no hourly backfill archive for this region, so the envelope is the T1a default of ±15% of `peakGW`.
- Only plants that ONS dispatches are in its file. Small hydro outside it is not counted.
- ONS does not say why a plant spilled with turbines idle. Low demand, a transmission limit and capacity held in reserve all count.
- Water the turbines could not have used is not counted, however large the flood.

## Links

- Loader source: [`brazil-hydro.json.ts`](../../src/data/brazil-hydro.json.ts)
- Backfill archive: `data/historical/backfill/*_brazil-madeira-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
