# China provincial static-region methodology

Retrieval date for all web sources: 2026-04-24, except in "Bulletin rates, month by month".

> **Current figures.** Since 2026-12-24 wind and solar use the rates in "Bulletin rates, month by month": 188.2 TWh a year over 31 provinces, 0.65 of it in six wind fleets that have had a row since 2026-12-27. The estimates before that section are history, and serve only as loader fallbacks. Sichuan's hydro spill went from 30 to 10 TWh a year on the same day: see "Sichuan" under "Per-province notes".

## Executive summary

The dashboard models 27 Chinese provincial grids as static regions: 8 calibrated provinces from phase 1 (Sichuan, Xinjiang, Inner Mongolia, Gansu, Qinghai, Ningxia, Yunnan, Tibet/Xizang) plus 19 additional provinces added in the W2 batch on 2026-05-02. All remain annual-to-hourly synthetic profiles rather than measured hourly dispatch-down feeds.

For 2024, the China National Energy Administration (NEA) reported national utilisation rates of 95.9% for wind, 96.8% for solar PV, and about 99.0% for major river-basin hydro. Combining those rates with NEA-published national generation of 996.8 TWh wind, 838.3 TWh solar, and about 1,420 TWh hydro implies about 84.7 TWh of national renewable curtailment/spill: 42.6 TWh wind, 27.7 TWh solar, and 14.3 TWh hydro.

Province-level estimates are derived independently for each province from per-province NEA utilisation rates and published provincial generation data — they are not allocated from a national budget. The bottom-up sum of all 27 provinces is approximately 88.9 TWh/year: 65.4 TWh (original 8) + 23.5 TWh (W2 19). This slightly exceeds the NEA-implied national total by ~4 TWh (~5%), which is within the uncertainty range of the Sichuan hydro estimate (20–36 TWh, LOW confidence). No double-counting: all provinces are geographically non-overlapping with independent source chains.

## Before state

`gwPeak` is the modelled 24-hour profile peak before this calibration, not installed capacity.

| Province | Region ID | Kind | Annual TWh before | gwPeak before | Profile shape | localPeakUTC |
| --- | --- | ---: | ---: | ---: | --- | --- |
| Sichuan | `sichuan` | hydro | 30.0 | 1.64 GW | `hydro-seasonal`, `HYDRO_SEASONAL_SHARES.sichuan` | n/a |
| Xinjiang | `xinjiang` | solar | 15.0 | 6.57 GW | `solarProfile(6.33)` | 6.33 |
| Inner Mongolia | `inner-mongolia` | wind | 4.0 | 0.55 GW | `buildTypicalWindRegion(..., 15)` | wind peak 15 |
| Gansu | `gansu` | mixed | 3.0 | 0.69 GW | `buildTypicalMixedRegion`, 60% wind / 40% solar | solar 5, wind 15 |
| Qinghai | `qinghai` | solar | 1.5 | 0.65 GW | `buildTypicalSolarRegion(..., 5)` | 5 |
| Ningxia | `ningxia` | mixed | 1.0 | 0.27 GW | `buildTypicalMixedRegion`, 50% wind / 50% solar | solar 4.5, wind 15 |
| Yunnan | `yunnan` | hydro | 10.0 | 0.69 GW | `hydro-seasonal`, `HYDRO_SEASONAL_SHARES.yunnan` | n/a |
| Tibet/Xizang | `tibet` | hydro | 3.0 | 0.12 GW | `hydro-seasonal`, `HYDRO_SEASONAL_SHARES.tibet` | n/a |

## Calibration table

| Province | Kind | Annual TWh before | Annual TWh after | Source chain | Confidence | Uncertainty range |
| --- | --- | ---: | ---: | --- | --- | --- |
| Sichuan | hydro | 30.0 | 10.0 (since 2026-12-24; 30.0 before) | NEA's 2020 spill volume for Sichuan's main rivers, scaled by NEA's river rates to 2025 | LOW | 7-13 TWh, central 10.0 |
| Xinjiang | solar | 15.0 | 8.2 | NEA 2024 wind/PV utilisation; Huaon/NBS Xinjiang generation by fuel | MEDIUM | 6.8-10.0 TWh, central 8.2 |
| Inner Mongolia | wind | 4.0 | 12.6 | NEA 2024 Monxi/Mongdong wind/PV utilisation; Huaon/NBS Inner Mongolia generation by fuel | MEDIUM | 10.5-15.0 TWh, central 12.6 |
| Gansu | mixed | 3.0 | 6.1 | NEA 2024 wind/PV utilisation; Gansu MIIT 2024 generation by fuel | MEDIUM | 5.0-7.5 TWh, central 6.1 |
| Qinghai | solar | 1.5 | 4.1 | NEA 2024 wind/PV utilisation; Huaon/NBS Qinghai generation by fuel | MEDIUM | 3.3-5.2 TWh, central 4.1 |
| Ningxia | mixed | 1.0 | 2.0 | NEA 2024 wind/PV utilisation; Huaon/NBS Ningxia generation by fuel | MEDIUM | 1.5-2.6 TWh, central 2.0 |
| Yunnan | hydro | 10.0 | 1.8 | NEA 2024 wind/PV and Lancang River hydro utilisation; Yunnan 2024 generation data | LOW | 1.0-2.8 TWh, central 1.8 |
| Tibet/Xizang | hydro | 3.0 | 0.6 | NEA 2024 wind/PV utilisation; Huaon/NBS Tibet generation by fuel; small hydro-spill proxy | LOW | 0.4-0.9 TWh, central 0.6 |

