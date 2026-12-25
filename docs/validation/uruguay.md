# Validation — Uruguay (`uruguay`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `uruguay`
- **Country:** URY
- **Tier:** live
- **Kind:** wind
- **Source:** ADME hourly Restricciones Operativas workbook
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

- **TSO annual curtailment (latest published):** 0.407 TWh of wind and solar in 2024 and 0.204 TWh in 2025, the sum of ADME's hourly workbook
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Uruguay's energy balance for 2024: 0.49 TWh of wind and solar not used

## Discrepancy analysis

ADME's hourly workbook adds up to 0.407 TWh of wind and solar cut in 2024 and 0.204 TWh in 2025. The sums are in [`docs/research/2026-05-08-uruguay-adme-annual-floor.md`](../research/2026-05-08-uruguay-adme-annual-floor.md), and `scripts/research/uruguay-adme-annual-floor.ts` makes them.

- **Other counts agree.** Uruguay's [energy balance](https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/anuario-estadistico-nacional-2025-vol-102/45-energia/4513-balance) for 2024 has 40.5 ktoe of wind and 1.5 of solar that were not used, 0.49 TWh. A [university monitor](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/7858/Monitor-Junio-2026.pdf) has 14.4 GWh for June 2026. The row had 13.2 GWh for September 2026 and 25.4 for October.
- **Corrected on 2026-12-25.** This page gave about 0.108 TWh for 2024 and almost nothing for 2025. Nothing in the repository reproduces those figures, and the workbook and the balance both contradict them, so they were dropped.
- **Still open.** The rows stay out of the measured floor (`data/source-verified-floor/`) until someone confirms that the workbook's columns hold energy cut. The balance makes that likely.

## Known limitations

ADME publishes the current restriction-status table in quasi-real time, but the control-panel restriction workbook is month-complete DTE data. This is measured TSO data, not a modelled shape, but freshness is monthly rather than sub-hourly.

## Links

- Loader source: [`uruguay.json.ts`](../../src/data/uruguay.json.ts)
- Backfill archive: `data/historical/backfill/*_uruguay_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
