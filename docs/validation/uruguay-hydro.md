# Validation — Uruguay Hydro (`uruguay-hydro`)

Last updated: 2026-12-25 · Sprint: Output without a region · Paper section: Technical Validation §4.2

## Source

- **Region id:** `uruguay-hydro`
- **Country:** URY
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Salto Grande, yearly reports of the dam's commission (CTM): usable water spilled, half of the mean of the five years with a figure, 2017 to 2024. The other dams publish none, so this is a floor
- **Source URL:** [https://saltogrande.org/memoria_gestion/2024/Memoria_Gestion_2024.pdf](https://saltogrande.org/memoria_gestion/2024/Memoria_Gestion_2024.pdf)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** the commission that runs the dam (CTM) gives the energy that the turbines could have made from the water that it spilled (*energía turbinable vertida*). The dam belongs to Argentina and Uruguay in equal parts, so each has half of the mean, 401 GWh: 200.6 GWh a year.

| Year | Usable water spilled, GWh | Report |
|---|---|---|
| 2017 | 437 | [Memoria 2017](https://saltogrande.org/pdf/Memoria%20Gestion%20Anual%202017%20SG.PDF) |
| 2019 | 132 | [Memoria 2019](https://saltogrande.org/pdf/Memoria_Gestion_2019.pdf) |
| 2020 | 7 | [Memoria 2020](https://saltogrande.org/pdf/Memoria_Gestion_2020.pdf) |
| 2022 | about 230 | [Memoria 2022](https://www.saltogrande.org/pdf/Memoria_Gestion_2022.pdf), p. 36 |
| 2024 | about 1,200 | [Memoria 2024](https://saltogrande.org/memoria_gestion/2024/Memoria_Gestion_2024.pdf), p. 38 |

<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Salto Grande"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Salto Grande's commission: about 1.2 TWh of usable water spilled in 2024, for both countries together
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-25. The country's hydro had no row until then. Uruguay's [energy balance](https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/anuario-estadistico-nacional-2025-vol-102/45-energia/4513-balance) for 2024 has 380 ktoe of hydro energy that was not used, 4.4 TWh. The balance does not say how it is counted. It is seven times the country's half of Salto Grande's figure for that year, so it probably includes water that the turbines could not have taken. It is not used here.

## Known limitations

- The volume changes from year to year by a factor of more than 100, and the row has the mean. It says what is usual, not what happened in the last 30 days.
- No figure was found for the three dams on the Río Negro, so this is a floor.
- The reports of 2018 and 2023 could not be read, and none was found for 2021 and 2025.
- Only the report of 2017 has months, so the volume is spread evenly over the year.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_uruguay-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
