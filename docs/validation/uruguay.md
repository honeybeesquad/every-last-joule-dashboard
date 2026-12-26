# Validation — Uruguay Wind (`uruguay`)

Last updated: 2026-12-27 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `uruguay`
- **Country:** URY
- **Tier:** live
- **Kind:** wind
- **Source:** ADME, the grid operator: the energy that its dispatch centre kept each wind farm from making, by the hour, from its workbook of operating restrictions
- **Source URL:** [https://www.adme.com.uy/panelControl/ro_excel.php](https://www.adme.com.uy/panelControl/ro_excel.php)
- **Loader:** [`uruguay.json.ts`](../../src/data/uruguay.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** 0.267 TWh of wind and solar in 2025, ADME's data in the Catholic University's monthly reports. Our own sum of ADME's workbook has 0.407 TWh for 2024, without some plants
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Uruguay's energy balance for 2024: 0.47 TWh of wind not used

## Discrepancy analysis

In May 2026 ADME's hourly workbook was added up to 0.407 TWh of wind and solar cut in 2024 and 0.204 TWh in 2025. Both are too low. The sums are in [`docs/research/2026-05-08-uruguay-adme-annual-floor.md`](../research/2026-05-08-uruguay-adme-annual-floor.md), and `scripts/research/uruguay-adme-annual-floor.ts` makes them.

- **Other counts agree.** Uruguay's [energy balance](https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/anuario-estadistico-nacional-2025-vol-102/45-energia/4513-balance) for 2024 has 40.5 ktoe of wind and 1.5 of solar that were not used, 0.49 TWh. A [university monitor](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/7858/Monitor-Junio-2026.pdf) has 14.4 GWh for June 2026. The row had 13.2 GWh for September 2026 and 25.4 for October.
- **Corrected on 2026-12-25.** This page gave about 0.108 TWh for 2024 and almost nothing for 2025. Nothing in the repository reproduces those figures, and the workbook and the balance both contradict them, so they were dropped.
- **Why they are too low.** Until 2026-11-21 the code turned "Peralta" into "ralta", so the plants of that name were never found, and its list lacked Juan Pablo Terra. The dashboard's loader has both now.
- **A better figure for 2025: 267 GWh.** The Catholic University's monthly monitor has ADME's figure for every month of 2025 ([December](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/7083/Monitor-Diciembre-2025.pdf), p. 8), and they add up to that. The months are in the [source log](../data-source-log.md).
- **Wind farms only since 2026-12-27.** Until then the row held the solar farms too. They have a row of their own now, [`uruguay-solar`](./uruguay-solar.md), which says how the plants are told apart. In September 2026 the wind farms lost 12.7 GWh and the solar farms 0.5.
- **An hour earlier since 2026-12-27.** The workbook names each hour by its end, and the site took that for the start.
- **What the workbook holds is settled.** ADME's annual report calls it wind and solar energy not supplied because of operational restrictions ([2025](https://adme.com.uy/db-docs/Docs_secciones/nid_526/Informe_Anual2025_ADME_2026.pdf), annex II, pp. 25 and 26). The monitor defines it as what the plants could have made, but did not because the dispatch centre asked.
- **Still open.** The country stays out of the counted total for 2025 (`data/source-verified-floor/`) until the workbook is added up again with all plants. That needs a network that reaches adme.com.uy.

## Known limitations

ADME publishes the current restriction-status table in quasi-real time, but the control-panel restriction workbook is month-complete DTE data. This is measured TSO data, not a modelled shape, but freshness is monthly rather than sub-hourly. A month comes about six weeks after its end.

## Links

- Loader source: [`uruguay.json.ts`](../../src/data/uruguay.json.ts)
- Backfill archive: `data/historical/backfill/*_uruguay_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
