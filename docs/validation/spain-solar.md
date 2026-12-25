# Validation — Spain Solar (`spain-solar`)

Last updated: 2026-12-25 · Sprint: operators' own cut volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `spain-solar`
- **Country:** ESP
- **Tier:** live
- **Kind:** solar
- **Source:** REE I3DIA files: solar turned down by the system operator, for grid limits and for balance
- **Source URL:** [https://www.esios.ree.es/en/downloads](https://www.esios.ree.es/en/downloads)
- **Loader:** [`spain-esios.json.ts`](../../src/data/spain-esios.json.ts)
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

- **TSO annual curtailment (latest published):** REE I3DIA files: 7.70 TWh in 2025 (this feed)
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** APPA: 12.50 TWh of wind and solar panels cut by the operator in 2025, where these files have 12.44, or 12.52 with the cuts after dark

## Discrepancy analysis

<!-- BEGIN MANUAL -->
REE, the system operator, publishes every change it orders to the day-ahead and real-time programmes, per technology and quarter hour ([I3DIA files, ESIOS archive 32](https://www.esios.ree.es/en/downloads)). Two kinds of cut are counted, in TWh of solar:

| Year | For the grid | For balance | Total |
|---|---|---|---|
| 2025 (363 of 365 days) | 3.49 | 4.22 | 7.70 |
| 2026, to 20 December | 6.72 | 4.78 | 11.50 |

**Solar panels after dark are left out.** Panels sell some output for hours when the sun is down, and REE cuts most of it for balance: 0.08 TWh in 2025 and 0.06 in 2026 to 20 December, most of it from October to March. They could not have made that energy, so nothing was lost. The loader counts panels as zero, in the cuts and in the output, while the sun is more than 4 degrees below the horizon on the whole mainland. Solar thermal plants and solar plants with a battery do run after dark, and stay in.

**Renewable hybrids** are 1% of the cuts and 2% of the output. The files name two kinds. With storage they are solar plants with a battery: the output follows the panels', with a second peak just after sunset. They count as solar. The others count as wind, which made 70% of their output in 2026 (least squares on the output of the wind and the solar fleet).

**Cuts for balance are waste too.** REE turns gas plants up for voltage and other grid limits, and wind and solar down by the same amount to make room (codes `ECO*`). Plants offer a price for this. The energy is lost all the same: in every month of 2026 the final programme (P48) for wind and for solar ended below the level these cuts had left it at, so it was not sold again later in the day.

**Against other counts.** For wind and solar panels together both kinds come to 12.44 TWh in 2025, or 12.52 with the cuts to panels after dark (the rest of the solar is solar thermal). The trade body APPA has [12.50](https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf) for the same, 11.41 of it after the day-ahead market and 1.09 in real time. For 2026 it speaks of [about 29 TWh](https://www.democrata.es/en/economy/appa-warns-that-spills-slow-down-renewables-in-2026-and-leave-40-twh-unused/) of technical cuts. These files have 21.1 for wind and solar panels and 27.3 for all renewables, to 20 December, both with the cuts after dark. The study with that year's parts is not out yet. The operator's own figure leaves out the cuts for balance: 4.9 TWh in 2025 ([APPA's 2025 report](https://www.appa.es/wp-content/uploads/2026/02/Informe-anual-Energias-Renovables-2025-EXT.pdf)), where the cuts for the grid come to 4.7 here.

**Generation** is the final programme (P48) in the same files, the schedule after every cut: 3.39 TWh in the 30 days to 20 December 2026, so the site shows 13.4% lost. It runs a little above output. The programme had 22.2 TWh of solar from January to May 2026, where REE metered 21.4 ([bulletin for May 2026](https://www.ree.es/sites/default/files/publication/2026/06/downloadable/boletin-mensual-mayo-2026.pdf)). REE counts hybrid plants under their main fuel; with both fuels together the programme was 4.8% higher.

**Not counted:** cheap offers that the day-ahead market did not buy, 7.19 TWh of wind and solar in 2025 by [APPA's count](https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf). No file lists them, and nobody told those plants to stop. Since 25 December 2026 they have rows of their own, as an estimate: [`spain-low-prices-wind`](spain-low-prices-wind.md) and [`spain-low-prices-solar`](spain-low-prices-solar.md). Until 24 December 2026 the region served [another count's](https://alexandredanthine.substack.com/p/five-years-of-spanish-curtailment) rate for 2024 (3.9% of solar) on ENTSO-E generation: 0.13 TWh for the 30 days to 23 December 2026. REE's cuts for the newest 30 days come to 0.46.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Files arrive four or five days late, so the window ends that long ago. 2 May and 5 August 2025 are in the archive as workbooks without the zip. The loader skips such a day and works with 28 of 30.
- Solar thermal is included, and so are solar plants with a battery. The panels of wind farms without a battery (about 0.5 TWh a year) are in the wind row.
- ESIOS's firewall refuses about a third of requests at random. The loader asks again up to six times. A build that is still refused serves the last-good snapshot.
- Mainland Spain only. The Canary and Balearic Islands are separate systems with their own regions.
<!-- END MANUAL -->

## Links

- Loader source: [`spain-esios.json.ts`](../../src/data/spain-esios.json.ts)
- Backfill archive: `data/historical/backfill/*_spain-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
