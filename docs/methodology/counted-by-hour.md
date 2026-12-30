# Lost wind, solar and hydro by hour, as counted

Last updated: 2026-12-30

[`data/historical/counted-by-hour.parquet`](../../data/historical/counted-by-hour.parquet) has the energy that five grid operators turned away in each hour from 2020 to 2025: 1,776,508 hours in 50 regions of Great Britain, Spain, Poland, eastern Australia and Brazil. Every figure is a sum of the operator's own. The [history page](https://www.everylastjoule.com/history) draws the average day of each year from it. The columns are in the [schema](../../dataset/SCHEMA.md).

## Why

The dataset already had an hourly archive, [`curtailment_backfill.parquet`](historical-backfill.md). It is output times one rate, so in it the loss rises and falls with the output, and no windy or sunny hour is free of it. The counts look different. Spain is in both files:

| Spain, 2025 | Output times a rate | Counted |
|---|---:|---:|
| Energy lost | 9.0 TWh | 4.7 TWh |
| Share of it in the tenth of the hours with the most | 18% | 62% |
| Month with the most | January | July |

Hour by hour, the two go together only loosely: a correlation of 0.39, and 0.14 between the days. The old archive also has nothing for Great Britain, Australia and Brazil. To know when power is turned away, for a battery, a pump or a data centre, take the counted hours.

## Where the hours come from

