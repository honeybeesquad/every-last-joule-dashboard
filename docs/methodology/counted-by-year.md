# Lost wind, solar and hydro by year, as counted

Last updated: 2026-12-26

[`data/historical/counted-by-year.csv`](../../data/historical/counted-by-year.csv) has 86 yearly figures for 18 grids, 2020 to 2025. Each is energy that a grid operator, a regulator, a market monitor or, for Ontario's hydro, the producer counted as lost. None is an estimate of ours. The [history page](https://www.everylastjoule.com/history) leads with them.

## Why

The page used to lead with the hourly reconstruction, which is output times one rate for all years. It rises by 37% from 2020 to 2025, because the output of those regions rose. It cannot show that a grid turns more or less of its output away. The counts can: on the eight grids that have one for every year, the loss went from 15.7 to 38.7 TWh, 2.5 times as much.

## The rule

A figure is in the file when all of this is true:

- **It is energy.** Not a share, not a capacity, and not a share times the output.
- **A body with the data counted it:** see the column `counted_by`. What a think tank, a trade body or a firm estimated is not in it.
- **It covers the calendar year.** Fiscal years and market years are out.
- **Every year of a grid counts the same thing,** or the row says what changed.

A year without a figure has no row. The total on the page is only for the grids with a figure for every year, so it cannot grow because a grid was added.

## What each grid counts