## Calculation method

For wind and solar, the central calculation is:

```text
curtailed TWh = actual generation TWh * (1 / utilisation_rate - 1)
```

where utilisation rate is expressed as a decimal. For example, Gansu's 2024 PV utilisation was 91.3%, and its 2024 PV generation was 33.704 TWh, so implied PV curtailment is `33.704 * (1 / 0.913 - 1) = 3.21 TWh`. The same calculation is applied to wind, then summed.

For hydro, NEA publishes major river-basin effective water-energy utilisation rather than province-level spill. Hydro numbers are therefore lower confidence and use basin-to-province mapping:

- Sichuan: Dadu River, Yalong River, Jinsha River / upper Yangtze hydro conditions, with Sichuan public reporting of large summer spill events.
- Yunnan: Lancang River and southwest monsoon hydro, with a small 2024 hydro-spill proxy because NEA's Lancang River utilisation was 99.85%.
- Tibet/Xizang: no direct Yarlung-Tsangpo curtailment volume is public; the dashboard keeps only a small hydro-spill proxy and most of the 2024 central estimate comes from PV curtailment.

## Per-province notes

**Sichuan (re-estimated 2026-12-24: about 10 TWh a year, likely 7 to 13).** Until then the row carried 30 TWh, an upper bound: the worst river's rate on all of the province's hydro output. NEA has published better figures.

