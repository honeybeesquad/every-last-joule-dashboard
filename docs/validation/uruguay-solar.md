# Validation — Uruguay Solar (`uruguay-solar`)

Last updated: 2026-12-27 · Sprint: Wind and solar apart · Paper section: Technical Validation §4.2

## Source

- **Region id:** `uruguay-solar`
- **Country:** URY
- **Tier:** live
- **Kind:** solar
- **Source:** ADME, the grid operator: the energy that its dispatch centre kept each solar farm from making, by the hour, from its workbook of operating restrictions
- **Source URL:** [https://www.adme.com.uy/panelControl/ro_excel.php](https://www.adme.com.uy/panelControl/ro_excel.php)
- **Loader:** [`uruguay.json.ts`](../../src/data/uruguay.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 0.52 GWh in September 2026, from 8:00 to 18:00 local time, 3.9% of the 13.2 GWh that wind and solar lost together.

| Plants | How they are known |
|---|---|
| Abril, Albisu, Alto Cielo, Arapey Solar, Asahi, Casalko, Del Litoral, Dicano, El Naranjal, Fenima, La Jacinta, Menafra Solar, Natelu, Petilcoran, Raditon, TS, UTE PTA FV, Vingano, Yarnel | ADME's [forecast of each plant's output in 2025](https://adme.com.uy/db-docs/Docs_secciones/nid_1594/Complemento_informe_PES_nov24_2025_.pdf), tables 1 and 2 |
| Kahirós | "PF" in its name in the workbook, *parque fotovoltaico* |

<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — the operator's own count, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Uruguay ADME restriction workbook"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** ADME's yearly figures are of wind and solar together: 0.267 TWh in 2025
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Uruguay's energy balance for 2024: 0.017 TWh of solar not used

## Discrepancy analysis

New on 2026-12-27. Until then the lost energy of the solar farms was in the row [`uruguay`](./uruguay.md), under wind.

- **The split holds in the workbook itself.** In September 2026 these plants lost energy by day only, and every wind farm that lost any also lost some at night.
- **It fits the country's energy balance.** For [2024](https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/anuario-estadistico-nacional-2025-vol-102/45-energia/4513-balance) that has 1.5 ktoe of solar and 40.5 of wind that were not used, so 3.6% was solar.

## Known limitations

- A new solar farm counts as wind until it is in the list, unless its name in the workbook has PF, FV or Solar in it.
- A month comes about six weeks after its end.
- The marker stands in Paysandú, between the solar farms of Salto and those further south.

## Links

- Loader source: [`uruguay.json.ts`](../../src/data/uruguay.json.ts)
- Backfill archive: `data/historical/backfill/*_uruguay-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
