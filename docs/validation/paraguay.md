# Validation — Paraguay (`paraguay`)

Last updated: 2026-12-24 · Sprint: Brazil hydro on ONS usable spill · Paper section: Technical Validation §4.2

## Source

- **Region id:** `paraguay`
- **Country:** PRY
- **Tier:** live-domestic-anchored
- **Kind:** hydro
- **Source:** ONS hourly spill the turbines could have used (energia vertida turbinável), Itaipu plant total × 50% (the 1973 treaty's equal split). Yacyretá and Acaray are not in the ONS file, so this is a floor
- **Source URL:** [https://dados.ons.org.br/dataset/energia-vertida-turbinavel](https://dados.ons.org.br/dataset/energia-vertida-turbinavel)
- **Loader:** [`brazil-hydro.json.ts`](../../src/data/brazil-hydro.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Fields used:** `val_energiavertidaturbinavel` (spill the turbines could have used) and `val_geracao` (generation), MW averaged over each hour, by plant. Hours are Brasília time (UTC−3), stamped at the start.
- **Plants:** Itaipu, which ONS lists whole. Paraguay gets half here and [`brazil-itaipu-hydro`](./brazil-itaipu-hydro.md) gets the other half, because article XIII of the [1973 treaty](https://www.planalto.gov.br/ccivil_03/decreto/antigos/D72707.htm) divides the plant's energy equally between the two countries.
- **Waste status:** measured, or measured-zero when the plants had no usable spill in the window.
- **Definition, checks and all regions by year:** [`2026-12-24-brazil-ons-usable-hydro-spill.md`](../research/2026-12-24-brazil-ons-usable-hydro-spill.md)
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** none. No rate is applied; the figure is the sum of the ONS hourly values × 50%.
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no hourly backfill archive; the yearly totals below are summed from the ONS files)_ | | | | | |

<!-- BEGIN MANUAL -->
| Year | Usable spill, TWh | Generation, TWh | Spill as a share of generation |
|---|---:|---:|---:|
| 2018 | 0.44 | 47.87 | 0.9% |
| 2019 | 0.32 | 39.46 | 0.8% |
| 2020 | 0.09 | 37.94 | 0.2% |
| 2021 | 0.01 | 32.97 | 0.0% |
| 2022 | 0.00 | 34.75 | 0.0% |
| 2023 | 3.01 | 41.67 | 7.2% |
| 2024 | 0.00 | 33.33 | 0.0% |
| 2025 | 0.03 | 36.20 | 0.1% |
| 2026 (to 22 December) | 3.38 | 39.22 | 8.6% |
<!-- END MANUAL -->
## Published anchors

- **TSO annual curtailment (latest published):** ONS, 2025: 0.03 TWh of usable spill (half of the plant)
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

Usable spill follows the rains. From 2018 to 2025 it averaged 0.49 TWh a year (half of the plant), from 0.00 in 2022 to 3.01 in 2023. The largest month was October 2026 at 1.08 TWh, and 75 of the 108 months from January 2018 were zero.
This row used to be a modelled 10 TWh a year on a seasonal shape, with no published source behind the figure. That is about 20 times the average above, and about 3 times the wettest year since 2018 (3.38 TWh in 2026, to 22 December).

## Known limitations

- The plant total is measured. The equal split is the treaty's rule for the plant's output, not a record of which country went without, which is why the row is T1b (±50% of `peakGW`) and not T1a.
- Paraguay's half of Yacyretá (shared with Argentina) and the Acaray plant are not in the ONS file, so this is a floor for the country.
- ONS does not say why a plant spilled with turbines idle. Low demand, a transmission limit and capacity held in reserve all count.
- Water the turbines could not have used is not counted, however large the flood.

## Links

- Loader source: [`brazil-hydro.json.ts`](../../src/data/brazil-hydro.json.ts)
- Backfill archive: `data/historical/backfill/*_paraguay_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