- **Base.** 20.2 TWh was spilled on Sichuan's main rivers in 2020, 53% of it on the Dadu ([NEA, January 2021](https://www.nea.gov.cn/2021-01/30/c_139708580.htm)). That is the last full-year volume found. For 2021 NEA gave nine months (10.2 TWh), and since then only rates.
- **Scaling.** Spill moves with (1 − u) / u, where u is NEA's utilisation of a river. The Dadu's part follows the Dadu. The rest follows the Yalong, the next-worst river in Sichuan.

  | | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: |
  | Dadu, utilisation | 86.81% | 92.83% | 94.94% | 95.11% | 93.21% | 92.58% |
  | Yalong, utilisation | 93.54% | 96.96% | 98.15% | 97.50% | 98.36% | 96.90% |
  | Sichuan's spill, TWh | 20.2 | 9.8 | 6.3 | 7.1 | 7.4 | **10.0** |

  The rates are from NEA's bulletins for [2022](https://newenergy.in-en.com/html/newenergy-2429676.shtml) and [2024](https://www.nea.gov.cn/20251113/cc1fb0298a2944f8bd5441f67c9be9b3/c.html). Those for 2025 are from a broker's report that quotes NEA ([Sinolink Securities, June 2026, figure 37](https://pdf.dfcfw.com/pdf/H3_AP202606051823272787_1.pdf)); its 2020 to 2024 agree with the bulletins to 0.1 point. NEA's own bulletin for 2025 was not found on 2026-12-24.
- **Checks.** They put the method out by a quarter or so, either way:
  - 2021: it gives 9.8 TWh. NEA's figures leave 10.2 to 12.3: [10.2 in Sichuan to September](https://hbj.nea.gov.cn/dtyw/gjnyjdt/202309/t20230917_107029.html), and at most the 2.1 that the whole country added [by December](http://www.nea.gov.cn/2022-01/28/c_1310445390.htm).
  - 2023: it gives 7.1 TWh. NEA's national rate of 99.4% leaves only 5 to 6 for all of China's main rivers, which made about 860 TWh in 2020 (NEA's volume over its rate).
  - 2025, by output: Yalong Hydro made 87.2 TWh (same broker's report), and the Dadu's stations about 70 in 2020 (NEA's volume over its rate). At the 2025 rates that is 8.4 TWh, before the smaller rivers.
- **Other counts.** A trade report of January 2025 puts Sichuan's spill at about 10 TWh a year since 2016, and at 3.37 TWh in July 2024 alone, at the stations the province dispatches ([Solarbe](https://cn.solarbe.com/news/20250103/92213.html)); that month is 45% of what the method gives for the year. State Grid Sichuan had 14.1 TWh in 2016, 12.2 in 2018 and 9.2 in 2019 ([Xinhua](https://www.scjg.gov.cn/news/4462.html)), where NEA's own figures come to 27.9 for 2019: it counts less. A [broker's series](https://finance.sina.com.cn/roll/2024-08-15/doc-incisrns3673292.shtml) has 16.6 TWh for 2022, more than NEA's rate leaves for all of China's main rivers that year (about 11).
- **Season.** NEA's volumes put 18% of 2020 in the first half, 63% in the third quarter and 19% in the fourth ([to June](https://www.nea.gov.cn/2021-07/28/c_1310091258.htm), [to September](https://www.nea.gov.cn/2020-10/30/c_139478872.htm)). For 2021 it is about 10, 76 and 14%. The row uses 14, 69 and 17%. How each part splits into months is assumed, on a wet season from June to October. Before, 31% fell in the first half.
- **What it does not hold.** Spill at small stations off the main rivers. NEA counts water that could have made power but for a lack of demand or lines, not floods above the turbines' capacity.

**Xinjiang.** Curtailment is mainly wind and solar export congestion in large desert bases, but the dashboard keeps a solar-shaped profile because the region's visual timing is currently represented by a typical PV day. NEA's 2024 rates imply about 5.0 TWh wind curtailment and 3.2 TWh PV curtailment from Huaon/NBS generation data, for 8.2 TWh central.

**Inner Mongolia.** The mechanism is wind-dominant transmission bottlenecking in the Monxi/Mongdong grids, with smaller PV shoulder-hour curtailment. NEA reports Monxi and Mongdong separately; the central value uses the simple wind-rate average because the public generation series is province-level. The resulting central estimate is 12.6 TWh.

**Gansu.** The mechanism is mixed Jiuquan/Wuwei wind and solar export congestion. Gansu's own 2024 power-production release gives 45.789 TWh wind and 33.704 TWh PV generation. Applying NEA's 94.0% wind and 91.3% PV utilisation rates gives 6.1 TWh central.

**Qinghai.** The mechanism is solar-dominated midday and shoulder-hour curtailment in the Haixi / Qinghai clean-energy export corridor, with a smaller wind component. Huaon/NBS generation by fuel and NEA rates imply 4.1 TWh central.

**Ningxia.** The mechanism is balanced wind/PV curtailment on a smaller provincial grid with high renewable penetration and finite export/industrial absorption. Huaon/NBS generation by fuel and NEA rates imply 2.0 TWh central.

**Yunnan.** The older 10 TWh hydro-heavy anchor is not supported by the 2024 NEA river-basin utilisation table: Lancang River utilisation was 99.85%, and Yunnan's 2024 wind/PV curtailment calculation is only about 1.3 TWh. The new central value is 1.8 TWh, adding a small hydro-spill proxy for monsoon storage constraints. Confidence remains low because province-level hydro spill is not published.

**Tibet/Xizang.** The mechanism is mostly PV curtailment on a small high-altitude grid, with some wind and hydro spill risk. NEA's 2024 PV utilisation for Tibet was only 68.6%, but 2024 PV generation was just 1.11 TWh, so the central estimate is 0.6 TWh rather than the previous 3.0 TWh.

## Profile and peak audit

The recalibrated profile peaks remain physically plausible against provincial installed capacity:

| Province | Annual TWh after | Implied peak after | Plausibility note |
| --- | ---: | ---: | --- |
| Sichuan | 10.0 | 3.15 GW from July to September, 0.07 GW from December to March | A small part of the hydro fleet, which passed [100 GW in 2025](https://www.news.cn/local/20251220/833f15f024144bdcbdc03b583b40d7dc/c.html). |
| Xinjiang | 8.2 | 3.59 GW | Below wind+solar installed capacity; solar shape remains a display simplification. |
| Inner Mongolia | 12.6 | 1.74 GW | Below wind fleet capacity; wind profile shape retained. |
| Gansu | 6.1 | 1.40 GW | Below 64.05 GW wind+solar installed capacity. |
| Qinghai | 4.1 | 1.77 GW | Below solar installed capacity; solar profile retained. |
| Ningxia | 2.0 | 0.53 GW | Below installed wind+solar capacity. |
| Yunnan | 1.8 | 0.12 GW seasonal April value | Below hydro and wind/PV fleet scale; hydro-seasonal profile retained. |
| Tibet/Xizang | 0.6 | 0.02 GW seasonal April value | Below small wind/PV/hydro fleet scale; hydro-seasonal profile retained. |

No `kind` changes were required in `src/lib/regions.ts`: Inner Mongolia remains wind; Gansu, Ningxia remain mixed; Qinghai and Xinjiang remain solar; Sichuan, Yunnan, and Tibet remain hydro-seasonal static regions. The main modelling caveat is Xinjiang: the annual source chain is wind+solar, while the dashboard still uses a solar-shaped typical profile for visual timing.

## W2 provinces (added 2026-05-02)

> **Historical.** The annual TWh and fixed fuel splits in this table are the 2026-05-02 static estimates. They now serve only as loader fallbacks. Since 2026-11-19 every wind and solar row is driven by the bulletin anchors (see "Bulletin rates, month by month"). Since 2026-11-19 mixed regions serve their anchor ratio and are attributed hour by hour from their per-fuel profiles (`fuelProfiles`); the fixed splits listed here are only the fallback.

Nineteen additional provinces anchored to NEA 2024 provincial RE monitoring bulletin utilisation rates. Each uses the same calculation method as the phase-1 provinces: `curtailed TWh = generation TWh × (1/utilisation_rate − 1)` applied per fuel type and summed. All 19 are `T3-modelled` with ±40% envelope.

| Province | Region ID | Kind | Annual TWh | Profile shape |
| --- | --- | --- | ---: | --- |
| Shandong | `china-shandong` | solar | 4.50 | `buildTypicalSolarRegion(4)` |
| Guangdong | `china-guangdong` | mixed | 3.20 | `buildTypicalMixedRegion` 55% wind / 45% solar |
| Jiangsu | `china-jiangsu` | mixed | 2.80 | `buildTypicalMixedRegion` 50% wind / 50% solar |
| Anhui | `china-anhui` | solar | 2.10 | `buildTypicalSolarRegion(4)` |
| Hunan | `china-hunan` | mixed | 1.90 | `buildTypicalMixedRegion` 50% wind / 30% solar / 20% hydro |
| Liaoning | `china-liaoning` | wind | 1.60 | `buildTypicalWindRegion(15)` |
| Hubei | `china-hubei` | mixed | 1.50 | `buildTypicalMixedRegion` 40% solar / 26% wind / 34% hydro |
| Shanxi | `china-shanxi` | mixed | 1.40 | `buildTypicalMixedRegion` 60% wind / 40% solar |
| Shaanxi | `china-shaanxi` | solar | 1.10 | `buildTypicalSolarRegion(5)` |
| Zhejiang | `china-zhejiang` | mixed | 0.80 | `buildTypicalMixedRegion` 50% wind / 50% solar |
| Henan | `china-henan` | solar | 0.70 | `buildTypicalSolarRegion(4)` |
| Fujian | `china-fujian` | mixed | 0.60 | `buildTypicalMixedRegion` 55% wind / 45% solar |
| Jiangxi | `china-jiangxi` | solar | 0.40 | `buildTypicalSolarRegion(4)` |
| Beijing | `china-beijing` | solar | 0.28 | `buildTypicalSolarRegion(4)` |
| Guizhou | `china-guizhou` | mixed | 0.25 | `buildTypicalMixedRegion` 50% solar / 50% hydro |
| Chongqing | `china-chongqing` | mixed | 0.22 | `buildTypicalMixedRegion` 60% hydro / 40% solar |
| Tianjin | `china-tianjin` | mixed | 0.16 | `buildTypicalMixedRegion` 55% wind / 45% solar |
| Hainan | `china-hainan` | solar | 0.01 | `buildTypicalSolarRegion(4)` |
| Shanghai | `china-shanghai` | solar | 0.01 | `buildTypicalSolarRegion(4)` |
| **W2 total** | | | **23.53** | |

**National ceiling reconciliation (2026-05).** Bottom-up 27-province total: 65.4 + 23.5 = ~88.9 TWh. NEA top-down national implied total: ~84.7 TWh. Difference: ~4.2 TWh (~5%), which falls within the Sichuan hydro uncertainty range alone (central 30 TWh, range 20–36 TWh). A Sichuan estimate of ~26 TWh reconciles the bottom-up and top-down totals exactly; the 30 TWh figure is retained as the published central estimate pending more detailed river-basin data. The slight excess does not indicate double-counting — it reflects the inherent imprecision of the lowest-confidence estimate in the block. (Superseded on 2026-12-24: Sichuan is now 10 TWh, and fits under NEA's national figure for spill. See "Sichuan" above.)

## Limitations

Coverage is now near-complete. The 27 regions cover the large majority of Chinese provinces with published NEA curtailment signals. Remaining unlisted provinces (e.g., Hebei, Jilin, Heilongjiang) either have curtailment below the dashboard's inclusion threshold or are subsumed into neighbouring grid accounts in the NEA data.

Temporal resolution is synthetic. NEA reports utilisation rates, not hourly curtailed energy. The dashboard maps the energy into wind, solar, mixed, or hydro-seasonal typical profiles, so it should not be read as measured hourly China curtailment. One published figure ties the day down: see "The hours of the day" below.

Hydro spill is the weakest source chain. Public 2024 data is by major river basin, not by provincial dispatch event. Sichuan, Yunnan, and Tibet therefore have wider uncertainty ranges than wind/PV provinces.

Province-to-grid mismatch remains. Inner Mongolia is reported by NEA as Monxi and Mongdong utilisation rates, but public generation data is more commonly provincial. The model uses a province-level central value because the dashboard region is province-level.

## Interconnection honesty (2026-09-20)

China's operational grids are interconnection families — SGCC North / Central / East / Northeast, CSG, and Mengxi — not 31 live provincial TSOs. Until NEA or SGCC publish machine-readable dispatch, provincial Ember×NEA rows stay **modelled generation** with waste from NEA **rates** (`anchor-implied`, never `measured`). Do not advertise live TSO collection. One region per interconnection would be more honest than fake live provincials; that remap is not this change.

## Bulletin rates, month by month (2026-11-18, revised 2026-12-24)

The 62 Ember-anchored rows in `data/china-anchors.json` (wind and solar in all 31 provinces) take their curtailment rate from published utilisation, not from the 2024 annual figures.

- **Data.** Two hand-transcribed files, each with its source URLs:
  - `data/china-curtailment-bulletins.csv`: the national monitoring centre's provincial tables (各省级区域新能源并网消纳情况; 全国新能源消纳监测预警中心, published as 电力行业规划研究与监测预警中心 since late 2025) for 2025-01 to 2026-03, monthly or year to date. February 2025 was not retrieved. From February 2026 the tables are year to date only. The one for January to March 2026 (released 2026-05-08) is the last: a search on 2026-12-24 found no later one, and [Energy magazine](https://news.qq.com/rain/a/20260903A06BZW00) reported in September that they had stopped.
  - `data/china-national-utilisation.csv`: the NEA's national year-to-date figures from its quarterly press conferences, for January to June and January to September 2026.
- **Definition.** Since 国能发电力〔2024〕44号, utilisation counts only system-caused limits: U = (gen + special-cause limited) / (gen + special-cause limited + system-cause limited). The rates are therefore a floor on total curtailment.
- **An independent estimate is three times as high.** CREA and Global Energy Monitor put the wind and solar power that China lost from January to June 2026 at about 360 TWh, 26.1% of what the plants could have made ([review of August 2026](https://energyandcleanair.org/wp/wp-content/uploads/2026/08/CREA_GEM_China_Coal-power-review_H1-2026.pdf), pp. 9 and 17). The anchors here have 119 TWh for the same six months, 8.7%. The estimate compares each province's output with what the weather allowed, on a model fitted to 2020 to 2023, and calls the difference unreported curtailment. An estimate of this kind also catches whatever else holds output down, such as new plants that do not run yet. The official rates count only limits caused by the system: power that found no buyer in the market, terms of the grid connection and other "special" causes [are left out](https://www.carbonbrief.org/analysis-chinas-co2-climbs-2-in-early-2026-due-to-wasted-wind-and-solar/), and so are the orders to rooftop and other solar plants in Qinghai and Henan to stop for hours around midday ([a study of 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13378348/)). The site stays with the official rates, because they are published by province and can be checked.
- **Method.** Utilisation is turned into curtailed energy with Ember's generation for the same months, C = G × (1 − U) / U. Each province, fuel and month gets a ratio C / G:
  1. from its own monthly table;
  2. else from the difference between two of its year-to-date tables (February and March 2026, and a few blank cells);
  3. else, after March 2026, from its ratio in the same month of 2025 times one factor per fuel and quarter. The factor makes all 31 provinces add up to the national curtailed energy: wind 1.64 and 1.28, solar 1.46 and 0.86, for the second and third quarters of 2026.
- **The split between provinces is an estimate after March 2026.** The national total is published; which province it belongs to is not. Step 3 tried on January to March 2026, where the provincial tables exist, put 16% of the wind and 24% of the solar curtailment in the wrong province.
- **Check on the total.** Where the centre gives both, the provinces add up to 95% to 107% of its national figure.
- **Two sources, one basis.** The NEA's national utilisation runs a little under the centre's. To June 2025 it was 93.2% against 93.4% for wind and 94.0% against 94.3% for solar ([the 2026 figures and their falls](https://eu.36kr.com/zh/p/4044349406975623)); to September 2025, [94.0% against 94.2% and 94.7% against 95.0%](https://www.sohu.com/a/950449741_117460). The script adds the same 0.2 and 0.3 points to the 2026 figures. Without that the year would be 5.7 TWh higher.
- **Season.** The anchor holds twelve calendar months, each its newest generation times its newest ratio. The loader gives the 30 days to the build the energy of the months they fall in. Until 2026-12-24 every 30 days got a twelfth of the year. A script that needs China's year must read it from the anchors (`scripts/lib/yearly-twh.ts`), not multiply 30 days up. China's curtailment runs from 9.0 TWh in July to 25.7 TWh in February, the month of the New Year holiday in 2026; the centre's national tables give 25.4 TWh for that month. October to December rest on 2025's rates until the NEA publishes the full year, which it did in February for 2025.
- **Output (since 2026-12-27).** The rows show the generation of the same months beside the loss, over a typical day of wind or sun, because no province publishes hours. The loss is worked out from it, so the rows show no share. Tibet's wind loses about a third of what it could make, and has some hours in which the modelled loss is above the modelled output, because the loss is put at midday and the output is not.
- **Adding a figure.** Add the row to one of the two files and run `npm run refresh-china`. Use only NEA figures given to one decimal: [the full year 2025](https://www.nea.gov.cn/20260212/742b8c6a078347b0b39de676c05c5d58/c.html) came in whole percentages, and half a point is about 6 TWh for each fuel. If provincial tables come back with a gap behind them, the script stops and names the months it cannot fill.
- **Source strings.** `npm run refresh-china` rewrites the rate and window quoted in the China `source:` strings in `src/lib/regions.ts`, and the matching `docs/validation` pages, from the store. `tests/refresh-china.test.ts` fails if they drift. It also checks every year-to-date value in the CSV against the previous year-to-date value and the new month.
- **Coverage.** Since 2026-11-19 the bulletin rates also drive Beijing, Tianjin, Shanghai, Hainan, Chongqing (solar), Guizhou (solar), Sichuan (wind, solar) and Guangxi (wind, solar). Their old static values were NEA-2024 annual estimates; only Hainan (99.8% PV utilisation) and Shanghai (100%) recorded a utilisation.
  - **Wind of six provinces (added 2026-12-27).** Beijing, Chongqing, Guizhou, Hainan, Jiangxi and Shanghai had no row for their wind, though the store had its loss: 0.65 TWh a year on 45 TWh of output. Hainan has 0.35 of it, Guizhou 0.19, Jiangxi 0.08 and Beijing 0.03. Chongqing and Shanghai are at the placeholder floor (see below).
  - **Tibet (added 2026-12-24).** It was left out because Ember calls it "Tibet (Xizang)", and the notes said that Ember had no row for it. It has the worst utilisation in China ([64.9% solar and 68.6% wind in 2025](https://finance.ifeng.com/c/8qXg8afNDrx)). The anchors are 3.35 TWh a year of solar and 0.45 of wind, on 5.5 and 0.8 TWh generated. They replace 0.4 and 0.2, which rested on 1.11 TWh of solar generation in 2024; Ember has 3.2.
  - **Hydro.** The bulletins do not cover hydro. See "Hydro by province" below.
- **Placeholder floor.** Where the tables show 100.0% utilisation, the computed rate is 0. A 0.05% placeholder floor is used so the profile is not zero-area; that is also the most that the tables' rounding can hide. It is not a published rate, and the source strings say so.
  - Fujian, Shanghai and Chongqing, wind and solar, are at the floor all year (as of 2026-11-19).
  - Sixteen other rows are at it in single months, mostly July to September (since 2026-12-24, when the rows began to serve single months). `floorMonths` in the store lists them, and the source note names them. This adds 0.06 TWh a year, which the quoted yearly rates leave out.
- **Fail loud.** All rates share one window, the twelve months to the newest official figure. If any wired province or fuel lacks a needed cell or Ember month, or the provinces' generation does not add up to Ember's national row, `npm run refresh-china` exits non-zero, names the gap and writes nothing. It never falls back to another window or drops a region. Malformed utilisation cells (anything but a plain percentage in (0, 100] or blank) are rejected. `tests/data/china-anchor-coverage.test.ts` fails if any anchor-consuming loader would serve its hardcoded fallback.
- **Anchor.** Curtailed energy = Ember trailing-12-month generation × rate / (1 − rate), summed month by month. Because rate = C / (G + C), this recovers C exactly; it matches the gen × (1/U − 1) in "Calculation method" above. Until 2026-11-19 the code used generation × rate, which understated curtailment by a factor of (1 − rate), or 13.94 TWh/yr across these anchors (signed off by Simon). Special-cause limits sit in the bulletin numerator and cannot be separated, so the figure is still a floor.
- **Inner Mongolia.** The bulletins report 蒙西 (Mengxi) and 蒙东 (Mengdong) separately; Ember has one provincial row. The 蒙西 rate (wind 10.4%, PV 9.0%) is applied to whole-province generation, and the source note says the rate is Mengxi-only.
  - **Why not split.** No published by-fuel generation split exists for a trailing year. It is also unsettled whether the centre's 蒙西 covers the Inner Mongolia Power Group dispatch area or all of geographic western Inner Mongolia (`docs/research/2026-11-18-inner-mongolia-mengxi-mengdong-split.md`).
  - **Range (2026-11-19 figures).** Splitting would give wind 16.8 TWh/yr on IMPG-area shares (Mengxi Q1 2025 grid-delivered data) or 18.6 on geographic shares (2024 plants of 6 MW and above), against 20.5 unsplit. PV would be 6.8 to 6.9 against 7.0.
- **Tiers.** No tier moved. The regions stay `estimated` (T3-modelled) with `sourceProvenance: "modelled-fallback"`.

## The hours of the day (2026-12-26)

No operator in China publishes its lost energy by the hour, so every row spreads its energy over a typical day. For wind that day changed on 26 December 2026.

- **What is published.** More than 70% of the wind and solar power that is lost in a year is lost between 10:00 and 17:00, and two thirds of it in spring and autumn, says the State Grid Energy Research Institute (国网能源研究院; [Yicai, 6 February 2026](https://www.yicai.com/news/103043431.html): "全年午间光伏大发时段（10时-17时）新能源弃能电量占比七成以上"). There is no split by fuel or province. For 2030 the institute's director expects 74% of the day's loss around midday in State Grid's area ([Sina, 10 August 2026](https://finance.sina.com.cn/tech/roll/2026-08-10/doc-inimvxcf8048396.shtml)).
- **Before.** Lost solar power follows the sun, which puts 85% of it between 10:00 and 17:00. Lost wind followed the wind, which blows a little more at night: 25%. Together that was 54%.
- **Now.** 55% of the lost wind falls around the province's solar noon, and 45% still follows the wind (`NOON_SHARE_OF_LOST_WIND` in `src/lib/chinaParse.ts`). It is the smallest share, in steps of five points, that takes the year above 70%: 70.5% for all provinces, and 70.9% for those of State Grid without Inner Mongolia. 57% of the lost wind then falls between 10:00 and 17:00. A test holds this against the newest anchors (`tests/data/china-anchor-coverage.test.ts`).
- **Check on counted hours.** The same rule was tried on the wind of twelve fleets in Spain, Poland, eastern Australia and Brazil, whose operators count the loss by the hour. It takes the energy at the wrong hours of the day from 40% to 19%, and 55% is the best single share there too (`docs/research/2026-12-26-hours-of-the-loss.md`).
- **What it changes.** Hours and peaks, no volume. The peak of a wind row about doubles: Inner Mongolia's 30 days to 26 December go from 5.0 to 10.0 GW. All of China's lost wind and solar together peak at about 50 GW near noon in Beijing, where they had 33.
- **What it does not know.** The share is the same in every province and season. In winter the north's power plants also have to run [for heat](https://www.carbonbrief.org/analysis-chinas-co2-climbs-2-in-early-2026-due-to-wasted-wind-and-solar/), so it may lose more wind at night then than its rows say. The months come from the monthly rates, not from the institute: they put 56% of 2025 in March to May and September to November.

## Hydro by province (2026-12-25)

Twenty-four provinces have a hydro row. `sichuan` is an estimate of its spill alone (see "Sichuan" above). The other 23 come from `src/data/china-hydro.json.ts`. Until 2026-12-25 only Hunan, Hubei, Guizhou and Chongqing had one: a share of a yearly volume that was assumed for all their renewables together, 1.15 TWh in all, and no output. The NEA bulletin that those rows cited has no volume of spill for a province.

- **Output.** Ember's [monthly file by province](https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_chn_subnational_generation_monthly.csv), which follows the statistics bureau: 904 TWh in the twelve months to November 2026, 312 of it in Yunnan. A row shows the newest month as 30 days. The file has no hours, so the day is flat. It counts pumped storage as hydro and leaves out small plants: its provinces add up to 1,318 TWh in 2025, where the regulator has [1,460](https://news.qq.com/rain/a/20260212A02QUS00).
- **Spill.** No province publishes it. The regulator (NEA) says once a year how much of its usable water each of eight big rivers turned into power, u. `data/china-river-utilisation.csv` has the rates and their sources. Eight provinces get the rate of the river that most of their large dams are on: spill = output of the newest twelve months × (100 − u) / u.

  | Province | River | u in 2025 | Output, TWh | Spill, TWh a year | Before |
  | --- | --- | ---: | ---: | ---: | ---: |
  | Qinghai | upper Yellow River | 98.44% | 46.4 | 0.73 | no row |
  | Gansu | upper Yellow River | 98.44% | 27.1 | 0.43 | no row |
  | Yunnan | Lancang; middle and lower Jinsha (the mean of the two losses) | 99.94%; 99.81% | 312.0 | 0.39 | no row |
  | Guizhou | Wu | 99.43% | 65.9 | 0.38 | 0.13 |
  | Guangxi | Nanpan and Hongshui | 99.63% | 62.0 | 0.23 | no row |
  | Chongqing | Wu | 99.43% | 23.3 | 0.13 | 0.13 |
  | Hubei | upper Yangtze | 99.96% | 136.6 | 0.05 | 0.51 |
  | Ningxia | upper Yellow River | 98.44% | 1.7 | 0.03 | no row |
  | Together | | | 674.9 | 2.38 | |

- **Season.** The spill is spread like Sichuan's (`HYDRO_SEASONAL_SHARES.sichuan`), because the regulator gave volumes by quarter only for all main rivers together, and most of them are Sichuan's. The eight rows add up to about 0.5 TWh per 30 days in July and August, and to hardly anything in winter. A record has the year's spill in `annualWasteTWh`; never multiply its 30 days up.
- **Checks on 2020,** the last year with volumes. With that year's rates and output the method reads a little high:
  - Qinghai: 4.2 TWh. The NEA has [about 4.0](https://www.nea.gov.cn/2021-01/30/c_139708580.htm).
  - The other seven: 6.5 TWh. The same page leaves 5.9 for every province but Sichuan and Qinghai (30.1 for the country, 20.2 of it in Sichuan).
  - Yunnan, Guangxi and Guizhou: 2.9 TWh. The southern grid company put the utilisation of its five provinces at [99.48%](https://paper.people.com.cn/zgnybwap/html/2021-01/11/content_2028773.htm), which makes 2.2 TWh on Ember's output.
- **The year matters more than the method.** The eight provinces come to 10.7 TWh at the rates and output of 2020, to nothing at those of 2023, when the NEA had 100% on all six rivers used here, and to 2.4 at those of 2025. The rows take the newest year with rates, so they say what is usual now, not what the last 30 days lost.
- **Output only, 15 provinces.** Anhui, Fujian, Guangdong, Heilongjiang, Henan, Hunan, Inner Mongolia, Jiangxi, Jilin, Liaoning, Shaanxi, Shanxi, Tibet, Xinjiang and Zhejiang have few dams on the eight rivers, or none. They made 229 TWh in the twelve months to November 2026, and their waste is marked unpublished.
- **No row, seven provinces.** Shanghai and Tianjin have no hydro. The other five make about 1 TWh a year or less without their pumped storage, which returns power that was already counted. Hebei made 0.5 to 0.9 TWh a year from 2018 to 2021, before its [Fengning plant](https://www.news.cn/local/20241231/cbdb6363783d4347bce334058a40ed02/c.html) of 3.6 GW. Shandong made 0.4 to 1.0 from 2017 to 2021, before its [Wendeng plant](https://paper.people.com.cn/zgnyb/html/2023-05/15/content_25987349.htm) of 1.8 GW, and Hainan 0.9 in 2016 and in 2017, before its [Qiongzhong plant](https://subsites.chinadaily.com.cn/hainan/2018-07/31/c_259268.htm) of 0.6 GW. Jiangsu has [45 MW of dams beside 2.6 GW of pumped storage](https://file.smejs.cn/group1/M00/01/BC/rBIAAWLNMY6Ae8eiAAhFFWzKlk0566.pdf). Beijing's one large station, at the Ming Tombs, [stores 0.8 GW](https://en.wikipedia.org/wiki/List_of_major_power_stations_in_Beijing).
- **To renew it.** The NEA's bulletin for a year comes out late in the next one. Add its eight rates to the table; the loader takes the newest year.

## Sources

- 国家能源局, `国家能源局关于印发2024年度全国可再生能源电力发展监测评价结果的通知` / "National Energy Administration notice issuing the 2024 national renewable electricity development monitoring and evaluation results", 2025-10-28. https://www.nea.gov.cn/20251113/cc1fb0298a2944f8bd5441f67c9be9b3/c.html
- 国家能源局附件, `2024年度全国可再生能源电力发展监测评价结果` / "2024 national renewable electricity development monitoring and evaluation results", attachment mirrored at https://www.nmgxny.com/static/upload/file/20251114/1763104803440235.pdf
- 华经产业研究院, `2024年内蒙古自治区发电量及发电结构统计分析` / "2024 Inner Mongolia power generation and generation-structure statistical analysis". https://www.huaon.com/channel/distdata/1050597.html
- 甘肃省工信厅, `2024年12月全省电力生产运行情况` / "Gansu province December 2024 power production and operation", mirrored by International Wind Power Network. https://mwind.in-en.com/html/wind-2456174.shtml
- 华经产业研究院, `2024年青海省发电量及发电结构统计分析` / "2024 Qinghai power generation and generation-structure statistical analysis". https://www.huaon.com/channel/distdata/1050594.html
- 华经产业研究院, `2024年宁夏回族自治区发电量及发电结构统计分析` / "2024 Ningxia power generation and generation-structure statistical analysis". https://www.huaon.com/channel/distdata/1050599.html
- 华经产业研究院, `2024年新疆维吾尔自治区发电量及发电结构统计分析` / "2024 Xinjiang power generation and generation-structure statistical analysis". https://www.huaon.com/channel/distdata/1050600.html
- 云南省统计局, `云南省2024年国民经济和社会发展统计公报` / "Yunnan 2024 statistical communique on national economic and social development". https://www.yn.gov.cn/sjfb/tjgb/202504/t20250408_311279.html
- Solarzoom, `云南：2024年太阳能发电量同比增长151%` / "Yunnan: 2024 solar generation increased 151% year-on-year", summarising Yunnan Statistics Bureau 2024 energy-product data. https://m.solarzoom.com/index.php/marticle/190962
- 华经产业研究院, `2024年西藏自治区发电量及发电结构统计分析` / "2024 Tibet/Xizang power generation and generation-structure statistical analysis". https://www.huaon.com/channel/distdata/1050596.html
- 财新/四川 electricity-market report, `四川电力市场的“两难”靠何解？` / "How can Sichuan's electricity-market dilemma be resolved?", cited for July 2024 hydro-spill report. https://cn.solarbe.com/news/20250103/92213.html
