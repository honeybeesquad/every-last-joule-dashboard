# Changelog

All notable changes to the Every Last Joule dataset. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **`regions.csv`, one table of all regions**, 2026-12-26 ([#2127](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2127)). <https://everylastjoule.com/regions.csv> has a row for each region as the site shows it: the loss of the last 30 days and of each hour, the output where it is known, the quality of the figure, its margin, its source and its dates. Each build writes it again, so it is not in a release. A blank cell is a figure that nobody publishes, never a zero. The columns are in `SCHEMA.md`.
- **`waste_status` in `curtailment_history.parquet`**, a nullable column, 2026-12-26 ([#2127](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2127)). `"unpublished"` marks the rows whose zeros are no finding, 418 in each build. Rows from before are null.
- **`duid`, `fueltech`, `lat` and `lon` in the JSON schema**, 2026-12-26 ([#2127](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2127)). The records of ten Australian plants have had them all along, and the schema refused them.
- **Output beside the loss, on 114 rows that had only the loss**, 2026-12-27 ([#2140](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2140)). No tier changes.
  - **The same 30 days, 75 rows.** `generationProfile`, `generationTotalTWh` and `generationBasis` for `ercot-*`, `south-africa-*`, the rows of Australia's states, China's 52 wind and solar rows and Germany's four control areas. In Australia loss and output are counted apart, so those rows also show the share lost: 48% for South Australia's solar farms, 29% for Victoria's wind. So does wind in a German control area whose operator cut nearly only wind. The other German rows have a new `generationBasis`, `split-by-output`: the operator counts its cuts of wind and solar together, and they are divided by the output.
  - **One calendar year, 39 rows.** `annualGeneration`, which only rows without a waste figure had: the country's output of the fuel, or the part's own for Scotland, England and Wales, Northern Ireland, Alberta, Ontario's hydro, `sichuan`, three Indian states and three Hawaiian islands. It has two new optional fields: `partOfCountry` on the 14 rows with their own figure, and `fuels` where it adds up wind and solar. It is of another period than the loss, and the loss can be of fewer plants, so it makes no share.
- **Counted losses by hour**, 2026-12-26 ([#2124](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2124)). New file `data/historical/counted-by-hour.parquet`: 1,776,508 hours in 50 regions of Great Britain, Spain, Poland, eastern Australia and Brazil, 2020 to 2025, added up from the grid operators' own files. `counted-by-hour.json` has the average days that the history page draws. See `SCHEMA.md`.
  - **`curtailment_backfill.parquet` does not change, but another claim about it does.** Its method page said that it is good for the shape of the hours. It has the hours of the output, not of the loss: for Spain in 2025 its hours and the counted ones have a correlation of 0.39.
- **Counted losses by year**, 2026-12-26 ([#2121](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2121)). New file `data/historical/counted-by-year.csv`: 86 yearly figures for 18 grids, 2020 to 2025, each counted by a grid operator, a regulator, a market monitor or the producer. Eight grids have a count for every year. Their loss of wind and solar went from 15.7 to 38.7 TWh. See `SCHEMA.md`.
  - **`curtailment_backfill.parquet` does not change, but one claim about it does.** Its method page said that the yearly sums reconcile with the published figures year by year. For the seven regions with a count, they are between 0.6 and 27 times the count. Spain, as `iberia`, is the furthest off. The rise of 37% from 2020 to 2025 is a rise in output, not in the share that is lost.
- **The counted total for 2025 covers 16 countries**, 2026-12-26 ([#2115](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2115)). `data/source-verified-floor/2025.csv` goes from 18 rows and 43.2 TWh to 72 rows and 102.6 TWh, 80.4 of it wind and solar. No region, tier or snapshot changes.
  - Added up from the operators' files: Brazil's hydro (with Paraguay's half of Itaipu), Spain, Great Britain, Australia's eastern market, Poland and Cyprus.
  - Yearly totals that an official body printed: Germany, California, New York, New England, France, Ireland and Northern Ireland, Alberta, Ontario's hydro, the Netherlands, Italy and Kenya.
  - `kind` can be `hydro`, `geo` or `mixed`. `source_type` can be `operator_interval_files` or `official_published_total`, and `interval_hours` is empty for the second. New file: `2025-outside.csv`, what is known but not counted. See `SCHEMA.md`.
  - **Brazil's wind and solar go from 37.2 to 28.5 TWh**, because the grid operator (ONS) rewrote its files in December 2026: they leave out plants without valid wind, sun or availability data. v1.4.0 has the 37.2. ONS also moved some plants to another state (Ceará to Paraíba and Rio Grande do Norte, Bahia to Minas Gerais), so the rows by state cannot be compared with those of v1.4.0, and `brazil-mg-wind` is new. Chile's two rows are the same as before.
- **Plants that stop at low prices: `spain-low-prices-wind`, `spain-low-prices-solar` and `finland-low-prices-wind`**, 2026-12-25 ([#2088](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2088)). Wind and solar that found no buyer because the day-ahead price was zero or below. The volume is published for a year or a half-year and is spread over the hours with such a price, so the hours are an estimate. T2, but with ±50% of the peak as the band. `annualWasteTWh` is the volume of 2025: 2.27, 4.92 and 0.297. The cuts that Spain's grid operator orders stay in `spain-wind` and `spain-solar`. Regions 670 → 673; golden `scripts/ci/golden/tier-counts.json`: **T1a 127, T1b 44, T1c 0, T2 31, T3 471**.
- **Germany's cuts at negative prices: `germany-negative-prices-wind` and `germany-negative-prices-solar`**, 2026-12-25 ([#2087](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2087)). What plants gave up on their own account because the day-ahead price was below zero, 4.3 TWh from January to October 2026 by a [published estimate](https://arxiv.org/abs/2609.10053), after the grid operators' cuts. The volume is spread over the hours with a negative price, so the hours are an estimate. T2, but with ±50% of the peak as the band, not ±20%. `annualWasteTWh` is the study's volume for 2025, 2.11 and 0.63. Regions 668 → 670; golden `scripts/ci/golden/tier-counts.json`: **T1a 167, T1b 32, T1c 1, T2 22, T3 448**.
- **China's hydro by province: 19 rows**, 2026-12-25 ([#2085](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2085)). The monthly output of every province whose hydro makes 1 TWh a year or more, from `yunnan-hydro` (312 TWh in the twelve months to November 2026) down, 638 TWh in all. `yunnan-hydro`, `guangxi-hydro`, `qinghai-hydro`, `gansu-hydro` and `ningxia-hydro` have a spill estimate, 1.8 TWh a year together, from the yearly utilisation of the river that most of their large dams are on. The other 14 have `wasteStatus: "unpublished"`. All T3. Regions 649 → 668; golden `scripts/ci/golden/tier-counts.json`: **T1a 169, T1b 30, T1c 1, T2 20, T3 448**.
- **`annualWasteTWh`**, an optional field, 2026-12-25 ([#2085](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2085)): the year's waste, on estimates of hydro spill that follow a wet season (eight provinces of China, `sichuan`, `iceland`, `norway-no5`, `nepal` and `georgia`). `totalTWh` is only the season's part of it: do not multiply it up to a year. See `SCHEMA.md`. Since [#2101](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2101) the rows whose volume is published by month, quarter or half-year have it too: `alberta-wind`, `alberta-solar`, `kenya`, `ontario-hydro`, `south-korea-solar`, `south-korea-wind`, `jeju` and `pakistan-wind`.
- **A row for every fleet of 1 TWh a year or more**, 2026-12-25 ([#2084](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2084)). 84 rows for a country's whole hydro, geothermal, wind or solar fleet, 1,560 TWh a year in all, from `us-hydro` (237 TWh) down. No waste figure is collected for them: `wasteStatus` is `"unpublished"`, the profiles are zero and are no finding. Do not count these rows as regions with waste. All T3. Regions 563 → 649 with the next entry; golden `scripts/ci/golden/tier-counts.json`: **T1a 169, T1b 30, T1c 1, T2 24, T3 425**.
- **`uruguay-hydro` and `argentina-hydro`**, 2026-12-25 ([#2084](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2084)). Half each of the usable water spilled at Salto Grande: 401 GWh a year, the mean of the five years with a report from 2017 to 2024. T3, spread evenly over the year.
- **`annualGeneration`**, an optional field, 2026-12-25 ([#2084](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2084)): the country's yearly output of the row's fuel (`twh`, `year`), on rows for which no 30-day output is collected. See `SCHEMA.md`.
- **`ontario-hydro`, `kenya-wind` and `italy-hydro`**, 2026-12-25 ([#2083](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2083)). Water that Ontario Power Generation spilled because of surplus baseload supply (751 GWh in 2025, 398 of them in May), wind that Kenya curtailed (11.6 GWh in the year to June 2026) and run-of-river output that Italy's grid operator turned down (52 GWh in 2025). All T3, on published volumes. Regions 560 → 563; golden `scripts/ci/golden/tier-counts.json`: **T1a 169, T1b 30, T1c 1, T2 24, T3 339**.
- **Germany's distribution grids: `germany-distribution-wind` and `germany-distribution-solar`**, 2026-12-25 ([#2080](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2080)). Renewable output turned down for limits in the distribution grids, 3.6 TWh from July 2025 to June 2026, which the transmission operators' file does not have. Germany's hourly output (SMARD) times the share lost in the same quarter of the latest year with figures (Bundesnetzagentur). The hours are an estimate, and the volume is up to a year old. Both carry the output they are worked out from, with `generationBasis: "derived-from-generation"`. Regions 558 → 560; golden `scripts/ci/golden/tier-counts.json`: **T1a 170, T1b 30, T1c 1, T2 24, T3 335**. The division of `germany-*-wind` and `germany-*-solar` between the two fuels moves a little; their sum does not.
- **Brazil hydro: eleven regions on measured spill**, 2026-12-24 ([#2063](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2063)). ONS publishes hourly, by plant, the hydro spill that idle turbines could have used (*energia vertida turbinável*). Ten river-basin regions are T1a: `brazil-madeira-hydro`, `brazil-teles-pires-hydro`, `brazil-xingu-hydro`, `brazil-lower-amazon-hydro`, `brazil-tocantins-hydro`, `brazil-sao-francisco-hydro`, `brazil-east-hydro`, `brazil-upper-parana-hydro`, `brazil-iguacu-hydro` and `brazil-south-hydro`. `brazil-itaipu-hydro` is T1b: half of Itaipu. All carry generation from the same rows (`generationBasis: "measured-independent"`). Regions 547 → 558; golden **T1a 172, T1b 28, T1c 1, T2 24, T3 333**. The `generationTotalTWh >= totalTWh` note in the schema now allows for a hydro basin that spills more than it generates.

### Fixed
- **The hours of a row make up its total**, 2026-12-27 ([#2140](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2140)). In 40 of the 220 rows with a loss, 30 days of `profile` came to another sum than `totalTWh`. No tier changes. The total of all rows rises by about 0.045 TWh per 30 days, 0.15%.
  - **29 days in a 30-day total.** `ercot-*`, `miso-*`, `nyiso-*`, `iso-ne-*` and `germany-distribution-solar` asked for the 30 days up to now, from feeds whose newest hour is about a day old. They have the 30 days up to that hour now, 3 to 4% more.
  - **Made-up solar.** While the EIA sent only zeros for the solar of `miso-*`, `nyiso-*` or `iso-ne-*`, as for New York in May 2026, the row showed the wind's hours times a ratio, as if live. Wind or solar that the EIA does not send for one of these grids or for Texas keeps its last good figures now, marked as old.
  - **Solar at night.** The rule that takes solar losses out of the night left them in the total. They go to the daylight hours of the same row now. Rows whose operator counts the loss keep their own hours, because the sun is up before 05:00 solar time in an Australian December: `aemo-nsw-solar` had lost 2%. So does `south-africa-solar`, which had lost 7%: its solar thermal plants run into the evening.
  - **A day counted twice.** Australia's market operator issued the report for 28 October 2026 two times, and the `aemo-*` rows had that day double from 29 October to 28 November.
  - **`south-africa-*`** cover 720 hours, not 721.
  - **`mexico-*`** no longer read `degraded` all the time. The operator publishes whole months, November on 17 December, and the limit was four days. It is 55.
- **New York's and New England's wind, region by region**, 2026-12-26 ([#2127](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2127)). The website divided each grid's wind into two regions after the files were written. So `nyiso-zones-d-e` and `iso-ne-maine-vermont` were in no snapshot and in no row of `curtailment_history.parquet`, and `nyiso-rest-wind` and `iso-ne-rest-wind` held the whole grid's loss: 8.9 GWh per 30 days instead of 5.8, and 20.8 instead of 1.5, in December. The four now have rows of their own. `generationProfile` and `generationTotalTWh` were the whole grid's in all four. They are 52% and 48% of New York's output now, by the capacity in each zone, and 72% and 28% of New England's, by the EIA's figures for each state. The files are `nyiso-by-zone.json` and `iso-ne-by-state.json`. The website's losses do not change.
- **Examples and descriptions that were wrong**, 2026-12-26 ([#2127](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2127)). The README asked for a region that had been split (`caiso`) and for a file that never existed (`caiso-wind.json`). The schema spoke of one snapshot file per region, where there is one per data loader. `peakGW` and `peak_gw` are the highest hour of the average day, not the highest single hour of the 30 days. The `fuelShare` of a region of one fuel can be the split of its whole zone, as in Norway, and says nothing about that region.
- **Grid zones asked for under codes that do not exist**, 2026-12-26 ([#2116](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2116)). `lithuania-wind`, `lithuania-solar`, `kosovo-wind`, `kosovo-solar` and `norway-no5` had no output (`generationTotalTWh`), because ENTSO-E was asked for area codes that do not exist, which it answers as it does an area without data. The last character of each code did not fit the rest. In `curtailment_backfill.parquet`, NO5 and the south of Italy are missing for the same reason.
- **Spain counts only what the grid could not take**, 2026-12-26 ([#2119](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2119)). `spain-wind` and `spain-solar` also had the power that plants gave back for balance after the day-ahead market, 10.1 TWh in 2025. The grid operator does not count that as lost, and most of it had been sold but was never there: wind farms paid 58 EUR/MWh on average to give it back. The rows now have the cuts for the grid, as the operator's own monthly reports do: 1.17 and 3.50 TWh in 2025. In December the two go from 1.23 to 0.33 TWh per 30 days. No release has carried the higher figures.
- **The hours of China's lost wind**, 2026-12-26 ([#2126](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2126)). 55% of it now falls around solar noon and the rest when the wind blows; until now all of it followed the wind, which is highest at night. That puts more than 70% of the country's lost wind and solar between 10:00 and 17:00 in Beijing, as the State Grid Energy Research Institute reports, where it was 54%. `profile` and `peakGW` change on 21 wind rows and four mixed ones (`inner-mongolia-wind` from 5.0 to 10.0 GW). No total and no tier changes. See `docs/methodology/china-provinces.md`, "The hours of the day".
- **Spain's solar panels after dark, and Mexico's hours**, 2026-12-25 ([#2106](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2106)). What panels sold for hours after dark is out of `spain-solar`, because they could not have made it. Renewable hybrid plants, 1% of the cuts, now count as solar if they have a battery and as wind if not, at every hour; that moves about 10 GWh to `spain-wind` per 30 days in December. `generationProfile` of `mexico-solar` and `mexico-wind` was six hours early, because CENACE's hours are central time and were read as UTC.
- **Hourly profiles filed under the wrong UTC hour**, 2026-12-24 ([#2054](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2054)). The 66 US regions built from EIA-930 were one hour late (the EIA stamps an hour with its end), Ontario was five hours early (Eastern Standard Time read as UTC), New Zealand was an hour late in daylight time with wind, solar and geothermal sharing one shape, and 21 modelled solar rows peaked one to eleven hours from solar noon. `central-african-republic`, `liberia` and `equatorial-guinea` had a solar shape and are now flat. `totalTWh` does not change. Profiles in earlier cuts, v1.4.0 included, carry these errors; annual and 30-day totals do not.
- **Brazil's wind and solar totals doubled on the 31st**, 2026-12-24 ([#2054](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2054)). On the 31st of some months, and on the last days of March, the loader read one month of ONS files twice. The live site showed it on 31 October 2026 (7.8 TWh per 30 days instead of 3.9). No release was cut on such a day. In `curtailment_history.parquet`, the captures of that day keep the doubled values.
- **Totals that did not cover 30 days, and averages over the wrong hours, in nine countries**, 2026-12-25 ([#2078](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2078)). The 30-day global total hardly moves (+0.02 TWh of 32.5 in December), because the corrections cancel; the sum of the hourly profiles falls by about 1.5 GW of 47. Earlier cuts, v1.4.0 included, carry these errors.
  - `brazil-*-wind` and `brazil-*-solar`: `profile` averaged each hour over its limited half hours only and read 1.4 times too high. Half hours without a limit now count as zero.
  - `ireland-republic-*` and `northern-ireland-*`: `profile` was a quarter of the true average. The four rows of each half hour are now read as wind and solar in each jurisdiction, not pooled and divided by fixed shares. Solar volumes that the workbook has after dark are left out.
  - `chile-wind`: `profile` left out the hours without a cut. `totalTWh` is now the last 30 daily summaries, not the last closed month.
  - `belgium-wind` covered seven days, mostly forecast, and `belgium-solar` read zero from 26 October 2026. `denmark-*` covered about 20 days, and `new-zealand-wind`, `-solar` and `-geo` 61. All cover 30.
  - `germany-*`: `profile` divided by the number of redispatch measures, not by days, and solar appeared at night. `totalTWh` was the last closed month. Both now cover the 30 days up to the day before yesterday, and each hour is divided between wind and solar by the output in that hour.
  - `peru-solar` and `peru-wind` no longer include the plants that have regions of their own.
  - ENTSO-E zones: hours in which a value did not change were missing from the average. This moves small wind fleets and night-time solar.
- **Australia's totals and hourly profiles read too high**, 2026-12-24 ([#2074](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2074)). In `aemo-*` and in the single-plant rows, each hour was averaged over its cut intervals only, so one cut interval in twelve counted as a full hour. Intervals without a cut now count as zero. Newer solar and wind farms are added, and one listed under the wrong name is corrected. 30-day totals fall by about 2% in December.

### Changed — coverage / tiers
- **Norway's hydro has no waste figure any more**, 2026-12-26 ([#2116](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2116)). `norway-no1-hydro` to `norway-no4-hydro` counted 1.5%, 8%, 4% and 6% of the output as lost, and `norway-no5` 0.11 TWh a year: together about 6 TWh a year, 0.50 in the 30 days to 25 December 2026. No document has these shares. The five rows now have `wasteStatus: "unpublished"`, zero in `totalTWh` and the profiles, which is no finding, and the output in `generationProfile` and `generationTotalTWh`. `norway-no5` no longer has `annualWasteTWh`. Still T3, with `sourceProvenance` `official-lead` instead of `modelled-fallback`. Regions stay at 673, and 418 of them have no waste figure; the golden counts do not change.
- **Sweden's wind goes by a study's volume and the price**, 2026-12-26 ([#2118](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2118)). `sweden-north` (the price area SE3) and `sweden-south-wind` (SE4) counted 1% and 2% of the output as lost, and `sweden-se1-wind` and `sweden-se2-wind` had no figure. The four now spread the 2.53 TWh of wind that a degree project with the grid operator found lost in 2025, at day-ahead prices under 3 EUR/MWh, over the hours with such a price. The hours are an estimate. **T3 → T2**, with ±50% of the peak as the band, and `annualWasteTWh` is the volume of 2025: 0.586, 1.639, 0.202 and 0.103 from SE1 to SE4. A window without such an hour reads zero. `sweden-south-solar` counted 7% of its output and now has `wasteStatus: "unpublished"` with the output. In the 30 days to 25 December 2026 the five rows go from 0.020 to 0.027 TWh. In `curtailment_history.parquet` these series change meaning on the day this was deployed. Golden `scripts/ci/golden/tier-counts.json`: **T1a 90, T1b 60, T1c 0, T2 19, T3 504**. Regions stay at 673, and 413 of them have no waste figure.
- **Spain's islands are on the grid operator's own figures**, 2026-12-26 (T3 → T1b; [#2123](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2123)). `canary-islands-wind` and `canary-islands-solar` are the daily output × the share of possible renewable output that the islands' grids could not take, by month (9.8% to 19.4%), where they had 15% on every day. `balearic-islands-solar` had `wasteStatus: "unpublished"` and now has the operator's count for the newest month: 4.5 GWh in November 2026. The loss changes with the month, so the rows state that of a year too (`annualWasteTWh`): 0.244, 0.081 and 0.031 TWh. `sourceProvenance` is `verified` and the band ±50%. Golden counts: T1b 60, T3 508. Regions stay at 673, and 414 of them have no waste figure.
- **Ontario's and Western Australia's wind and solar have no waste figure any more**, 2026-12-26 ([#2122](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2122)). `ontario-wind` counted 4% of the output as lost, `ontario-solar` 2%, and `wa-swis-wind` and `wa-swis-solar` 8%: together about 0.9 TWh a year, 0.10 in the 30 days to 25 December 2026. No document has these shares. The four rows now have `wasteStatus: "unpublished"`, zero in `totalTWh` and the profiles, which is no finding, and the output in `generationProfile` and `generationTotalTWh`. Still T3, with `sourceProvenance` `official-lead` instead of `modelled-fallback`. Regions stay at 673, and 415 of them have no waste figure; the golden counts do not change.
- **T1a ("Measured") is only for a loss that the grid operator's own figures show**, 2026-12-25 ([#2112](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2112)). `totalTWh` and the profiles do not change. `confidenceTier`, `sourceProvenance`, `uncertaintyLowGW` and `uncertaintyHighGW` do. Versions up to v1.4.0 have these rows as T1a.
  - Live output times a published share, **T1a → T1b** (±50%, was ±15%): `ercot-west-wind`, `ercot-west-solar`, `ercot-east-wind`, `ercot-east-solar`, `miso-wind`, `miso-solar`, `nyiso-zones-d-e`, `nyiso-rest-wind`, `nyiso-rest-solar`, `iso-ne-maine-vermont`, `iso-ne-rest-wind`, `iso-ne-rest-solar`, `south-africa-wind` and `south-africa-solar`.
  - Live output times an assumed share, **T1a → T3** (±40%, `modelled-fallback`): `norway-no1-hydro` to `norway-no4-hydro` (1.5%, 8%, 4% and 6%), `ontario-wind` (4%), `ontario-solar` (2%), `sweden-north` (1%), `sweden-south-wind` (2%), `sweden-south-solar` (7%), `wa-swis-wind` and `wa-swis-solar` (8%). The band does not cover how far off an assumed share can be.
  - `bosnia-and-herzegovina` and `montenegro`, **T1a → T3**: they were zero because nothing was asked for. They are the country's hydro fleet now, with `annualGeneration` and `wasteStatus: "unpublished"`.
  - `caiso-wind`, `caiso-solar`, `spp-wind` and `spp-solar` stay T1a. While the operator's report cannot be read, they are the last measured record, `cached`. They were EIA output times an assumed 3% to 4.25% then, under the same tier. The two `caiso-*` rows gain `generationProfile` and `generationTotalTWh`. On these four rows and the two `swpw-*` rows the output is brought to 30 days, as the loss is, and left out when the EIA has under 660 of the 720 hours.
  - Golden `scripts/ci/golden/tier-counts.json`: **T1a 90, T1b 57, T1c 0, T2 15, T3 511**. Regions stay at 673, and 411 of them have no waste figure.
- **`new-zealand-hydro` is the water that the big South Island stations spilled**, 2026-12-25 (T1a → T2; [#2098](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2098)). It was the output at grid nodes with a price of $0 or less, which is not spill, and read about zero from August 2026. It is now the spill in a consultancy's weekly report, as far as the stations' turbines had room for it: 303 GWh in the 30 days to 16 December 2026, and 2,094 GWh in the 52 weeks to 1 October. The report has weekly averages, so the hourly profile is nearly flat and `latestProfile` is null. `generationProfile` and `generationTotalTWh` are new: the output of the same stations, with `generationBasis: "derived-from-generation"`, because the loss is counted up to capacity less that output. In `curtailment_history.parquet` the old and the new series meet on the day of the change.
- **41 rows for Europe and Türkiye no longer count a flat share of their output**, 2026-12-25 ([#2088](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2088)). The shares were 0.8% to 8%, and only the Dutch one had a source. About 0.5 TWh less per 30 days in December, and 2.1 more in a month like April 2026. In `curtailment_history.parquet` these series change meaning on the day this was deployed.
  - `netherlands-wind` and `-solar` (still T1b), `belgium-wind`, `belgium-solar` and `hungary-solar` (T1a → T2) and `switzerland` (T1c → T2): a published volume, spread over the hours with a day-ahead price of zero or below. Zero is normal in winter. `annualWasteTWh` is the volume of 2025: 4.7 TWh for the Netherlands, 0.29 for the others together. The T2 rows have ±50% as their band.
  - `-wind` and `-solar` of `finland`, `romania` and `croatia`, and `norway-no1-wind` to `norway-no4-wind` (T1a → T1b): output times the share that ACER, the agency of the EU's energy regulators, gives as curtailed in 2024, 0.01% to 0.87%. `austria-wind` and `austria-solar` (T3 → T1b) had `wasteStatus: "unpublished"` and get the same kind of estimate.
  - `-wind` and `-solar` of `bulgaria`, `czech-republic`, `estonia`, `luxembourg`, `moldova`, `slovakia` and `slovenia`, and `hungary-wind`, `north-macedonia-wind` and `serbia-wind` (T1a → T3): `wasteStatus: "unpublished"`, because no figure was found. Their output stays.
  - `greece-wind` and `greece-solar` (T1a → T3): the monthly volumes of the Green Tank, a think tank, from the grid operator's schedules, 2,343 GWh in the year to October 2026. The rates before came to 640 GWh. `annualWasteTWh` is a quarter of that volume for wind and three quarters for solar. December is a quiet month: 57 GWh → 8 for 30 days.
  - `denmark-east-wind`, `denmark-east-solar`, `denmark-west-wind` and `denmark-west-solar`, and `turkey-wind` and `turkey-solar` (T1a → T3): `wasteStatus: "unpublished"`. No count of what Denmark cuts now was found, and none for Türkiye. The rates were 4% and 0.8%. `generationTotalTWh` of the two rows for Türkiye is one day's output × 30, where it was the output of one day, and part of one at that.
- **Italy's wind and solar go by the regulator's volumes for 2025**, 2026-12-25 (14 rows, still T1b; [#2088](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2088)). The rates before split a national volume between the zones and the fuels by guesswork. Wind goes up, above all in the Centre-South and the South, and solar goes down: 76 GWh → 90 for the 30 days to 24 December 2026, and about a third less over a year.
- **`portugal-wind` and `portugal-solar`** keep the rate of 0.5%, which now has a source: the renewables association's monthly counts, 2026-12-25 (T1a → T2 with ±50%; [#2088](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2088)).
- **`sweden-north` is named "Sweden SE3 Wind"**, 2026-12-25 ([#2088](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2088)). It has always been the price area SE3, in the middle of the country. The id does not change.
- **124 rows lose a figure that had no document behind it**, 2026-12-25 ([#2101](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2101)). `wasteStatus` is now `"unpublished"`; the profiles are zero and are no finding. About 1.33 TWh less per 30 days in December. Versions up to v1.4.0 carry the old figures.
  - 85 countries and grids, 17.35 TWh a year: `andorra`, `antigua-and-barbuda`, `armenia`, `azerbaijan`, `belarus-solar`, `belize`, `bhutan`, `british-columbia`, `burundi`, `cambodia`, `cameroon`, `central-african-republic`, `chad`, `comoros`, `congo-drc`, `congo-republic`, `costa-rica`, `cuba`, `djibouti`, `dominica`, `east-timor`, `ecuador`, `egypt`, `equatorial-guinea`, `eritrea`, `ethiopia`, `fiji`, `gabon`, `gambia`, `grenada`, `guinea`, `guinea-bissau`, `haiti`, `indonesia`, `iraq-mainland`, `jamaica`, `kazakhstan`, `kurdistan`, `kyrgyzstan`, `lebanon`, `lesotho`, `liberia`, `liechtenstein`, `madagascar`, `malawi`, `maldives`, `manitoba`, `marshall-islands`, `micronesia`, `monaco`, `morocco`, `mozambique`, `namibia`, `nauru`, `north-macedonia-solar`, `nt-pilbara`, `oman`, `pakistan-solar`, `palau`, `palestine`, `panama`, `papua-new-guinea`, `russia-mainland`, `russia-murmansk-wind`, `rwanda`, `san-marino`, `sao-tome`, `saudi-solar`, `serbia-solar`, `seychelles`, `sierra-leone`, `singapore`, `sri-lanka`, `st-vincent`, `taiwan`, `tajikistan`, `tanzania`, `thailand`, `turkmenistan`, `tuvalu`, `uae`, `uganda`, `ukraine`, `uzbekistan`, `yemen`. `russia-murmansk-wind` goes from T2 to T3; the others were T3. Where the output of the whole fleet is known, `annualGeneration` has it.
  - `pjm-*` (2% of wind and 2.5% of solar) and `bpa-*` (6% and 2%), **T1a → T3**.
  - `pace-*` (2.5% and 1.5%), `pacw-*` (2% and 1.5%), `psco-*` (3% and 2%), `azps-*` (1% and 2%), `srp-*` (0.5% and 1.5%), `ipco-*` (1.5% and 2%), `tepc-*` (0.5% and 1.5%) and `soco-*` (0.2% and 1%), **T2 → T3**.
  - `new-zealand-wind`, `new-zealand-solar` and `new-zealand-geo` (1.3%), **T1a → T3**, and `malaysia` (1%).
  - Peru (2%): `peru-hydro` and `peru-wind`, **T1a → T3**; `peru-solar`, **T1b → T3**; and the plants `solar-sunny`, `solar-san-martin`, `solar-rubi`, `solar-clemesi`, `solar-intipampa`, `solar-matarani`, `solar-majes`, `wind-punta-lomitas`, `wind-wayra`, `wind-san-juan`, `wind-tres-hermanas` and `wind-cupisnique`. The plants had stood still since 1 August 2026, and six of them had hours at a half or a quarter of what they made.
  - The US, Peruvian, New Zealand and Malaysian rows have their output in `generationProfile` and `generationTotalTWh`. `peru-solar` and `peru-wind` leave out the twelve plants, as before.
  - Golden `scripts/ci/golden/tier-counts.json`: **T1a 158, T1b 31, T1c 1, T2 5, T3 475**. Regions stay at 670, and 373 of them have no waste figure.
- **`france-wind` and `france-solar` count what plants give up at negative prices**, 2026-12-25 (T1a → T1b; [#2087](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2087)). They were 3% of all output, a rate without a source. They are now the grid operator's volume (2.5 TWh in the first half of 2026), spread over the hours with a negative day-ahead price. Zero is normal in winter: 178 GWh → 0 for the 30 days to 24 December 2026. In spring and summer they are higher than before. `generationProfile` and `generationTotalTWh` are new, with `generationBasis: "anchor-implied"`, and so is `annualWasteTWh`: the operator's count for 2025, 1.3 and 1.6. In `curtailment_history.parquet` the two series change meaning on the day this was deployed.
- **Hydro in Hunan, Hubei, Guizhou and Chongqing**, 2026-12-25 (T2 → T3; [#2085](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2085)). `china-hunan-hydro`, `china-hubei-hydro`, `china-guizhou-hydro` and `china-chongqing-hydro` carried 0.38, 0.51, 0.13 and 0.13 TWh a year, and cited a bulletin that does not have these volumes. Hunan is now `wasteStatus: "unpublished"`. The others have an estimate from the utilisation of the Yangtze and the Wu: 0.05, 0.38 and 0.13 TWh a year, in the wet season and no longer flat. All four now carry their output. Versions up to v1.4.0 have the old figures.
- **`cyprus` is measured**, 2026-12-25 (T3 → T1a; [#2083](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2083)): the energy cut each day at the plants on the distribution grid, from the operator's monthly reports. It was ENTSO-E's solar output scaled to an assumed 0.15 TWh a year. In December it goes from 12 to 27 GWh per 30 days. `lastUpdated` is the last day of the newest report, one to seven weeks back.
- **`alberta-wind` and `alberta-solar` are published volumes, not a live feed**, 2026-12-25 (T1a → T3; [#2083](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2083)). They were one reading of output × an assumed 5%. They are now the market regulator's volume for the same quarter, 2,112 and 63 GWh in the year to September 2026.
- **`dominican-republic` and the two `canary-islands-*` rows carry an estimate of what is lost**, 2026-12-25 ([#2083](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2083)), where they had `wasteStatus: "unpublished"`: 60 and about 25 GWh per 30 days. `zambia` goes the other way, because its 0.5 TWh a year cited no spill figure.
- **`kenya` has `kind: "geo"`**, not `"hydro"`, 2026-12-25 ([#2083](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2083)).
- **Denmark's four regions have their own output**, 2026-12-25 ([#2078](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2078)), from the price areas DK1 and DK2, not 75% and 25% of one national shape. In `curtailment_history.parquet` the national `denmark` row ends, and `denmark-west-wind`, `denmark-west-solar`, `denmark-east-wind` and `denmark-east-solar` begin.
- **Brazil's wind and solar carry `generationProfile` and `generationTotalTWh`**, 2026-12-25 ([#2078](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2078)): the output of the same plants in the same half hours, from the same ONS rows. `wasteStatus` is now set for these rows, for `chile-wind` and for Ireland and Northern Ireland.
- **Great Britain, Spain and Poland carry the operators' own cut volumes**, 2026-12-24 ([#2074](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2074)), not generation × a fixed rate. About 0.8 TWh more per 30 days in December, and more in windy and sunny months.
  - `gb-scotland-wind` and `gb-england-wales-wind`: NESO's volume per wind farm and half hour. Scotland holds 98.3% of the 2025 total (10.2 TWh), not an assumed 70%. In December they go from 837 and 359 GWh to 1,342 and 9.
  - `gb-scotland-solar` and `gb-england-wales-solar`: `wasteStatus: "unpublished"`, with NESO's generation. **T1a → T3.** Their waste was a rate measured on wind.
  - `spain-wind` and `spain-solar`: REE's cuts for the grid, per quarter hour (1.17 and 3.50 TWh in 2025). Offers that the day-ahead market did not buy are not in these rows. Since 2026-12-25 they are in `spain-low-prices-wind` and `spain-low-prices-solar`. `generationProfile` and `generationTotalTWh` are now REE's final programme, about 5% above metered output, not ENTSO-E's figures.
  - `poland-wind` and `poland-solar`: PSE's cuts per quarter hour (0.40 and 0.98 TWh in 2025), with `generationProfile` and `generationTotalTWh` from PSE's own count of output.
  - Golden `scripts/ci/golden/tier-counts.json`: **T1a 170, T1b 28, T1c 1, T2 24, T3 335**. Regions stay at 558.
- **`iso-ne-*`** use the volumes curtailed in 2025 over output, 2.1% of wind and 1.2% of solar, not 3% and 2%, 2026-12-24 ([#2074](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2074)).

### Changed — anchors
- **India on published counts**, 2026-12-25 ([#2103](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2103)). No tier change. The 30-day total falls by 0.04 TWh for the 30 days to 25 December 2026, and it would be 2.9 TWh higher for those to 31 May. December 2025 to November 2026 has 12.3 TWh, where the rows came to 3.3 a year. In v1.4.0 every state but Maharashtra has an assumed rate.
  - `india-gujarat`, `india-maharashtra` and `india-rajasthan` have Grid-India's daily count of the last 30 days. They were an average since January 2025, the monthly reports of Maharashtra's dispatch centre up to June 2026, and five months of Rajasthan's event reports. `fuelShare` is that of the same 30 days.
  - `india-grid-india` is now named "India, other cuts" and has an estimate, where it had `wasteStatus: "unpublished"`: the national totals of the government, CREA, Ember and JMK Research less the volumes of the three states, 10.7 TWh in the twelve months (`annualWasteTWh`). It is a lower bound.
  - The other 16 rows of wind and solar go the other way. Their losses of 1% to 5% of output were credited to Ember without a document. They have `wasteStatus: "unpublished"`, with `generationProfile` and `generationTotalTWh`.
  - `kind` is `"mixed"` for Gujarat, Rajasthan, Tamil Nadu, Karnataka, Andhra Pradesh, Madhya Pradesh and the national row, which were `"solar"` or `"wind"`: the counts and the output have both fuels.
- **Reference figures without a document behind them are gone** from `scripts/validation/external-anchors.json`, 2026-12-25 ([#2088](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2088)): Belgium, Bulgaria, Czechia, Denmark, Finland, Greece, Hungary, Italy, Portugal, Romania, Switzerland, `sweden-north` and Türkiye. The published validation scatter (Figure 2) still has eight of them.
- **Published figures for eight more rows**, 2026-12-25 ([#2101](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2101)). All stay T3; about 0.21 TWh less per 30 days in December.
  - `south-korea-solar` and `south-korea-wind` have the power exchange's counts, by half-year: 65 GWh of solar in 2025 and 77.7 in the first half of 2026. They were 3.2% and 4.1% of all output, 1.21 and 0.15 TWh a year.
  - `jeju` is zero, because the exchange's list has no cut on the island after June 2024. It was 0.05 TWh a year.
  - `pakistan-wind` has the regulator's count by quarter, 519 GWh in the year to June 2025. It was nine tenths of the count for the year before.
  - `georgia` is a bank's estimate, 0.5 TWh of hydro from May to July 2026, and zero in the other months. It was 0.2 TWh a year.
  - `atacama-hydro` is 0.18 TWh a year, what two counts for 2025 leave for hydro, not 0.8.
  - `nepal` is the Auditor General's count for 2018-19, 95.6 GWh a year, not 0.5 TWh. Low for today.
  - `honduras` has the operator's figure for 2023 to the digit, 201.87 GWh. It is marked as unchecked.
- **Published figures for four more grids**, 2026-12-25 ([#2083](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2083)). No tier change.
  - `south-africa-wind` and `south-africa-solar` lose 18.7% of output, not 12%: the grid company's excess energy from January to September 2026 (2,580 GWh) over the output. The 4,363 GWh behind the old rate is not in the report it cited. Versions up to v1.4.0 carry the old rate.
  - `kenya` uses the energy regulator's figures for the year to June 2026, 392 GWh, not the 669 GWh of the year before.
  - `hawaii-*` use the company's volumes for 2024: 25.2, 36.4 and 1.9 GWh, not 80, 40 and 50.
  - `zimbabwe` is zero, not 0.3 TWh a year, because Lake Kariba does not spill.
- **`sichuan` is about 10 TWh a year, not 30**, 2026-12-24 ([#2077](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2077)). 30 was an upper bound. The new figure scales the energy regulator's spill volume for 2020 (20.2 TWh) by its river rates for 2025; likely range 7 to 13. More of it falls from July to September (69%, not 59%). `totalTWh` goes from 0.35 to 0.08 for the 30 days to 25 December, and from 6.5 to 2.3 in July and August. v1.4.0 carries the old figure, between 5.2 and 5.5 TWh for the 30 days to mid-September.
- **Lower, better-sourced figures for five grids**, 2026-12-24 ([#2072](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2072)). No tier change; about 0.97 TWh less per 30 days in December.
  - `colombia` serves XM's measured spill of the trailing 30 days (84 GWh to 22 December 2026), not a twelve-month mean times an assumed season (527 GWh). A month with none is `wasteStatus: "measured-zero"`.
  - `miso-wind` and `miso-solar` use the market monitor's curtailment for the same quarter, September 2025 to August 2026 (2.5% to 5.8% and 1.0% to 2.6%), not 8% and 4%.
  - `ercot-*` use the market monitor's 2025 figures, 4.7% of wind and 6% of solar, not 6.15% and 4%.
  - `nyiso-*` use NYISO's 2025 figures, 1.1% of wind and 2.1% of solar, not 3% and 2%. `nyiso-zones-d-e` holds 34% of the wind curtailment, not 75%.
  - `iceland` is 2.5 TWh a year, from Landsvirkjun's published use of runoff, not an unsourced 5.3.
- **30 modelled figures with no published basis become `wasteStatus: "unpublished"`**, 2026-12-24 ([#2072](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2072)): 4.07 TWh a year, 0.33 per 30 days. 27 claimed a quarter or more of the country's recorded generation of their fuel and named no curtailment figure: `afghanistan`, `algeria`, `angola`, `bahamas`, `bahrain`, `barbados`, `belarus-wind`, `brunei`, `burkina-faso`, `cabo-verde`, `kiribati`, `mali`, `mauritania`, `mauritius`, `north-korea`, `samoa`, `senegal`, `solomon-islands`, `somalia`, `st-kitts-and-nevis`, `st-lucia`, `syria`, `togo`, `tonga`, `tunisia`, `ukraine-wind`, `vanuatu`. `iran` and `mongolia` had a figure with no source, and `colombia-solar` a share of the spill that `colombia` serves. The regions stay in the dataset; their zero `profile` means unpublished, not measured. The released hourly archive is not changed.
- **`paraguay` is half of Itaipu's measured spill, not a modelled 10 TWh/yr**, 2026-12-24 (T3 → T1b; [#2063](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2063)). The old figure had no source. Half of the plant's usable spill averaged 0.49 TWh a year from 2018 to 2025, and reached 3.38 TWh in 2026 by 22 December. With the eleven new regions, the 30-day global total rises by about 3.8 TWh.

### Removed
- **`spa-wind` and `spa-solar`**, 2026-12-18 ([#1174](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/1174)). EIA-930 carries only hydro for Southwestern Power Administration, so there was no wind or solar to collect. Regions 549 → 547; golden `scripts/ci/golden/tier-counts.json`: **T1a 162, T1b 26, T1c 1, T2 24, T3 334**. No waste or generation figure moves.

### Changed
- **`waste_share_pct` is the part lost of what the plants could have generated**, 2026-12-27 ([#2140](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2140)): loss ÷ (loss + output), as grid operators and regulators give it. It was loss ÷ output, which passes 100% where plants lose more than they deliver, and was blank then. `brazil-madeira-hydro` goes from 57% to 36%. Below 10% the difference is under one point.
- **Two columns of `regions.csv` have new names, and one is new**, 2026-12-27 ([#2140](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2140)): `national_output_twh` and `national_output_year` are `output_twh_year` and `output_year`, because they hold the output of a state, a province or an island too. `output_year_area` says which it is, `country` or `region`. No release has the old names.
- **China's wind and solar use 2026 curtailment rates, month by month**, 2026-12-24 ([#2068](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2068)). The 52 rows go from 157.4 to 187.5 TWh a year. Provincial tables stop at March 2026; April to September 2026 share the NEA's national figure out between the provinces, so the split between them is an estimate. `totalTWh` is now the curtailment of the calendar months that the 30 days fall in, not a twelfth of the year: about 9 TWh in July and 26 in February for the whole country. Do not multiply it up to a year; `annualTWh` in `data/china-anchors.json` is the year. `tibet-wind` and `tibet-solar` move from a 2024 estimate (0.6 TWh a year) to their published rates (3.8). No tier change. See `docs/methodology/china-provinces.md`.
- **`sourceStatus: "degraded"` also marks a record standing in for a failed fetch** in the `eia-vre-bas` loader: a copy of the last-good record of any age, or a record with no `generationProfile`. Before, a failed balancing authority was published as 24 hours of zero generation with `sourceStatus: "cached"` and `lastSuccessAt` set to the build time. See `SCHEMA.md` (`sourceStatus`, `wasteStatus`).

## [1.4.0] — 2026-09-19

First renewables-only deposit. Version DOI [10.5281/zenodo.22837934](https://doi.org/10.5281/zenodo.22837934). v1.3.2 (`10.5281/zenodo.20570864`, 385 regions, includes associated-gas flaring) remains the previous mint and is not rewritten. Concept DOI [10.5281/zenodo.19835411](https://doi.org/10.5281/zenodo.19835411) now resolves here.

### Removed
- **Associated-gas flaring.** All 37 flare regions and the `T2-flare` bucket, 2026-06-18 ([#242](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/242)). Solar, wind, hydro, and geothermal only. The `fuelShare`/`fuel` schema enums drop `flare`. Historical rows in `version-history.csv` and the v1.0.0–v1.3.2 entries below still record what those cuts shipped.

### Changed — coverage / tiers
- **459 regions** in 191 countries and territories. Counted from `src/lib/regions.ts`; golden `scripts/ci/golden/tier-counts.json`: **T1a 160, T1b 26, T1c 1, T2 23, T3 249**.
- Path from v1.3.2's 385: live-feed and modelled expansions (including EIA-930 second-tier BAs, Germany's four TSO areas, Japan's ten area CSVs), a flare-oilfield split that took the total to 468, the #242 purge (468 → 431), further expansions, then WACM wind/solar removal ([#795](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/795), 461 → 459).
- T2 is no longer only flat-base annuals: 16 of 23 are EIA-930 BAs (live shape, external rate); 7 are annual-anchored flats.

### Changed — paper / metadata
- Public methodology, DARI essay, and Scientific Data drafts rewritten to this cut (renewables-only, 16 J/TH Bitcoin denominator).
- `CITATION.cff`, `.zenodo.json`, and this dataset card describe 459 regions, no flaring. Version DOI `10.5281/zenodo.22837934` (minted 2026-09-19).

## [1.3.2] — 2026-06-07

Data-accuracy release. Corrects a Brazil curtailment-formula bug that overstated the global total, repairs four upstream loader failures discovered from production build logs, and reconciles every numeric claim in the paper against the corrected snapshots. Region count grows by one (385).

### Fixed
- **Brazil ONS curtailment formula** (commit `eabf8e5`, 2026-05-17) — `val_geracaolimitada` was summed as the curtailment amount, but it is the generation *cap* (what ONS allowed the plant to produce). Correct formula is `max(0, val_geracaoreferencia − val_geracaolimitada)`; rows with empty `val_geracaolimitada` are unconstrained and now skipped. States with many fully-curtailed events (Maranhão, Ceará) had been undercounted; states with large partial caps (Piauí ~5×, RN/BA/PB/PE ~2×) overcounted. All other loaders audited — no other loader shares this bug class.
- **Norway NO5 hydro** (PR #119) — loader queried only ENTSO-E B12 (run-of-river); NO5 Bergen/West reservoir hydro is reported under B11. `fetchHydroSeries()` now queries B11 + B12 and merges, restoring ~6 weeks of stalled live data.
- **NYISO solar data-gap** (PR #119) — EIA's NYIS SUN feed returned all-zero rows for ~24 days, degrading both fuels to a stale snapshot. The loader now keeps wind live and synthesises solar from the wind profile × fallback split when an all-zero gap is detected.
- **`sourceStatus` accuracy** (PR #119) — multi-region loaders (ENTSO-E, Norway) that fell back to cached data for individual zones no longer mislabel those zones as `live`; per-zone fallbacks stamp staleness-aware `cached`/`degraded`.

### Changed — coverage / tiers
- **385 regions** (was 384) — `new-zealand-hydro` added 2026-05-24 (T1a, EMI nodal-price signal).
- **serbia-solar + north-macedonia-solar reverted live → estimated** (PR #119) — ENTSO-E A75 B16 (solar) feed ceased ~2026-05-13. Root cause is structural: EMS Serbia and MEPSO North Macedonia are non-EU Energy Community TSOs not bound by EU Reg 543/2013 (the EnC Secretariat flagged North Macedonia transparency as "well below required levels"). Both re-anchored to IRENA RCS 2025 statics (Serbia 0.007 TWh/yr; NMK 0.02 TWh/yr — a noted underestimate given NMK's 833 MW→1.2 GW build-out). The wind feeds (B19) remain live.
- **Tier tally** (counted from `src/lib/regions.ts`): T1a=148, T1b=9, T1c=1, T2=6, T2-flare=8, T3=213 (total 385).

### Changed — paper / figures
- **Numbers refreshed against corrected snapshots** (PR #109): verified wasted total 338.8 → **293.7 TWh/yr**; T1 curtailed renewables 184.5 → **138.9 TWh** (−25%, Brazil-driven); wasted/Bitcoin 171% → **149%**; curtailed-alone/Bitcoin 93.4% → **70%**; foregone revenue $16.2B → **$14.3B**; priced verified regions 186 → **118**. §3 reframed flare-led (53% flare / 47% curtailed renewables).
- **New Figure 1 "two evidence bases" claim-cascade** (PR #108) — argument-tree contrasting the six-source policy edifice against 166 primary measurements (158 live feeds + 8 flare basins). Globe + map renumbered to Figures 2/3.

## [1.3.1] — 2026-05-12

Pre-launch verification hotfix. v1.3.0 shipped with the figure-rendering scripts (`scripts/validation/figure1_global_map.py`, `figure4_coverage_map.py`) still using the pre-PR-#88 tier-vocabulary regex (`live|static|flare`), which silently skipped every `tier: "anchored"` or `tier: "estimated"` row after the 2026-05-10 refactor renamed the buckets. Result: Figure 4 showed only 159 T1 regions instead of 384, and Figure 1 showed 0 T2/T3 dots. Caught during the launch verification pass.

### Fixed
- **`scripts/validation/figure1_global_map.py` and `figure4_coverage_map.py`** — regex now matches the full post-PR-#88 alternation (`live | live-domestic-anchored | live-neighbour-anchored | anchored | estimated`) plus legacy `static | flare` as a backstop. Captures `kind` (orthogonal to tier) and routes `tier: "anchored"` to T2-flare when `kind == "flare"` or T2-annual-calibrated otherwise. Both figures regenerated; Figure 4 now correctly shows T1=159, T2=6, T2-flare=8, T3=211 (total 384).

### Changed — paper accuracy
- **`docs/paper/01-background-and-summary.md`, `docs/paper/02-methods.md`, `docs/paper/every-last-joule-scientific-data-draft.md`** — Japan utility list updated. The paper now identifies which seven utilities currently produce live data (Kyushu, Tohoku, Chugoku, Shikoku, Kansai, Hokuriku, Okinawa) and which three (Chubu — dead `denki-yoho.chuden.jp` endpoint; TEPCO — `juyo-d-j.csv` renamed to demand-only `juyo-d1-j.csv`; Hokkaido — parser overcounting 10×) emit typical-shape estimate after the 2026-05-10 upstream audit (PR #90). Matches the canonical tier-counts golden file.

### Notes
- v1.3.0 Zenodo deposit (`10.5281/zenodo.20135933`) retains the broken figures; v1.3.1 mints a corrected deposit. Concept DOI `10.5281/zenodo.19835411` resolves to v1.3.1 going forward.

## [1.3.0] — 2026-05-12

Zenodo DOI: pending mint on tag push (concept DOI [10.5281/zenodo.19835411](https://doi.org/10.5281/zenodo.19835411) always resolves to latest). v1.3.0 bundles the discipline-layer sprint (sourceProvenance + CI gate), the v1.2.1 IRENA/Balkans expansion (which was never propagated into CITATION.cff), the audit-fixes sprint (PRs #84–#92), the audit follow-up + India SLDC retier (PRs #88, #95–#96), and the post-redesign accuracy keepers (solar-physics night mask, italic Joule wordmark, PR #96 M/L/L revert).

### Pre-launch teal purge (2026-05-12)
- **Tier-1 colour swap in figures + paper text.** Static figure-rendering palette migrated from teal `#2a9d8f` to cyan `#38b0d8` (Deepcurrent brand-strong), distinct from amber/terracotta/brown and legible on white print. Applied across `scripts/validation/figure{1..5}_*.py` and `scripts/dari/generate-charts.py`. All five Scientific Data figures and five DARI charts regenerated.
- **Paper prose rewrites.** Every "teal" descriptor in `docs/paper/01-06-*.md`, `docs/paper/figure-captions.md`, `docs/paper/every-last-joule-scientific-data-draft.md`, `docs/known-limitations.md`, and `docs/figures/README.md` rewritten to match the rendered cyan or the live theme's brand colour (`--brand`: saffron `#ffd05a` on Sunfire, cyan `#64d8ff` on Deepcurrent).
- **Style-system clean-up.** `src/style.css` legacy `--teal-{400,500,600}` aliases removed; chrome rules migrated to `var(--brand)` / `var(--brand-strong)` semantic tokens; literal `rgba(20, 175, 172, …)` references migrated to `rgba(var(--brand-rgb), …)`. New `--brand-rgb` token added to both Sunfire and Deepcurrent theme blocks. `--shadow-teal` renamed to `--shadow-brand`; `.dot-teal` class renamed to `.dot-brand`.
- **DARI page palette swap.** `docs/dari/paper.html` `--teal*` palette renamed to `--accent*` and re-tinted to cyan (`#38b0d8` / `#66cfee` / `#E6F4FB`) to stay theme-coherent. Class name `.stat-num.teal` renamed to `.stat-num.accent`.

### Changed — Region tier accounting (post-1.2.0)
- **`T1a` 152 → 149.** PR #96 (2026-05-11) reverted Malta / Lithuania / Latvia from `tier: "live"` to `tier: "estimated"` after ENTSO-E A75 verification showed no published curtailment rate for those three bidding zones; emitted runtime data was already routing through the IRENA-anchored statics fallback. Loader-declared "live" was a forward-looking hope, not the observed flow.
- **`T1a` net Japan downgrade.** PR #90 demoted `japan-chubu`, `japan-tepco`, `japan-hokkaido` to `tier: "estimated"` after the upstream investigation found `chubu` had a dead `denki-yoho.chuden.jp` endpoint, `tepco` had renamed `juyo-d-j.csv → juyo-d1-j.csv` to a demand-only file, and `hokkaido` was parsing all-renewables MW as solar-only at a 10× overcount. Future-work TEPCO monthly-CSV migration documented in the loader JSDocs.
- **Final tally:** T1a 149 · T1b 9 · T1c 1 · T2 6 · T2-flare 8 · T3 211 · total 384. Golden file at `scripts/ci/golden/tier-counts.json` is canonical; `npx tsx scripts/tally-tiers.ts` emits live counts from `src/lib/regions.ts`.

### Added — Solar-physics night mask (2026-05-12, accuracy correction)
- **New helper `src/lib/solar-mask.ts`.** Zeroes out any UTC hour where the sun is below the horizon for that region's longitude. Applied post-load in `src/index.md` to every region of `kind: "solar"`. Fixes a class of accuracy bug where grid-operator solar feeds (CAISO, PJM, MISO, SPP, NYISO, ERCOT, BPA) report ~0.10 GW of "solar curtailment" at local midnight — most likely battery discharge mis-categorised as solar in the EIA fuel-type breakdown.
- **Approximate model.** `offsetHours = lon / 15` (no DST), fixed 06:00–19:00 local daylight window. Good for ±45° lat regions; high-lat winter would need a seasonal sunrise/sunset model. `peakGW` is recomputed from the masked profile. Limitations documented inline in the helper's JSDoc.

### Added — Italic "Joule" wordmark accent (2026-05-12)
- **Sticky-header wordmark.** `<span class="app-wordmark-accent">Joule</span>` in Fraunces italic (already loaded for both themes), picks up `--brand` so it tints saffron on Sunfire and cyan on Deepcurrent automatically. Rescued from the reverted Ledger redesign — survives because it sits cleanly on the existing theme system without requiring the Ledger palette.

### Audit-fixes sprint (2026-05-10, PRs #84–#92)
- **PR #84 — `fix/loader-wiring-blockers`.** Belgium / Peru / South Africa / WA-SWIS spread fixes. Runtime `assertCanonicalRegionData(regionData, REGIONS)` wired into `src/index.md` — turns silent loader-key mismatches into loud page-hangs. Strengthened integrity check verifies 24-element profile, not just key presence. Dead `ercot-native` fetch removed.
- **PR #85 — `feat/japan-regional-wiring`.** 9 Japan regional loaders wired into the dashboard (chubu, chugoku, hokkaido, hokuriku, kansai, okinawa, shikoku, tepco, tohoku — previously declared `tier: "live"` but never fetched).
- **PR #86 — `test/loader-and-pillar-invariants`.** Pillar-base-inside-country sweep test for all 384 regions (351 pass, 32 skipped for 110m-omitted islands, 2 `it.todo` for known-bug coords).
- **PR #87 — `chore/dead-code-purge`.** Build-time price/fx data layer fully removed; orphan loaders (`japan.json.ts`, `india-{north,south,west}.json.ts`), `unit-toggle.js`, `caiso-oasis` fixture, dead unit-toggle CSS rules. Region-count drift fixed across README / observablehq.config / dataset/README / about.md / tests/regions.test.ts.
- **PR #88 — `refactor/tier-taxonomy-india-sldc`.** `static→estimated`, `flare→anchored`; `kind` orthogonal to `tier`. India SLDC scaffolding (`readStateSldcCurtailment` helper + CSV ingestion path, opportunistic, no-op until SLDC CSVs land). `build_region_docs.py` regex fixed to tolerate `sourceProvenance` field. 387 validation docs regenerated, 7 cited docs (alberta-wind + 6 India SLDC) hand-preserved.
- **PR #89 — `fix/pillar-coords-guinea-guatemala`.** Corrected coordinates for `guinea` (was in the Atlantic ~50 km west of Guinea-Bissau, looked like a copy-paste from the adjacent row) and `guatemala-siepac` (was inside Honduras east of Tegucigalpa). Pillar test grew from 351 active + 2 todo → 353 active passing.
- **PR #90 — `fix/japan-upstream`.** Japan upstream investigation outcome described above.
- **PR #91 — `test/island-polygon-overrides`.** Pillar-polygon override mechanism. `tests/fixtures/region-polygon-overrides.geo.json` maps `region.id` → custom GeoJSON polygon. Used for `japan-okinawa`, `jeju`, `vanuatu` whose islands are excluded from `countries-110m.json`. Test sweep grew from 353 → 356 active passing.
- **PR #92 — `feat/build_region_docs_markers`.** `<!-- BEGIN MANUAL --> ... <!-- END MANUAL -->` blocks survive regeneration via section-heading anchoring. 19 new tests. Wraps follow-ups: 6 cited docs not yet wrapped (tracked in backlog).

### Audit-follow-up sprint (2026-05-11, PRs #93–#96)
- **PR #93 — `fix/denmark-splitregion-keys`.** Denmark 4-key wiring (zone × fuel) fixed; latent bug since PR #48.
- **PR #94 — `fix/lost-work-recovery`.** Methodology counts, teal→yellow eyebrow, side-panel removal, theme-toggle labels (cosmetic).
- **PR #95 — `fix/live-data-and-france`.** Four converging data-flow fixes: (a) tier-aware tooltip badge — T2/T3 regions render `modeled · YYYY` / `anchored · YYYY` / `anchored · 24/7 baseload` instead of misleading `live · 861d ago`; (b) France `parseRteEco2MixCsv` skips blank-fuel forecast rows (fixes future-dated `lastUpdated`); (c) NZ EMI loader migrated to `emidatasets.blob.core.windows.net/publicdata/...` with 5-month lookback for publish-lag; (d) `prebuild: rm -rf src/.observablehq/cache` defeats Vercel build-cache + Observable Framework's `useStale:true`.
- **PR #96 — `fix(launch)/mll-tier-revert`.** Malta / Lithuania / Latvia reverted live → estimated (described in tier-accounting section above).

[1.2.1] — 2026-05-05
-----

Note: v1.2.1 was minted to Zenodo as `10.5281/zenodo.20045637` on 2026-05-05 with the post-IRENA/Balkans state, but `CITATION.cff` and `dataset/README.md` were not bumped from 1.2.0 in the same pass. The audit-sprint work that landed afterwards (PRs #84–#92) plus the discipline-layer sweep below all roll forward into v1.3.0 above.

### Changed — `sourceProvenance` sweep complete + CI gate enforced (2026-05-08)
- **All 384 regions in `src/lib/regions.ts` now declare `sourceProvenance` explicitly.** Distribution: 172 `verified` (most live-tier regions plus the 8 GGFR flare regions), 7 `official-lead` (the 6 India SLDCs plus Colombia — all loaders-wired-but-emitting-fallback cases that the gate is designed to flag), 205 `modelled-fallback` (T3 regions with typical-shape profiles scaled to published anchors).
- **CI gate flipped from warn-on-undefined to fail-on-undefined.** `scripts/ci/check-source-provenance-coherence.ts` previously emitted a warning when a region lacked `sourceProvenance`; now treats it as a violation and exits 1. New regions cannot land without an explicit declaration. Self-test fixture for `(T1a-live-tso, undefined)` updated to assert `violation` rather than `ok-warn`.
- **JSDoc on `Region.sourceProvenance` updated** to document the post-sweep contract: the field is type-optional for ergonomics but the CI gate is the enforcement layer.

### Added — `sourceProvenance` field (2026-05-08, schema patch)
- **New nullable enum field on per-region snapshots** — `sourceProvenance: "verified" | "official-lead" | "modelled-fallback" | null`. Orthogonal to the existing `confidenceTier` and to the existing `sourceStatus` (per-fetch freshness) field. Records what kind of upstream link a region has, distinct from how the data flowed on the latest fetch. See [`docs/methodology/tier-classification-guide.md#source-provenance-orthogonal-to-tier`](../docs/methodology/tier-classification-guide.md#source-provenance-orthogonal-to-tier).
- **Three worked-example annotations** (subsequently expanded to all 384 — see entry above) — `alberta-wind` (verified), `india-rajasthan` (official-lead), `india-karnataka` (official-lead).
- **New CI gate** — `scripts/ci/check-source-provenance-coherence.ts` validates the legal `(confidenceTier, sourceProvenance)` matrix at declaration time. Catches the v1.1.1 India SLDC class of mis-declaration (`(T1a-live-tso, official-lead)` is a CI-rejected red flag). 16-fixture self-test (`--self-test` flag).
- **Schema bump deferred** — this is an additive nullable field (patch bump per [SCHEMA.md](SCHEMA.md) SemVer convention). The CITATION.cff version stays at 1.2.0 until the next Zenodo upload; the bump to 1.2.1 will accompany that release rather than landing here independently.

### Added — Phase 2 IRENA T3 anchors (2026-05-04, T3 ×11)
- **`albania`** (T3-static, solar): IRENA RE Statistics 2024. ~240 MW solar installed (Karavasta 140 MW + Spitalla 100 MW); wind negligible. Curtailment modelled at ~2% per regional default. Albania was previously excluded from PR #45 but is included here given measurable solar capacity.
- **`georgia`** (T3-static, solar): IRENA RE Statistics 2024. ~100 MW solar+wind combined; ~1.8 GW hydro. Curtailment modelled at ~2% per regional default.
- **`armenia`** (T3-static, solar): IRENA RE Statistics 2024. ~180 MW solar capacity, growing post-2020. Curtailment modelled at ~2% per regional default.
- **`azerbaijan`** (T3-static, mixed): IRENA RE Statistics 2024. ~200 MW solar + ~200 MW wind in operation post-2023. Curtailment modelled at ~2% per regional default.
- **`uzbekistan`** (T3-static, solar): IRENA RE Statistics 2024. ~1-2 GW utility-scale solar build-out post-2021. Curtailment modelled at ~2% per regional default.
- **`sri-lanka`** (T3-static, mixed): IRENA RE Statistics 2024. ~450 MW solar + ~300 MW wind operational. Curtailment modelled at ~2% per regional default.
- **`sudan`** (T3-static, solar): IRENA RE Statistics 2024. Utility solar deployed; ongoing conflict introduces data uncertainty. Curtailment modelled at ~2% per regional default.
- **`venezuela`** (T3-static, wind): IRENA RE Statistics 2024. Paraguaná wind farm ~100 MW; grid distress limits VRE output. Curtailment modelled at ~2% per regional default.
- **`laos`** (T3-static, solar): IRENA RE Statistics 2024. Hydro-export economy; some utility solar deployed. Curtailment modelled at ~2% per regional default.
- **`cambodia`** (T3-static, solar): IRENA RE Statistics 2024. ~470 MW solar 2024, rapid solar growth. Curtailment modelled at ~2% per regional default.
- **`myanmar`** (T3-static, solar): IRENA RE Statistics 2024. Some utility solar; post-coup data validity uncertainty. Curtailment modelled at ~2% per regional default.
- **Skipped — Bhutan**: Hydro-only per IRENA RE Statistics 2024; no dispatch-driven VRE; structural hydro spill excluded per methodology.
- **Skipped — Kyrgyzstan**: Hydro-dominant; VRE combined solar+wind <50 MW threshold per IRENA RE Statistics 2024.
- **Skipped — Tajikistan**: Hydro-dominant; VRE combined solar+wind <50 MW threshold per IRENA RE Statistics 2024.
- **Tier counts**: T3 124 → 135 (+11); total regions 253 → 264 (+11)

### Added — ENTSO-E Balkans + Baltics expansion (2026-05-04, T1a ×12)
- **`serbia`** (T1a-live-tso, mixed): EMS Serbia ENTSO-E A75 feed. Regional default calibration (solar 2%, wind 3%) — no published Serbian curtailment anchor found. IRENA RE Statistics 2024 capacity anchor used for order-of-magnitude check.
- **`bosnia-and-herzegovina`** (T1a-live-tso, hydro): JPCC Krajina A75 feed. Hydro-dominated; structural hydro spill excluded per methodology (dispatch-driven VRE curtailment negligible). Published A75 generation feed confirmed.
- **`north-macedonia`** (T1a-live-tso, mixed): MEPSO ENTSO-E A75 feed. Regional defaults (solar 2%, wind 3%) — no published Macedonian anchor found.
- **`montenegro`** (T1a-live-tso, hydro): CGES Montenegro A75 feed. Hydro-dominated; structural hydro spill excluded per methodology.
- **`croatia`** (T1a-live-tso, mixed): HOPS Croatia ENTSO-E A75 feed. Regional defaults (solar 2%, wind 2.5%) — no published HOPS anchor found.
- **`slovenia`** (T1a-live-tso, mixed): ELES Slovenia ENTSO-E A75 feed. Regional defaults (solar 2%, wind 2%) — no published ELES anchor found.
- **`slovakia`** (T1a-live-tso, mixed): SEPS Slovakia ENTSO-E A75 feed. Regional defaults (solar 2.5%, wind 2%) — no published SEPS anchor found.
- **`lithuania`** (T1a-live-tso, wind): Litgrid Lithuania ENTSO-E A75 feed. Wind 2.5% rate anchored to Litgrid 2024 published curtailment data.
- **`latvia`** (T1a-live-tso, wind): AST Latvia ENTSO-E A75 feed. Wind 2.5% regional default — no published Latvian anchor found.
- **`luxembourg`** (T1a-live-tso, mixed): Cegedel Luxembourg ENTSO-E A75 feed. Small grid (PV+wind <0.5 GW). Regional defaults (solar 2%, wind 2%) — no published anchor found.
- **`malta`** (T1a-live-tso, solar): Enemalta ENTSO-E A75 feed. PV-dominant island grid. Solar 2% regional default — no published Maltese anchor found.
- **`moldova`** (T1a-live-tso, mixed): Moldelectrica A75 via MEPSO protocol (cross-border coordination with UA/RO; Moldova not ENTSO-E-synchronised). Regional defaults (solar 2%, wind 3%) — no published anchor found.
- Albania intentionally excluded: Hydro-dominated per IRENA RE Statistics 2024, no published A75 anchor found, and structural hydro spill excluded per methodology (hydro spill is not dispatch-driven VRE curtailment).

### Changed — Baltics retirement, Estonia broken out (2026-05-04)
- **`baltics` removed** (was T1b live-domestic-anchored, EIC `10YLT-1001A0008Q`): the legacy "Baltic states" region was always a Lithuania-only A75 feed labelled as a 3-country aggregate. With `lithuania` and `latvia` now broken out as proper T1a regions in this release (and using the same EIC for Lithuania), keeping `baltics` would have double-counted Lithuanian wind curtailment.
- **`estonia` added** (T1a-live-tso, wind): Elering Estonia ENTSO-E A75 feed (EIC `10Y1001A1001A39I`). Wind 2.5% regional default — no published Estonian anchor found. Estonia's solar is dominated by behind-meter distributed PV that does not appear in A75; wind is the dispatch-curtailable component.

### Tier counts (after Balkans+Baltics + estonia swap)
- T1a 100 → 113 (+13: 12 new ENTSO-E countries + estonia replacing baltics)
- T1b 6 → 5 (-1: baltics retired)
- Total live unchanged delta: 107 → 119
- Total regions: 241 → 253

## [1.2.0] — 2026-05-03

Zenodo DOI: [10.5281/zenodo.20000400](https://doi.org/10.5281/zenodo.20000400) · concept DOI [10.5281/zenodo.19835411](https://doi.org/10.5281/zenodo.19835411).

### Changed — India SLDC tier honesty (2026-05-03)
- Six India state-SLDC loaders (`india-andhra-pradesh`, `india-gujarat`, `india-karnataka`, `india-maharashtra`, `india-rajasthan`, `india-tamil-nadu`) had been declared T1a-live-tso in v1.1.1 in anticipation of an India-egress relay; the live SLDC paths are not yet wired so emitted data was actually T3-modelled typical-shape. Tier and uncertainty envelope now match emitted data: T3-modelled (±40%, was ±15%). Will be promoted back to T1a-live-tso as each SLDC parser ships — tracking in [#43](https://github.com/honeybeesquad/every-last-joule-dashboard/issues/43).
- Net tier accounting: T1a 106 → 100, T3 118 → 124, total stays 241.

### Fixed — T2-flare bucket-derivation (2026-05-03)
- The T2-flare presentational bucket previously derived from a hardcoded `FLARE_IDS` set in `scripts/lib/tier-resolution.ts`; the four flare regions added in v1.2.0 (qatar, kuwait, russia-yamal, russia-e-siberia) silently bucketed into T2 instead of T2-flare even though their canonical `Region.tier` was correct. Bucket now keys directly off `Region.tier === "flare"` so adding a flare region is a single-table change. New invariant in `scripts/ci/check-tier-coherence.ts` asserts `tier === "flare" ⇔ bucket === "T2-flare"`.

### Added — Dashboard header reads version live from Zenodo (2026-05-03)
- New build-time loader (`src/data/zenodo-version.json.ts`) hits the Zenodo concept-DOI versions endpoint and emits `{version, doi, recordUrl}`. The dashboard header at `everylastjoule.com` now reads this and links the version to the Zenodo record. Falls back to `dataset/CITATION.cff` if the API is unreachable at build time. Auto-bumps with each release.

### Added — Russia flare + NE China wind (2026-05-03)
- `russia-yamal` (T2-flare, flat): GGFR 2024 Yamal-Nenets, 10.0 TWh/yr.
- `russia-e-siberia` (T2-flare, flat): GGFR 2024 East Siberia, 9.0 TWh/yr.
- `china-hebei` (T3, wind): NEA 2024, ~2 TWh/yr.
- `china-heilongjiang` (T3, wind): NEA 2024, ~1.5 TWh/yr.
- `china-jilin` (T3, wind): NEA 2024, ~1 TWh/yr.
- Tier counts: T2-flare 6→8, T3 115→118, total 236→241.

### Added — Phase-2.7 misc T3/T2-flare static regions (2026-05-03)
- **`qatar`** (T2-flare, flat 24/7): GGFR 2024 Qatar offshore+onshore flare composite (QatarEnergy; North Field condensate + onshore oil field flaring). 0.7 TWh/yr anchor. ±20% T2-flare envelope.
- **`kuwait`** (T2-flare, flat 24/7): GGFR 2024 Kuwait Burgan + Wafra flare composite (KOC; Greater Burgan oil field + South Kuwait gas flaring). 0.4 TWh/yr anchor. ±20% T2-flare envelope.
- **`tva`** (T3-modelled, solar): TVA Sustainability Report 2024 provisional 0.05 TWh/yr. SE-US solar curtailment; localSolarPeakUTC 17.5 (CST/EST straddle). At inclusion threshold; TVA JSON-API path documented for future Pattern-A promotion. ±40% T3 envelope.
- Tier counts: T2-flare 4→6, T3 114→115, total 233→236.

### Changed — Philippines RTD investigation (2026-05-03, kept at T3)
- IEMOP RTD data confirmed publicly accessible (no auth). URL pattern: `https://www.iemop.ph/wp-content/uploads/downloads/data/RTD/RTD_YYYYMMDDHHOO.zip`. 84 renewable resources identified by SOL/WIN name suffix across CLUZ/CVIS/CMIN regions. Curtailment cannot be derived from dispatch-only data without an available-capacity model (weather/CF). Upgrade path to T1b documented in loader comment. Both `philippines-solar` and `philippines-wind` remain T3.

## [1.1.1] — 2026-05-03

### Added — India W1–W3 state-level T1a loaders (2026-05-02 → 2026-05-03, T1a ×6)
- **`india-rajasthan`** (renamed from `india-north`): RRVPNL SLDC wired as intended T1a-live-tso source (~3.5 TWh/yr solar, Ember). Geoblocked from non-Indian IPs; typical-shape fallback with double-`applyUncertainty` to force T1a tier override of T3-modelled builder. Lands once an India-egress relay is available. (W1, #31)
- **`india-gujarat`** (T1a-live-tso, solar): GSLDC / GETCO at `sldc.gujarat.gov.in`, calibrated to POSOCO/Ember 2024 (~1.0 TWh/yr, Khavda-Kutch transmission bottlenecks). Geoblocked; typical-shape fallback. (W2, #32)
- **`india-tamil-nadu`** (T1a-live-tso, wind): TNSLDC / TANTRANSCO at `tnsldc.com`, POSOCO South Region 2024 (~1.0 TWh/yr; India's largest wind state). Geoblocked; typical-shape wind fallback. (W2, #32)
- **`india-karnataka`** (T1a-live-tso, solar): KSLDC at `ksldc.in`, POSOCO South Region residual (~0.5 TWh/yr; Pavagada + Bidar). Reachable in April 2026 probe; parser scaffolded. (W2, #32)
- **`india-andhra-pradesh`** + **`india-maharashtra`** (T1a-live-tso): two further state-level loaders matching the W2 pattern. (W3)
- All six replace earlier `india-south` / `india-west` T3 aggregates and use the double-`applyUncertainty` pattern (T3 builder → T1a override). India total: ~7 TWh/yr T1a-anchored across six states.

### Changed — Tier reclassifications (post-merge consistency)
- **`colombia`**: T1a → **T1b** (live-domestic-anchored). Direct XM SinerGox API probe (`servapibi.xm.com.co/daily`, `MetricId=VertEner`, `Entity=Sistema`) added as primary live path with committed CSV relay fallback. ENSO-cycle range (0.53–13.12 TWh/yr) exceeds ±15% T1a envelope; ±50% T1b is the honest representation for this hydro-dominant grid. (W1, #31)
- **`italy-sicily`**: T1a → **T1b** to align with Italy-Sardinia / Italy-North-Zone treatment.

### Changed — Figures 1 & 4 regenerated for 233-region state
- `docs/figures/figure1_global_map.{pdf,png}` and `docs/figures/figure4_tier_coverage.{pdf,png}` regenerated from current `src/lib/regions.ts` + `data/snapshots/last-good/*.json`. 233 dots tier-coloured, 129 with live peak GW (sum 51.5 GW). T1a=106 / T1b=6 / T1c=1 / T2=2 / T2-flare=4 / T3=114.
- Fixed the figure-build regex that previously only matched tier `live|static|flare`, silently dropping T1b/T1c regions (`netherlands`, `italy-sardinia`, `italy-north-zone`, `baltics`, `colombia`, `italy-sicily`).

### Changed — Paper number sweep 230 → 233
- All region-count references updated across `docs/paper/01-background-and-summary.md`, `02-methods.md` tier table, `04-technical-validation.md`, `05-usage-notes.md`, `06-code-availability.md`, `README.md`, and `dataset/README.md`. Final tier counts: T1a=106, T1b=6, T1c=1, T2=2, T2-flare=4, T3=114.

### Added — W2 China provinces batch (2026-05-02, T3 ×19)
- **19 new T3-modelled static regions** covering remaining Chinese provinces with measurable curtailment per NEA 2024 provincial RE monitoring bulletin. Total: ~23.5 TWh/yr across all 19 provinces (bottom-up sum of per-province NEA utilisation rate × generation anchors). Combined China block: ~88.9 TWh (27 provinces), consistent with NEA-implied national total of ~84.7 TWh within Sichuan hydro uncertainty (±8 TWh). T3-modelled bucket. Source: https://www.nea.gov.cn/20251113/cc1fb0298a2944f8bd5441f67c9be9b3/c.html
- `china-shandong` (solar, ~4.5 TWh/yr), `china-guangdong` (mixed, ~3.2), `china-jiangsu` (mixed, ~2.8), `china-anhui` (solar, ~2.1), `china-hunan` (mixed, ~1.9), `china-liaoning` (wind, ~1.6), `china-hubei` (mixed, ~1.5), `china-shanxi` (mixed, ~1.4), `china-shaanxi` (solar, ~1.1), `china-zhejiang` (mixed, ~0.8), `china-henan` (solar, ~0.7), `china-fujian` (mixed, ~0.6), `china-jiangxi` (solar, ~0.4), `china-beijing` (solar, ~0.28), `china-guizhou` (mixed, ~0.25), `china-chongqing` (mixed, ~0.22), `china-tianjin` (mixed, ~0.16), `china-hainan` (solar, ~0.01), `china-shanghai` (solar, ~0.01).
- All 19 use `buildTypicalSolarRegion` / `buildTypicalMixedRegion` / `buildTypicalWindRegion` with NEA 2024 anchors. Region count: 211 → 230. T3 count: 98 → 117.

### Added — Japan W1 per-utility batch (2026-05-02, T1a ×8)
- **`japan-kyushu`** (renamed from `japan`): Kyushu Electric area-demand CSV, 5-min solar, RATE=0.10. ~1.7 TWh/yr (OCCTO FY2024). T1a-live-tso. `src/data/japan-kyushu.json.ts`.
- **`japan-tohoku`**: Tohoku Electric 30-min CSV — direct 太陽光出力制御量+風力出力制御量 columns. ~1.5–2 TWh/yr rising trend (OCCTO FY2024). T1a-live-tso. `src/data/japan-tohoku.json.ts`.
- **`japan-chugoku`**: Chugoku Electric juyo CSV, RATE=0.06. ~0.40 TWh/yr. T1a-live-tso.
- **`japan-shikoku`**: Shikoku Electric T&D juyo CSV, RATE=0.07. ~0.30 TWh/yr. T1a-live-tso.
- **`japan-hokkaido`**: Hokkaido Electric juyo CSV, RATE=0.05. ~0.10 TWh/yr. T1a-live-tso.
- **`japan-kansai`**: Kansai Electric T&D juyo CSV, RATE=0.01. ~0.05 TWh/yr. T1a-live-tso.
- **`japan-chubu`**: Chubu Electric Power Grid juyo CSV, RATE=0.01. ~0.05 TWh/yr. T1a-live-tso.
- **`japan-tepco`**: TEPCO Power Grid juyo CSV, RATE=0.01. ~0.05 TWh/yr. T1a-live-tso.
- **`japan-hokuriku`**: Hokuriku Electric juyo CSV, RATE=0.01. ~0.02 TWh/yr. T1a-live-tso.
- **`japan-okinawa`**: Okinawa Electric juyo CSV, RATE=0.02. ~0.04 TWh/yr. T1a-live-tso.
- All 10 Japan utilities use HTTP/1.1-forced HTTPS (`fetchHttp1Bytes`) to bypass WAF fingerprinting, Shift-JIS decoding, 30-day trailing loop. Region count: 208 → 216. T1a count: 93 → 101.

### Removed — Japan W1 per-utility batch (2026-05-02)
- `japan` (Kyushu-only aggregate) removed; replaced by `japan-kyushu`.

## [1.1.0] — 2026-05-01

### Added — S1 Validation sprint (130 per-region triangulation MDs)
- `docs/validation/<region>.md` for every tier-live region plus every static/flare region with a public anchor (130 region files plus a directory README and `_template.md` scaffold = 132 *.md total in the directory). Each region file carries a commit-grade discrepancy analysis vs. published TSO / ISO / IMM / SoM / IRENA / Ember / GGFR annuals.
- `scripts/validation/enrich_discrepancy.py` — gemini-2.5-flash-backed enrichment script with rule 4 enforced ("say 'no anchor extracted' rather than making one up"). Idempotent via `--skip-enriched`.
- `scripts/validation/external-anchors.json` — 123 per-region anchor records keyed by `regions.ts` ID, with `tso_annual_latest` plus, where available, year-specific `tso_annual_YYYY` totals, source URLs, and quoted phrases. The strict subset of 23 region-year pairs that have *both* a multi-year backfill *and* an exact-year TSO total feeds Figure 2; the broader anchor pool backs the per-region validation MDs. Figure 4 is independent of the anchor pool — it reads region tiers directly from `src/lib/regions.ts`.

### Added — HB Historical Backfill sprint (2020–2026 hourly reconstruction)
- `data/historical/curtailment_backfill.parquet` (2,590,195 hourly rows × 29 regions × 7 years) — seven-year hourly curtailment reconstruction via generation × calibrated-rate for every T1-live-TSO region whose upstream archive supports multi-year history.
- `data/historical/backfill/<source>_<zone>_<year>.parquet` per-zone-per-year companion files — flat naming, drop-in for per-year-of-one-zone consumption without reading the consolidated archive.
- `data/historical/per_region_annual.parquet` (203 rows × 12 cols — `region_id`, `year`, `source`, `n_hourly_rows`, `annual_twh`, `peak_gw`, `confidence_tier`, `tier_fraction`, plus four `uncertainty_*` bounds) — annual rollup from backfill, built by `scripts/build_annual_rollup.py`. Feeds Figures 2 and 5.
- `scripts/backfill/` — per-source backfill loaders (23 ENTSO-E zones registered in `scripts/backfill/zones.json` of which 20 successfully reconstruct 2020–2026 — the remaining three, Finland / Italy-South / Norway NO5, lack the upstream-archive depth required and stay live-only — plus EIA 9 ISOs) matching the live-loader rate-application semantics byte-for-byte.
- `scripts/backfill/merge_to_parquet.py` — consolidation from per-source per-year partitions into the final archive.
- `docs/methodology/historical-backfill.md` — reconstruction methodology, per-year rate application, regime-change handling (Germany Oct 2021).

### Added — S2 Uncertainty sprint (tier model)
- Tier assignment fields on every `RegionData`: `confidenceTier` (`T1-live-TSO | T2-annual-calibrated | T3-modelled`), `uncertaintyLowGW`, `uncertaintyHighGW`.
- `src/lib/uncertainty.ts` — deterministic tier derivation + envelope calculation.
- `docs/methodology/uncertainty.md` — tier model, envelope rationale (2σ / ±15% / ±20% / ±40%), what the envelope does and does not cover.
- Rolling-history Parquet (`curtailment_history.parquet`) extended with `confidence_tier`, `uncertainty_low_gw`, `uncertainty_high_gw` columns; annual rollup (`per_region_annual.parquet`) carries the same three plus the matching `uncertainty_*_twh` envelope. The hourly backfill (`curtailment_backfill.parquet`) does *not* carry tier/envelope columns by design — the per-tier envelope is calibrated against annual aggregates and lives on the rollup; consumers attach uncertainty to an hourly slice via `region_id` join.

### Added — S3 Figures sprint (5 publication-grade figures)
- `docs/figures/figure1_global_map.{pdf,png}` — global curtailment snapshot (128 dots tier-coloured, √peakGW-scaled; top-8 labelled). Source: `src/lib/regions.ts` + `data/snapshots/last-good/*.json`.
- `docs/figures/figure2_validation_scatter.{pdf,png}` — backfill vs. TSO annual (23 region-years, tier bands, discrepancy classification). Source: `data/historical/figure2_validation_scatter.csv`.
- `docs/figures/figure3_temporal_trace.{pdf,png}` — daily global curtailment 2020–2026, EIA + ENTSO-E stacked (320.7 TWh archive). Source: `data/historical/figure3_daily_global.csv`.
- `docs/figures/figure4_coverage_map.{pdf,png}` — per-region confidence-tier coverage map (T1 62, T2 2, T2-flare 4, T3 60). Source: `src/lib/regions.ts` + `src/lib/uncertainty.ts::deriveTier`; counts emitted by `scripts/tally-tiers.ts`. (Figure originally rendered with T1 66 / T3 56 on 2026-04-24; the 2026-04-25 tier-overstatement fix demoted COES Peru, ESKOM South Africa, and EirGrid Ireland (Republic + Northern) from T1 to T3 across two batches — all four are reachability probes emitting calibrated typical-shape profiles, not measured dispatch series.)
- `docs/figures/figure5_top20_timeseries.{pdf,png}` — top-20 regions by mean annual TWh, 4×5 facet grid 2020–2026. Source: `data/historical/per_region_annual.parquet`.
- `docs/figures/README.md` — regeneration commands + Python dependency note (isolated `.venv` with `matplotlib + pyarrow`).
- `docs/paper/figure-captions.md` — journal-ready Scientific Data house-style captions for all 5 figures, each ≤90 words with source-data statement.

### Added — S3 Data Descriptor manuscript drafts
- `docs/paper/01-background-and-summary.md` (~740 words) — skeleton with argument thread; Simon keeps final voice.
- `docs/paper/02-methods.md` (~1,460 words) — scope, sources, calibration, backfill, tier model, agentic workflow disclosure.
- `docs/paper/03-data-records.md` (~1,320 words) — JSON snapshots, Parquet history, 7-yr backfill, annual rollup, scatter CSV, anchor table, validation MDs.
- `docs/paper/04-technical-validation.md` (~1,590 words) — 23 anchor pairs classified, 12 material discrepancies diagnosed.
- `docs/paper/05-usage-notes.md` (~940 words) — load examples, tier interpretation, structural gaps, citation, re-use suggestions.
- `docs/paper/06-code-availability.md` (~190 words) — repo pointer, dependencies, regeneration docs.
- `docs/paper/README.md` — section index with word counts and cross-reference map.

### Added — S3 dataset-level validation survey
- `docs/methodology/validation-discrepancies.md` — single document surveying all 23 Figure 2 pairs grouped by |Δ%|, diagnostic category (definitional / rate-over-calibration / rate-placeholder / regime-change / scope-mismatch / anchor-precision / anchor-approximation), and v1 recalibration candidates.

### Added — S4 FAIR sprint
- `dataset/FAIR.md` — replaced placeholder with 403-line evidence-grounded manual scorecard. 14/15 sub-principles pass; 1 partial (F1 DOI, scaffolded, mints on v1.0.0 tag). Cross-references every artefact in this repo.

### Changed
- Region count references updated from `122` → `128` across `dataset/README.md`, `dataset/CITATION.cff`, `dataset/LICENSE`, `dataset/CHANGELOG.md`, `dataset/SCHEMA.md`, `docs/academic-model/zenodo-setup.md`, `src/methodology.md` (9 textual references; counted authoritatively from `src/lib/regions.ts`).
- `dataset/schema/region-snapshot.schema.json` — added uncertainty fields (`uncertaintyLowGW`, `uncertaintyHighGW`, `confidenceTier`) to the per-region snapshot schema.
- **Zenodo DOI minted (2026-04-27)** — version DOI `10.5281/zenodo.19835566` pins v1.0.0; concept DOI `10.5281/zenodo.19835411` resolves to latest. Substituted the `TBA` placeholder across `dataset/CITATION.cff`, `dataset/README.md`, `README.md`, `docs/paper/05-usage-notes.md`, `docs/paper/README.md`. `dataset/FAIR.md` F1 sub-principle moved from *partial* to *pass*; headline scorecard now 15/15.
- **`.zenodo.json` at repo root** — Zenodo's GitHub integration only reads metadata from `.zenodo.json` at repo root (it does *not* read `dataset/CITATION.cff`). Without it, v1.0.0 was minted with creator = `honeybeesquad` (the GitHub org name) instead of *Collins, Simon*. The new file declares `upload_type: dataset`, the correct creator with ORCID, the CC-BY-4.0 licence, the keyword set, and `isSupplementTo`/`isDescribedBy` related-identifier links to the GitHub repo and live dashboard. The existing v1.0.0 Zenodo record was edited via the UI on 2026-04-28 to retro-fix creator, resource type, and title; DOI unchanged. Future tags auto-mint with correct metadata.

### Infrastructure
- `dataset/` subdirectory as the canonical academic-facing entry point (separate from the dashboard source).
- `dataset/SCHEMA.md` describing the Parquet history schema and per-region JSON snapshot schema.
- `dataset/CITATION.cff` machine-readable citation metadata.

## [1.0.0] — 2026-04-28

Initial archival release. Matches the state of the dashboard immediately before the Scientific Data submission sprint begins.

### Regions
- 128 regions registered in `src/lib/regions.ts`
- 77 active data loaders in `src/data/*.json.ts`
- 76 committed snapshots in `data/snapshots/last-good/`

### Live upstream feeds
- **ENTSO-E Transparency**: Germany, Iberia (ES/PT), Finland, France, Netherlands, Denmark-West, Switzerland, Norway NO1–NO5
- **EIA (US)**: CAISO, ERCOT-west, ERCOT-east, PJM, MISO, NYISO, ISO-NE, SPP, BPA
- **Elexon BMRS (UK)**: North Scotland, wider UK wind
- **AEMO NEMWeb (Australia)**: NSW, VIC, QLD, SA, TAS
- **ONS Brazil**: Northeast (cluster-disaggregated), South
- **CAMMESA Argentina**
- **COES Peru** (HTML scrape)
- **EirGrid Ireland** (HTML scrape)
- **IESO Ontario** (report portal)
- **AESO Alberta** (CSD servlet)
- **ESKOM South Africa** (data portal)

### Static-calibrated regions
- Chinese provinces (Gansu, Xinjiang, Inner Mongolia, Qinghai, Ningxia, Tibet, Sichuan, Yunnan) — calibrated against Ember China 2024
- Flare regions (Permian, West Siberia, South Iraq, East Saudi) — calibrated against GGFR 2025
- Structural gap jurisdictions documented in `docs/known-limitations.md`

### Audit documents merged before tag
- `docs/methodology/entsoe-rates.md` — ENTSO-E rate calibration audit
- `docs/methodology/china-provinces.md` — Chinese province calibration audit
- `docs/methodology/flare-ercot-brazil.md` — GGFR 2025 flare revision + ERCOT/Brazil methodology
- `docs/coverage-gaps-europe.md` — Europe coverage-gap audit

### Known at release
- Historical Parquet archive begins at first build post-v1.0.0 (time-series depth grows from there).
- 60 regions are T3-modelled — they pair a published annual anchor (Ember, IRENA, regulator report) with a typical diurnal/seasonal shape (solar cosine, wind broad-overnight, hydro monthly-seasonal, mixed fuel-share, or overnight geothermal venting). Coverage spans Ireland (Republic + Northern), Peru, South Africa (all reachability probes scaled to a published annual), Chinese provinces, most of South Asia, Africa, the Middle East outside flare, Latin America outside Brazil/Atacama, and Hawaii. Each is clearly labelled in `confidenceTier`; envelope is ±40% peakGW. See `docs/methodology/uncertainty.md` and the paper Technical Validation §4.5.
- Validation (per-region triangulation vs IRENA / Ember / TSO annuals) scheduled for S1 — see `docs/academic-model/2026-04-24-submission-plan.md`.
