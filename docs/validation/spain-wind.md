# Validation — Spain Wind (`spain-wind`)

Last updated: 2026-12-26 · Sprint: operators' own cut volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `spain-wind`
- **Country:** ESP
- **Tier:** live
- **Kind:** wind
- **Source:** REE I3DIA files: wind that the grid could not take, turned down by the system operator
- **Source URL:** [https://www.esios.ree.es/en/downloads](https://www.esios.ree.es/en/downloads)
- **Loader:** [`spain-grid-cuts.json.ts`](../../src/data/spain-grid-cuts.json.ts)
- **Structural gap:** no
- **Waste status:** measured: REE's orders, per quarter hour.

## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** REE I3DIA files: 1.17 TWh in 2025 (this feed)
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** REE, by APPA: 4.89 TWh of all renewables turned down for the grid in 2025, 3.52 after the day-ahead market and 1.38 in real time; AEE, the wind association: 9.2 TWh of lost wind in 2025, with what plants gave back for balance and offers without a buyer

## Discrepancy analysis

<!-- BEGIN MANUAL -->
REE, the system operator, publishes every change it makes to the day-ahead and real-time programmes, per technology and quarter hour ([I3DIA files, ESIOS archive 32](https://www.esios.ree.es/en/downloads)). This row counts the wind that a line or a voltage limit could not take, cut after the day-ahead market or in real time. In TWh of wind:

| Year | Cut for the grid | Given back for balance, not counted |
|---|---|---|
| 2025 | 1.17 | 5.82 |
| 2026, to 20 December | 1.44 | 9.87 |

**Power given back for balance is not counted** (since 26 December 2026). When REE turns gas plants up for voltage and other grid limits, other plants have to give back as much (codes `ECO*`). They offer a price for that, and REE takes the highest first ([operating procedure 3.2](https://ree.es/sites/default/files/2025-04/PO_3_2_BOE-A-2025-5342.pdf), 6.2.2). Wind farms paid 58 EUR/MWh on average in 2025. A farm that has the wind only loses money by that, so most of this power had been sold and was never there. REE does not count it as lost either. Until 26 December 2026 this row did. Of the 10.1 TWh that wind and solar gave back in 2025, 1.9 had a mean price of zero or below. Part of that was a real loss, and is missing here. The [source log](../data-source-log.md) has the evidence, under "Great Britain, Spain and Poland".

**Against REE's own count.** REE reports every month how much renewable output the grid could not take, after the day-ahead market ([December 2025](https://api.esios.ree.es/documents/3752/download?locale=es): 51.2 GWh). In six months of 2025 and 2026 these files have 97% to 102% of that for wind and solar together. For the whole of 2025 REE says that [96.6%](https://www.ree.es/sites/default/files/2026-07/2307_NP_RRTT_2026.pdf) of the renewable output scheduled in the markets was integrated, and the cuts in these files, wind and solar together, are 3.4% of it. From REE's data APPA has [4.89 TWh for all renewables](https://www.appa.es/wp-content/uploads/2026/02/Informe-anual-Energias-Renovables-2025-EXT.pdf) (pp. 25 and 27). These files have 4.67 for wind and solar.

**Against the wind association.** AEE has [6.93 TWh of wind](https://aeeolica.org/wp-content/uploads/2026/12/AF-Macroeconomico-2026-AEE.pdf) turned down by the operator in 2025. These files have 6.99, if what was given back for balance is counted. With offers that found no buyer AEE speaks of [9.2 TWh of lost wind](https://www.energias-renovables.com/eolica/estos-son-los-retos-e-licos-de-20260415).

**Renewable hybrids** are 1% to 2% of the cuts and 2% of the output. The files name two kinds. With storage they are solar plants with a battery: the output follows the panels', with a second peak just after sunset. They count as solar. The others count as wind, which made 70% of their output in 2026 (least squares on the output of the wind and the solar fleet).

**Generation** is the final programme (P48) in the same files, the schedule after every change: 5.47 TWh in the 30 days to 21 December 2026, so the site shows 1.3% lost. It runs a little above output. The programme had 28.0 TWh of wind from January to May 2026, where REE metered 26.5 ([bulletin for May 2026](https://www.ree.es/sites/default/files/publication/2026/06/downloadable/boletin-mensual-mayo-2026.pdf)). REE counts hybrid plants under their main fuel; with both fuels together the programme was 4.8% higher.

**Not counted:** cheap offers that the day-ahead market did not buy, 7.19 TWh of wind and solar in 2025 by [APPA's count](https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf). No file lists them, and nobody told those plants to stop. Since 25 December 2026 they have rows of their own, as an estimate: [`spain-low-prices-wind`](spain-low-prices-wind.md) and [`spain-low-prices-solar`](spain-low-prices-solar.md).

**Before.** Until 24 December 2026 the region served [another count's](https://alexandredanthine.substack.com/p/five-years-of-spanish-curtailment) rate for 2024 (6.7% of wind) on ENTSO-E generation: 0.33 TWh for the 30 days to 23 December 2026. Then it had both kinds in this table: 0.76 TWh for the 30 days to 20 December. The cuts for the grid come to 0.07.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Files arrive four or five days late, so the window ends that long ago. 2 May and 5 August 2025 are in the archive as workbooks without the zip. The loader skips such a day and works with 28 of 30.
- The panels of wind farms without a battery are counted here, because the files do not split a hybrid plant. They made about 0.46 TWh in 2026 to 20 December.
- ESIOS's firewall refuses about a third of requests at random. The loader asks again up to six times. A build that is still refused serves the last-good snapshot.
- Mainland Spain only. The Canary and Balearic Islands are separate systems with their own regions.
<!-- END MANUAL -->

## Links

- Loader source: [`spain-grid-cuts.json.ts`](../../src/data/spain-grid-cuts.json.ts)
- Backfill archive: `data/historical/backfill/*_spain-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