| `system` | Operator and file | In its files | Hours here since | What an hour is |
|---|---|---|---|---|
| `great-britain` | NESO, [Wind BOA Volumes](https://www.neso.energy/data-portal/wind-bmu-boa-volumes) | Half hours, by wind farm | January 2020 | Bids and offers that NESO accepted from wind farms, net |
| `spain` | REE, [I3DIA](https://www.esios.ree.es/en/downloads) | Quarter hours, and hours until 23 May 2022 | January 2020 | Wind and solar turned down for limits in the grid, after the day-ahead market and in real time |
| `poland` | PSE, [poze-redoze](https://raporty.pse.pl/) | Quarter hours | 24 September 2024 | Wind and solar turned down on PSE's order, for balance or for the network |
| `eastern-australia` | AEMO, [DISPATCHREGIONSUM](https://nemweb.com.au/Data_Archive/Wholesale_Electricity/MMSDM/) | Five minutes, by state | January 2020 | What the wind or sun allowed, less what the dispatch set |
| `brazil-wind` | ONS, [constrained-off files](https://dados.ons.org.br/dataset/restricao_coff_eolica_usi) | Half hours, by plant | October 2021 | What the plants could have made, less what they made, while a limit was set, by ONS's final figure |
| `brazil-solar` | ONS, the same for solar | Half hours, by plant | April 2024 | The same |
| `brazil-hydro` | ONS, [Energia Vertida Turbinável](https://dados.ons.org.br/dataset/energia-vertida-turbinavel) | Hours, by plant | January 2020 | Water spilled that idle turbines could have used |

What each count takes in and leaves out is described with the [yearly counts](counted-by-year.md) and in the [check of 2025](../validation/annual-floor-2025.md). The hours are made by the same code as those counts, and the dashboard's loaders share it.

**The five operators count different things.** Compare a grid with itself, and compare the shapes, not the levels.

## How to read it

- **An hour without a loss is a zero, and an hour without data has no row.** NESO and REE list only what they cut. Such a list becomes zeros only for days that the operator's file covers from end to end.
- **`hour_utc` is the start of the hour, in UTC.** Each year is a year on the operator's clock, so Brazil's 2025 ends at 03:00 UTC on 1 January 2026. The clocks are those of London, Madrid, Warsaw and Brasília, and in eastern Australia the market's own, UTC+10 all year. The history page uses them too, because the sun does.
- **`region_id` is the dashboard's id,** apart from Australia's. Its 14 ids that start with `nem-` are whole states, as in [`data/source-verified-floor/2025.csv`](../../data/source-verified-floor/2025.csv). The dashboard has the largest plants there as rows of their own (`aemo-…`).
- **Itaipu is shared equally** between `brazil-itaipu-hydro` and `paraguay`.

## What is missing

| Where | What | Why |
|---|---|---|
| Spain | 8 January 2022; 4 to 6 January, 31 March and 9 November 2024 | REE's archive lacks these days or a part of them. The yearly count has what there is of them, so the hours of 2024 come to 8.8 GWh less |
| Eastern Australia | The split by wind and solar until August 2020 | AEMO's table did not have it. These hours are `mixed`, and their ids end in `-mixed` |
| Tasmania, solar | All of it | It has no large solar plant |
| Brazil, wind in Minas Gerais | Until 23 June 2025 | It is not in ONS's files before |
| `brazil-lower-amazon-hydro` | 23 to 29 October 2025 | A main plant is not in ONS's file |

**Brazil's wind and solar are too low, and the early years most.** ONS counts a loss only for plants with a valid reference. In half hours without a limit the reference covers 61% of the wind output in 2022, 70% in 2023, 73% in 2024 and 89% in 2025, and 50% and 62% of the solar output in 2024 and 2025. The hours are ONS's final figure since 2026-12-30, which also stops at the availability that plants declare, and since 1 August 2025 counts more of the loss at plants that ran well below their limit ([the page on Brazil](../validation/brazil-ons-annual-floor-2025.md)). So use its hours for the shape of a day, and be careful with the growth from year to year. ONS is calculating September 2023 to 10 February 2025 anew, for March 2027.

**Not here yet:** Germany's transmission operators, California and Chile also publish what they turn away by the hour. The site reads their files for the last 30 days.

## Checks

- [`scripts/build_counted_by_hour.py`](../../scripts/build_counted_by_hour.py) stops if a grid, or one of its states or river basins, lacks more than a week of a year. Only the years in which the files of Poland (2024), of Brazil's wind (2021) and solar (2024) and of the wind in Minas Gerais (2025) begin may be shorter. It also stops if the hours of a whole year do not add up to the figure in [`counted-by-year.csv`](../../data/historical/counted-by-year.csv): at most 0.5% less, for days that lack a part, and no more than 0.1 GWh above it.
- Separate code read some of the operators' raw files again and found the same megawatt hours: three hours in eastern Australia, two in Poland, and an hour each in Spain, Great Britain and Rio Grande do Norte.
- `tests/counted-by-hour.test.ts` holds the summary that the page draws against the yearly counts and against the regions of 2025.

## The operators' terms

The [data licence](../../dataset/LICENSE) covers what this project adds. For the figures themselves the operators' terms apply too:

- **NESO:** [NESO Open Data Licence](https://www.neso.energy/data-portal/neso-open-licence). Any use, with the words "Supported by National Energy SO Open Data".
- **AEMO:** [any use](https://aemo.com.au/privacy-and-legal-notices/copyright-permissions) that names AEMO and the material.
- **ONS:** [CC BY 4.0](https://registry.opendata.aws/ons-opendata-portal/).
- **REE:** the [legal notice](https://www.ree.es/en/legal-notice-privacy-policy) of its website allows publication for information, not for commercial purposes, and wants Red Eléctrica named. It does not mention e·sios, where these files are, and no terms of e·sios were found. For commercial use, leave the rows of `spain` out or ask REE.
- **PSE:** its data site is open and needs no key. No terms were found.

## To add a year

After 15 January, once the year is in `counted-by-year.csv` ([how](counted-by-year.md#to-make-it-again-or-to-add-a-year)):

```sh
export OPERATOR_FILES_DIR=$(mktemp -d)      # a new folder for the downloads, some 1 GB a year
npx tsx scripts/research/counted-by-hour.ts 2026
python3 scripts/build_counted_by_hour.py /tmp/counted-by-hour/2026.csv
```

The second script needs `pandas` and `pyarrow`. It puts the year in, or replaces it, and writes the Parquet file and `counted-by-hour.json`, from which the page is drawn.

To make only some grids again, name them after the year: `counted-by-hour.ts 2025 brazil-wind brazil-solar`. They go into a file of their own, `2025-brazil-wind-brazil-solar.csv`. The second script then replaces those grids and leaves the others as they are.

The operators revise their files. When ONS has calculated 2023 to 2025 anew, make those years again, the yearly count first. The downloads are kept in the folder for the next script or a second run. A newer version of NESO's and ONS's files is fetched, but a month from REE, PSE or AEMO that is there is not fetched again. So start with an empty folder.
