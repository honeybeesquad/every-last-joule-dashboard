# Validation: renewable energy lost in 2025, as officially counted

Last updated: 2026-12-30

[`data/source-verified-floor/2025.csv`](../../data/source-verified-floor/2025.csv) has 72 rows: 97.6 TWh in 16 countries, of which 75.4 is wind and solar, 21.8 hydro and 0.4 geothermal. The rule for what counts is in the [README](../../data/source-verified-floor/README.md) beside it. 74.5 TWh are added up from the operators' own files. The other 23.0 are yearly totals that an official body printed.

## Added up from the operators' files

| Country | TWh | File | What is added up | Not in it | Someone else's count |
|---|---:|---|---|---|---|
| Brazil, wind and solar | 23.54 | ONS, [constrained-off](https://dados.ons.org.br/dataset/restricao_coff_eolica_usi) | What the plants could have made less what they made, in half hours with a limit, by ONS's final figure. See [the page on Brazil](brazil-ons-annual-floor-2025.md) | Plants without valid wind, sun or availability data, and output above what a plant had declared available | 28.52 by ONS's own first estimate, which was 37.2 in September, before ONS rewrote its files. 4,021 MW on average, or 35.2 TWh, by [Volt Robotics](https://agenciainfra.com/blog/wp-content/uploads/2026/01/VoltRobotics_AnaliseCurtailment_Balanco-2025_Janeiro-2026.pdf), also from the files as they were |
| Brazil, hydro | 20.94 | ONS, [Energia Vertida Turbinável](https://dados.ons.org.br/dataset/energia-vertida-turbinavel) | Water spilled that idle turbines could have used, by plant and hour, with half of Itaipu | Water that full turbines could not have used | 2.4 GW on average ([CNN Brasil](https://www.cnnbrasil.com.br/infra/brasil-desperdica-energia-hidreletrica-equivalente-a-uma-jirau-por-ano/)). The file gives 2.39 |
| Paraguay, hydro | 0.03 | The same | The other half of Itaipu | The country's other dams | |
| Spain, mainland | 4.67 | REE, [I3DIA](https://www.esios.ree.es/en/downloads), sheets 03 and 08 | Wind, solar and hybrids turned down for limits in the grid, after the day-ahead market (3.43) or in real time (1.24) | What plants gave back for balance (see below), offers that found no buyer, solar panels after dark | 3.52 and 1.38 for all renewables (REE, in [APPA's yearly report](https://www.appa.es/wp-content/uploads/2026/02/Informe-anual-Energias-Renovables-2025-EXT.pdf), pp. 25 and 27) |
| Great Britain, wind | 10.23 | NESO, [Wind BOA Volumes](https://www.neso.energy/data-portal/wind-bmu-boa-volumes) | Bids and offers that NESO accepted, net, by farm and half hour | Solar, cuts by the local networks, stops at negative prices | 10.2 ([Montel](https://theenergyst.com/record-wasted-wind-could-have-powered-every-home-in-london-in-2025/)) |
| Australia, eastern market | 7.43 | AEMO, [DISPATCHREGIONSUM](https://nemweb.com.au/Data_Archive/Wholesale_Electricity/MMSDM/) | What the weather allowed less what the dispatch set, by state and five minutes | Western Australia, the Northern Territory, rooftops | About 7, 52% of it solar ([Rystad, in PV Tech](https://www.pv-tech.org/utility-scale-solar-wind-curtailment-exceeds-7twh-nem-2025/)). The files give 52.0% |
| Chile | 6.03 | Coordinador Eléctrico Nacional | See [the page on Chile](chile-cen-annual-floor-2025.md) | Hydro | |
| Poland | 1.38 | PSE, [poze-redoze](https://raporty.pse.pl/) | Non-market redispatch, by quarter hour | Cuts by the distribution companies, stops at negative prices | 1,376 GWh ([Forum Energii](https://www.gramwzielone.pl/energia-sloneczna/20369542/wylaczenia-fotowoltaiki-w-polsce-przybieraja-na-sile)). The file gives 1,377 |
| Cyprus, solar | 0.31 | EAC, [daily reports](https://www.eac.com.cy/EL/RegulatedActivities/Distribution/DistributionSystemOperation/Pages/res-e_curtailments.aspx) | The curtailed energy of each day's report | Rooftop systems, plants on the transmission grid | 306 GWh ([Cyprus Mail](https://cyprus-mail.com/2026/03/19/why-cyprus-wastes-nearly-half-its-solar-energy-and-what-battery-storage-could-fix)). The reports give 307 |

- **Great Britain, Spain, Poland and Australia:** [`scripts/research/operator-calendar-year.ts`](../../scripts/research/operator-calendar-year.ts) reads the files and writes a [table by region and month](../research/2026-12-26-operator-calendar-year-2025.csv). It covers all 365 days of each. The year is in the operator's own time.
- **Spain:** when REE turns gas plants up for the grid, other plants buy back power that they had sold: 10.14 TWh of wind and solar in 2025. The trade bodies APPA and AEE count that as lost. REE does not, and wind farms paid 58 EUR/MWh on average for it, which only pays for power that they would not have made. The evidence is in the [source log](../data-source-log.md), under "Great Britain, Spain and Poland".
- **Brazil's hydro:** [`scripts/research/brazil-ons-hydro-spill.ts`](../../scripts/research/brazil-ons-hydro-spill.ts), with [its own note](../research/2026-12-24-brazil-ons-usable-hydro-spill.md). Every hour of 2025 has rows for every basin, but not for every plant. ONS's files lack Santo Antônio do Jari and Cachoeira Caldeirão, on the lower Amazon, from 23 to 29 October, and Juruena, on the Teles Pires, until 3 September. So these two basins may have lost a little more.
- **Cyprus:** 356 daily reports, typed into [a table](../research/2026-12-26-cyprus-curtailment-days-2025.csv). Each report gives the lost energy and its share of what the plants could have made. From these two follows a likely output for every day, so no digit was misread by much. There is no report for 22 and 23 January, 17, 22 and 25 July, and 6, 9, 10 and 15 December. These days count as zero.

## Totals that an official body printed

The figures are in [a table](../research/2026-12-26-published-volumes-2025.csv), each with its page. All were read twice.

| Country | TWh | Source | What it counts |
|---|---:|---|---|
| Germany | 9.28 | The regulator, [SMARD](https://www.smard.de/page/en/topic-article/5892/220534/volume-of-measures-stable-in-the-year-as-a-whole) | Output turned down for limits in the transmission and distribution grids: 3.35 of wind at sea, 3.23 of wind on land and 2.70 of solar. Not the stops at negative prices |
| United States, California | 3.77 | CAISO, [key statistics](https://www.caiso.com/documents/key-statistics-dec-2025.pdf) | Wind and solar together, twelve monthly totals. What the market's dispatch turns down by price is in it |
| France | 2.96 | RTE, [Bilan électrique 2025](https://assets.rte-france.com/analyse-et-donnees/2026-03/BE2025%20-%20Rapport%20Complet.pdf), pp. 36, 41 and 45 | 1.3 of wind on land and 1.6 of solar, most of it stopped by the owners at negative prices. These two are RTE's estimates, and take in what RTE ordered down. The other 0.06 is wind at sea that RTE ordered down |
| Ireland and Northern Ireland | 2.32 | EirGrid and SONI, [report for 2025](https://cms.eirgrid.ie/sites/default/files/publications/Annual-Renewable-Constraint-and-Curtailment-Report-2025-V1.0.pdf), pp. 21 to 25 | Wind and solar turned down for the system as a whole or for a limit in the grid: 1.64 in Ireland and 0.68 in Northern Ireland, which is in the total of the United Kingdom |
| Canada, Alberta | 1.47 | Market Surveillance Administrator, [Q4 2025](https://www.albertamsa.ca/assets/Documents/Wholesale-Market-Report-Q4-2025.pdf), p. 55 | Wind and solar held back by limits in the grid. The operator's 1.28 count the energy of all plants that a limit displaced |
| Netherlands | 1.03 | TenneT, [Annual Market Update 2025](https://tennet-drupal.s3.eu-central-1.amazonaws.com/default/2026-04/Annual%20Market%20Update%202025.pdf), p. 26 | Wind and solar offered in the day-ahead market at -500 to 0 EUR/MWh, and not taken because the price was lower. TenneT calls it a proxy |
| Italy | 0.85 | ARERA, [301/2026](https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf), pp. 17 and 18 | Output that the grid operator Terna ordered down on the high-voltage grids: wind 0.64, solar 0.16, run-of-river 0.05 |
| Canada, Ontario's hydro | 0.75 | Ontario Power Generation, [for the regulator's account](https://www.rds.oeb.ca/CMWebDrawer/Record/939521/File/document) | Water spilled at the regulated plants because supply was larger than demand |
| Kenya | 0.40 | EPRA, [January to June](https://www.epra.go.ke/sites/default/files/2025-09/Statistics-Report-June-2025-Web.pdf), p. 20, and [July to December](https://www.epra.go.ke/sites/default/files/2026-03/Biannual%20Statistics%20Report%202025-2026.pdf), p. 15 | Steam vented when geothermal plants were turned down, 0.39, and wind |
| United States, New England | 0.12 | ISO New England's market monitor, [report for 2025](https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf), p. 76 | Wind, solar and run-of-river plants that take a limit from the dispatch |
| United States, New York | 0.10 | NYISO, [2025 NYCA renewables](https://www.nyiso.com/documents/20142/29609937/2025-NYCA-Renewables-Presentation.pdf/eec3027f-e47a-92e9-4b33-d83e4c547cc6), pp. 28 and 32 | Wind and large solar: forecast output less the limit that the dispatch set |

## Before you use the total

- **Brazil's count is low, and it will change.** ONS publishes a first estimate and a stricter final figure, and the count has the final one, which is 5.0 TWh lower. ONS also rewrote its files in December 2026 and leaves out plants without valid data. That took 8.7 TWh off the first estimate. It is also calculating January and early February 2025 anew, for March 2027. The [page on Brazil](brazil-ons-annual-floor-2025.md) has the evidence.
- **It is a floor.** Where no official body has counted, there is no row. The largest gap is China: its official rates and output come to about 132 TWh of wind and solar, but no volume is published. This and the other known gaps are in [2025.md](../../data/source-verified-floor/2025.md), under "Known, but not counted here".
- **The causes differ from country to country.** Most bodies count only what they ordered. The totals of France and the Netherlands are mostly stops because of a low price, and in Australia, California, New York and New England the dispatch turns plants down by price. A country that seems to lose less may only count less.
- **Nobody can meter energy that was never made.** Each count sets what the plants made against what the weather allowed or what they had announced. In Great Britain it is what they had announced, and [Bloomberg found in 2024](https://www.bnnbloomberg.ca/why-wind-farms-are-getting-paid-millions-to-turn-off-1.2029637) that about a third of the wind farms it checked had overstated that by at least 10%.
- **Nothing is in it twice.** Itaipu is in halves. NESO's file has no farm in Northern Ireland. `caiso`, `alberta` and `netherlands` have wind and solar together, and no other row for the same plants.
- **It does not match the site.** The site shows the last 30 days, with estimates for places that are missing here. For the Netherlands it uses [a wider count](netherlands-wind.md).

## Bad-conversions check

The five in the [tier guide](../methodology/tier-classification-guide.md#bad-conversions-you-must-reject):

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | Deviations from a schedule used as curtailment | no | Every source counts output that was turned down or switched off, or water spilled. What Spain's plants bought back of their own schedule is not in it |
| 2 | Capacity at risk used as energy | no | Every volume is energy |
| 3 | A percentage without the output | no | No row is a percentage, not even one with the output known |
| 4 | Blank treated as zero | in Brazil's wind and solar, by the operator | ONS counts a plant without valid wind, sun or availability data as if it had lost nothing. By the share of the output that it covers, that makes the final figure some 6 TWh too low. Elsewhere no: the scripts stop at a missing day or month. For ONS's spill they allow two days in a year for a basin, and 2025 lacks none. The plants that ONS's files lack are named above and in the rows. NESO and PSE list only the cuts, so a gap in their files would look like a quiet day; their totals agree with the counts of others. In Cyprus the nine days without a report count as zero |
| 5 | A modelled fallback called a measurement | no | No row is an estimate of ours. Where the official count is itself an estimate, the table above says so |

## The size, checked against the IEA

The IEA puts the technical curtailment of wind and solar in key markets at almost 200 TWh in 2025 ([Renewables 2026](https://www.iea.org/files/5a08feca-f5fe-4754-87b6-24860baca9c7/Renewables2026.pdf), p. 11). China's 132 by its official rates, and the 48 here for Brazil, Great Britain, Germany and Spain, come to about 180. That only shows that the size is right: we have no volumes by country from the IEA.

## Changes

**2026-12-30.** From 102.6 to 97.6 TWh. Brazil's wind and solar went from 28.5 to 23.5, because the count takes ONS's final figure in place of its first estimate. No other row changed.

**2026-12-26.** From 18 rows and 43.2 TWh, which were Brazil's wind and solar and Chile, to 72 rows and 102.6 TWh. Chile's two rows did not change. Brazil's wind and solar went from 37.2 to 28.5 TWh, because ONS rewrote its files.
