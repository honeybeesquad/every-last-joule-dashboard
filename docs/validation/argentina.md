# Validation — Argentina (`argentina`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `argentina`
- **Country:** ARG
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Argentina's atomic energy commission (CNEA), from the daily reports of the grid operator CAMMESA: 403 GWh of wind and solar output that the grid could not take in 2023, spread evenly over the year. The output is CAMMESA's, by 5 minutes
- **Source URL:** [https://nuclea.cnea.gob.ar/server/api/core/bitstreams/1233a1d6-c96c-4b09-9a3f-933a5ece6a0d/content](https://nuclea.cnea.gob.ar/server/api/core/bitstreams/1233a1d6-c96c-4b09-9a3f-933a5ece6a0d/content)
- **Loader:** [`argentina.json.ts`](../../src/data/argentina.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Lost energy:** 403 GWh in 2023 (CNEA, *Boletín Energético* 56, January 2026, p. 25), the one yearly total that could be read. The row has the same share of it on every day, and divides it into wind and solar as in the months since September 2025.
- **Output:** CAMMESA's wind and solar output by 5 minutes, for the last 30 days. Its feed answers only in Argentina, so a relay writes it to [`argentina-cammesa.csv`](../../data/historical/argentina-cammesa.csv) every day.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Argentina"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | 0.403 (2023) | | CNEA, from CAMMESA's daily reports |

## Published anchors

- **TSO annual curtailment (latest published):** CNEA from CAMMESA's daily reports, 2023: 403 GWh of wind and solar output restricted
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** CAMMESA by month, as the press quotes it: about 308 GWh for six of the seven months from September 2025 to March 2026

## Discrepancy analysis

Until 2026-12-26 this row was the country's wind and said that its waste is unpublished, because the operator's restrictions need a registered agent. That was wrong. CAMMESA has them in a [monthly report and a database](https://cammesaweb.cammesa.com/2020/09/15/informe-mensual-generacion-renovable-variable/) that anyone can download, up to August 2026 on the day of writing. The files are on a server that this work could not reach, so the row uses the figures that others print from them.

**The level.** The bulletin says that 2023 was the highest of 2022 to 2024. Its table with the three years is a picture, which could not be read. The row keeps the figure of 2023, because the months since then are no lower. The [trade press](https://econojournal.com.ar/renovables-te/cuales-son-los-parques-eolicos-y-solares-que-redujeron-despacho-de-energia-por-falta-de-transporte-electrico/) gives CAMMESA's count for some months, in GWh:

| Sep 2025 | Oct | Nov | Dec | Jan 2026 | Feb | Mar |
|---:|---:|---:|---:|---:|---:|---:|
| 22.0 | 64.1 | 40.8 | 54.6 | not printed | 35.1 | 91.6 |

The six add up to 308 GWh. The other six months of the year to March 2026 are not printed, except that May and June 2025 were the lowest.

**Wind or solar.** In 2023 nearly all of it was wind, in Patagonia. Since then solar plants in Cuyo, in the west, have been cut more and more. Cuyo had 132 of the 244 GWh in the five months that are split by region. Its plants are solar, so solar had at least 54% there. The row shows the last 30 days, so it uses this division and not that of 2023.

**Another figure for 2023.** A box in the same article of the bulletin has 445 GWh, 415 of it wind. It does not say why the two differ. The row uses the lower one.

## Known limitations

- The figure is of 2023 and even over the year. By the months above, December loses more than an average month: 54.6 GWh in 2025, where the row shows 33 for 30 days.
- The hours are not published. The solar part follows a typical solar day, and the wind part is even.
- To renew: with CAMMESA's monthly files the row can have each month's own volume, by region and fuel.

## Links

- Loader source: [`argentina.json.ts`](../../src/data/argentina.json.ts)
- Backfill archive: `data/historical/backfill/*_argentina_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