| Grid | Years | Source | Counted by us from the operator's files, or printed |
|---|---|---|---|
| Great Britain, wind | 2020 to 2025 | NESO, [Wind BOA Volumes](https://www.neso.energy/data-portal/wind-bmu-boa-volumes) | Files, by half hour |
| Germany | 2020 to 2025 | Bundesnetzagentur | Printed |
| Eastern Australia | 2020 to 2025 | AEMO, [DISPATCHREGIONSUM](https://nemweb.com.au/Data_Archive/Wholesale_Electricity/MMSDM/) | Files, by five minutes |
| Spain, mainland | 2020 to 2025 | REE, [I3DIA](https://www.esios.ree.es/en/downloads) | Files, by quarter hour, and by the hour until 23 May 2022 |
| California | 2020 to 2025 | California ISO | Printed |
| Ireland and Northern Ireland | 2020 to 2025 | EirGrid and SONI | Printed |
| Italy | 2020 to 2025 | ARERA | Printed |
| New York | 2020 to 2025 | New York ISO | Printed |
| Brazil, wind | 2022 to 2025 | ONS, constrained-off files | Files, by half hour |
| Chile | 2022 to 2025 | Coordinador Eléctrico Nacional | 2025 from its files, before that printed by others |
| France | 2024 and 2025 | RTE | Printed, and RTE's own estimate |
| Alberta | 2022 to 2025 | Market Surveillance Administrator | Printed |
| Poland | 2024 and 2025 | PSE | 2025 from its files, 2024 printed by the regulator |
| Netherlands | 2022 to 2025 | TenneT | Printed. TenneT calls it a proxy |
| New England | 2021 to 2025 | ISO New England's market monitor | Printed |
| Brazil, hydro with all of Itaipu | 2020 to 2025 | ONS, [Energia Vertida Turbinável](https://dados.ons.org.br/dataset/energia-vertida-turbinavel) | Files, by plant and hour |
| Ontario, hydro | 2020 to 2025 | Ontario Power Generation | Printed |
| China | 2020 | National Energy Administration | Printed |

What a count takes in and leaves out is in the column `counts`, and every figure has the address and the page of its source. Printed figures were read twice.

Where the operator's files have the hours (Great Britain, eastern Australia, Spain, Brazil and Poland), the dataset has [every hour](counted-by-hour.md) too.

**The grids count different things, so compare a grid with itself and not with another.** Germany, Spain, Ireland, Italy and Great Britain count what was turned down for the grid or the system. Eastern Australia, California and New York also count what the market's dispatch turned down by price. France and the Netherlands count mostly stops because of a low price.

## Where a series changes

- **Germany:** new rules since 1 October 2021 ("Redispatch 2.0") put renewables into the same redispatch as other plants. The report on 2021 still counts the whole year in the old way. The split by fuel is not printed for 2022 and 2023, so all years have the total of all renewables, with some 1% of biomass, gas and hydro. That is why 2025 is 99 GWh higher here than in the [counted total for 2025](../validation/annual-floor-2025.md).
- **Solar comes in later** in the Republic of Ireland (from 2023), in New York (from 2022) and in New England (from December 2023). The first figures are small: 48 GWh for the whole island of Ireland in 2023, 0.08 for New York in 2022, and 0.8 for New England's one month.
- **Italy:** the solar of 2021 is worked out. The report on 2022 says that 2022's 3.4 GWh were about 22% less.
- **Brazil's wind** is ONS's final figure, which is lower than its first estimate: 18.4 and 22.5 TWh in 2025, and 5.3 and 8.0 in 2024. A part of the rise is only better counting, and all four years are too low. ONS counts a loss only for plants with a valid reference, and that covers 61% of the output in half hours without a limit in 2022, 70% in 2023, 73% in 2024 and 89% in 2025. The final figure also stops at the availability that plants declare, which was often too low in the first years. And since 1 August 2025 it counts a part of the loss at plants that ran well below their limit, where it had counted none. With that rule for all years, 2024 would have 6.2 TWh and 2025 19.5. See the [page on Brazil](../validation/brazil-ons-annual-floor-2025.md). ONS is calculating September 2023 to 10 February 2025 anew, for March 2027. Its solar files start in April 2024, so solar has one whole year only and is not here.
- **Chile, 2024:** the operator's 5,909 GWh is from a newspaper. Ember, from the operator's data, has 5,642.
- **Spain:** REE's archive lacks 8 January 2022, and in 2024 the real-time cuts of 4 to 6 January, an hour of 31 March and all of 9 November.

## What is not in it

- **China since 2021.** The energy regulator publishes the share of the output that was used. For 2025 that comes to about 132 TWh of wind and solar, 3.4 times the eight grids together. It is worked out from a rate, so it is not in the file.
- **The US Plains and the US Midwest:** their market monitors print shares or averages by season, not a volume for the calendar year.
- **Texas:** its operator's record of every plant gives 5.75 TWh of wind and 4.21 of solar for 2025 (`scripts/research/ercot_loss_by_plant.py`, read in December 2026). It is not in the total yet.
- **India, Japan, Pakistan, South Africa, Argentina, Greece and Sweden:** a fiscal year, some months, or an estimate by others.
- **Kenya, Cyprus and Paraguay** have a count for 2025 only.

[`2025-outside.csv`](../../data/source-verified-floor/2025-outside.csv) has the figures and the reasons.

## Checks

- `tests/research/counted-by-year.test.ts` makes the file again from the committed tables. It also holds 2025 against `data/source-verified-floor/2025.csv`, which was put together apart from this.
- `tests/history-page.test.ts` checks that the page prints what the file has.
- The operators' files are read with the site's own loaders where a loader reads the same files, so a cut means the same here as on the site.
- Someone else's count, for years before 2025: for Great Britain 4.3 TWh in 2023 and 8.3 in 2024 (the Renewable Energy Foundation, [quoted here](https://scotlandagainstspin.org/2025/01/discarded-wind-energy-increases-by-91-in-2024-ref/)), where the file has 4.30 and 8.33. For eastern Australia 4.5 TWh in 2024 ([WattClarity](https://wattclarity.com.au/articles/2025/02/keeping-up-with-the-curtailment-2024-a-little-too-much-or-much-ado-about-nothing/)), where it has 4.49. For Spain and Brazil no count of the same cuts was found for a whole earlier year.

## To make it again, or to add a year

```sh
npx tsx scripts/research/operator-calendar-year.ts 2024     # Great Britain, Spain, Poland, Australia: some 150 MB of downloads a year
node scripts/research/brazil-ons-calendar-year.mjs 2024     # Brazil's wind and solar
npx tsx scripts/research/brazil-ons-hydro-spill.ts 2018 2026
npx tsx scripts/research/counted-by-year.ts                 # puts all of it together
```

Printed totals are typed into `docs/research/2026-12-26-published-volumes-by-year.csv`. The operators revise their files, so the dates in the names of the tables say when each was made. For 2026, first add the year to the [counted total](../../data/source-verified-floor/README.md), and then set `LAST_YEAR` in the script.
