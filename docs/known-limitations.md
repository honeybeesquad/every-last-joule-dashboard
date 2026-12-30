# Known limitations

Every dashboard of this kind is bounded by the quality of its upstream data and the honesty of its author. This one has these specific limitations, listed so they are not hidden:

### 1. Self-curtailment is invisible in most countries

Market-data curtailment captures system-operator dispatch-down instructions, but it does not capture asset owners privately throttling output in response to negative prices or local economics. Twelve European countries are exceptions since December 2026, because someone counts what their plants give up:

- **France and Germany,** at negative prices. The grid operator has 2.5 TWh for France in the first half of 2026, and a study has 4.3 for Germany from January to October.
- **Spain and the Netherlands,** at prices of zero or below. The associations have 7.2 TWh for Spain in 2025. For the Netherlands there are two counts for 2025, 1 and 4.7 TWh, and the rows use the second.
- **Sweden,** at prices under 3 EUR/MWh. A degree project with the grid operator has 2.5 TWh of wind for 2025.
- **Belgium, Finland, Switzerland, Hungary, Great Britain, Poland and Austria,** by Montel's count of offers that did not sell: 0.8 TWh together in 2025. It is a low count.

Those rows spread the published volume over the hours with such a price, so the volume is sourced and the hours are an estimate. See "France", "Germany", "Spain, the Netherlands, Belgium, Finland, Switzerland and Hungary", "Great Britain, Poland and Austria" and "Sweden" in `docs/data-source-log.md`. Everywhere else such cuts are missing. That goes for the rest of Europe too, where the price was zero or below in 200 to 400 hours of 2025 in most countries. The book research treats this as a material blind spot: observed curtailment is commonly only about 50 - 70% of true curtailment once self-curtailment behaviour in ERCOT and European markets is considered.

### 2. Geographic gaps

Coverage is broad but still not a strict global total. 424 of the 730 regions have no waste figure: they show their output where it is known, say that the waste is unpublished, and add nothing to a total. Structural gaps are documented rather than filled with uncited numbers.

By output, wind and solar are covered better than that count suggests, and hydro is not. TWh a year by [Ember's yearly data](https://ember-energy.org/data/yearly-electricity-data/), for 2025 in nearly all cases:

| Power | World | Rows with a waste figure | Share | Largest gaps |
|---|---:|---:|---:|---|
| Wind | 2,702 | 2,435 | 90% | United States 56, Türkiye 39, Canada 37, Mexico 22, Denmark 19, Vietnam 15, Taiwan 12, Egypt 10 |
| Solar | 2,862 | 2,342 | 82% | United States 132, Türkiye 37, Pakistan 35, Vietnam 34, Mexico 27, Saudi Arabia 21, United Kingdom 19, United Arab Emirates 18 |
| Hydro | 4,451 | 1,815 | 41% | Canada 314, China 251, United States 242, Russia 200, India 178, Norway 145, Vietnam 102, Japan 74 |
| Geothermal and tidal | 91 | 6 | 7% | Indonesia 18, United States 18, Türkiye 11, Philippines 10, New Zealand 10, Italy 6, Iceland 5, El Salvador 2 |

- **What counts as covered:** all the output of a country whose rows have a figure, of any quality. That includes small plants and rooftop systems, though few grids count what those lose. So less is covered than the shares say, above all for solar.
- **Countries that count in part:** those whose rows with a figure leave out 10 TWh a year or more, or most of the fleet. They are the United States (without PJM, the Southeast, Colorado and a few smaller grids), Canada (with Alberta's wind and Ontario Power Generation's hydro), the United Kingdom's solar (with Northern Ireland), China's hydro (with nine provinces), Argentina's (with its half of Salto Grande), Pakistan's solar (with ten farms on the grid, not the roofs) and Russia's wind (with the farm near Murmansk). Their shares are estimates, listed in `scripts/lib/output-coverage.ts`.

### 3. ASIC efficiency divergence

Cambridge’s 2025 CBECI estimate implies a fleet average around 16 J/TH, while CoinMetrics’ field-weighted estimate is materially looser at about 28.5 J/TH. The dashboard uses 16 J/TH for the primary readout because it is the closest fit to the academic benchmark being cross-checked, but the methodology page keeps the wider range visible because the disagreement is real and load-bearing.

### 4. Flare estimation uncertainty

VIIRS-derived and GGFR-derived flare estimates do not line up perfectly, and basin-level divergence can be significant. The dataset uses GGFR annual individual flare-location totals as the base, converts them to electrical-equivalent output at 35% generator efficiency, and labels the flare contribution as an annualised estimate rather than a live observation. A 2026-04-24 audit applies a +/-20% interpretation band and updates only regions outside that band; see `docs/methodology/flare-ercot-brazil.md#flare`.

### 5. 30-day time-of-day averaging smooths anomalies

A specific day’s curtailment can deviate sharply from the 30-day profile shown on the dashboard, particularly during weather events, outages, or acute transmission constraints. That smoothing is intentional because the default view shows the recurring daily pattern rather than overfitting to yesterday’s noise. The Last 24h mode is available where the upstream loader can recover a complete recent UTC day; regions without a reliable daily curve fall back to the 30-day profile for display continuity.

### 6. Direct-measured coverage remains partial

Brazil NE and Atacama report native curtailment/reduction data through public files. Several other renewable regions still estimate curtailment by applying calibrated annual rates to observed generation, which preserves the hourly shape of the output but remains one step removed from a native dispatch-down series.

The loss is less even than the output. For Spain both exist: in 2025, output times a rate has 18% of the year's loss in the tenth of the hours with the most, and the grid operator's count has 62%. See [`docs/methodology/counted-by-hour.md`](methodology/counted-by-hour.md).

Regions that only have a published annual anchor and a typical-shape profile are classified `T3-modelled` (`tier: "estimated"` in `regions.ts`, ±40% envelope). Regions with annual anchors but no modelled shape layer are `T2-annual-calibrated` (`tier: "anchored"`). The `sourceStatus` field is only a freshness signal (`live`, `cached`, or `degraded`); it is not a claim that the value is direct-measured curtailment. Use `confidenceTier` and `sourceProvenance` for source-quality filtering.

### 7. Network consumption anchor

CBECI remains the canonical academic benchmark for Bitcoin electricity consumption, but its API is recaptcha-gated and not usable from the server-side loader. The dashboard therefore uses mempool.space’s 24-hour-average hashrate and derives annualised consumption at 16 J/TH, with quarterly cross-checks against Cambridge’s published dashboard value.

### 8. Texas: ERCOT's own hours begin on 19 December 2026

ERCOT publishes what the wind and solar farms of Texas made in each hour and what they could have made, and its files go back a week. This project keeps them since 19 December 2026. The hours of the site's 30 days before that are an estimate: the EIA's output times the share that was lost at that hour of the day in the same month a year before, from ERCOT's record of every plant. From 18 January 2027 all 30 days are ERCOT's own.

What the plants could have made is their *high sustained limit*, as they report it. A plant that is not held back runs a little below it at times, so a small part of the difference is not a cut. That part is taken off as a share of the output, by the record of every plant. The hourly files are for the whole grid, and the record of every plant, which comes out 60 days late, divides each hour between West Texas and the rest. ERCOT's developer API is not used.

### 9. Chile's daily reductions use the monthly hourly shape

Coordinador Eléctrico Nacional publishes a documented developer portal with SIP and Operación API specs, including `/reduccion/v1/generacion`, but the public API requires a registered `user_key`; unauthenticated calls return `403 Authentication parameters missing`. The loader therefore does not use the API autonomously.

CEN also publishes daily `Resumen Ejecutivo de Operación` PDFs through the Informe de Novedades CDC directory. These PDFs include national daily solar and wind reduction totals from real-time operation, so the loaders for `atacama` (solar) and, since 25 December 2026, `chile-wind` use the daily totals as the primary freshness source. The PDFs are daily but aggregate, not hourly; to avoid replacing measured data with a generic shape, the loaders still parse the latest monthly `Reducciones-de-Energia-Eolica-Solar-Hidro-en-el-SEN_*_PE-PFV_Publicar.xlsx` workbook and use its `Resumen-DiarioHorario-Solar` or `-Eolico` sheet as the measured hourly apportionment shape. If the daily PDF path or PDF text extraction fails, they use the monthly XLSX directly. If both live paths fail, `withFallback` serves the last-good snapshot rather than a typical solar profile.

Since 29 December 2026 `atacama-hydro` reads the workbook's two hydro sheets, for river plants and for reservoirs. The daily summaries leave hydro out, so the row shows the latest month published, which can be up to three months old. That matters more than for wind and solar: the operator counted 0.6 GWh for June 2026 and 238 for October. A reservoir's cut counts only while it spills, because only then does the operator's [rule](https://www.coordinador.cl/wp-content/uploads/2023/07/Procedimiento_Interno_Prorrata_generacion_Igual_CV_2023.pdf) put it among the plants with a cost of zero.

### 10. China provincial regions are modelled estimates, not hourly observations

China's provincial regions are part of the `T3-modelled` tier (see `docs/methodology/uncertainty.md`): published energy with a typical daily shape, envelope ±40% of `peakGW`. Wind and solar are Ember's monthly generation by province at published curtailment rates, 188.2 TWh a year over 31 provinces. The method and its checks are in `docs/methodology/china-provinces.md`, "Bulletin rates, month by month".

- **After March 2026 the split between provinces is an estimate.** The monitoring centre stopped publishing provincial tables, so later months share out the NEA's national figure on each province's pattern a year earlier. Tried on January to March 2026, that put 16% of the wind and 24% of the solar curtailment in the wrong province.
- **The rates are a floor.** They count only limits caused by the power system. The research groups CREA and Global Energy Monitor [estimate](https://energyandcleanair.org/wp/wp-content/uploads/2026/08/CREA_GEM_China_Coal-power-review_H1-2026.pdf) from the weather that China lost about 360 TWh of wind and solar power from January to June 2026. The rows have 119 TWh for those months, a third of it.
- **The season is last year's.** The 30 days get the curtailment of their calendar months in the latest twelve months of data, not this month's weather or demand.
- **One daily shape.** Provinces with wind and solar rows get a typical day for each. No hourly dispatch-down figure is public. The State Grid Energy Research Institute says that more than 70% of the year's lost wind and solar falls [between 10:00 and 17:00](https://www.yicai.com/news/103043431.html), so 55% of the lost wind is put around solar noon, the same in every province and month.
- **Hydro is weaker still.** The Sichuan row (10 TWh a year, likely 7 to 13) scales the energy regulator's spill volume for 2020 by its later river rates. Eight other provinces have a spill estimate from the yearly rate of a river, 2.4 TWh together, and the other 15 have their output only.

### 11. Flare regions were flat because flare is flat — historical, the bucket is now empty

**This limitation no longer applies to the dataset.** Associated-gas flaring was purged in [#242](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/242) (2026-06-18, renewables-only pivot): all 37 flaring regions and the `T2-flare` presentational bucket were removed. No region in `src/lib/regions.ts` carries a flare tier or a flare kind today, and `deriveTier` has no flare branch — the `Region.tier === "flare"` value it once keyed on is not a member of `RegionTier`. The entry is kept, and kept at this number, because pre-purge snapshots and the v1.0.0–v1.3.2 releases in `dataset/CHANGELOG.md` still contain flare rows, and a reader of those needs the reasoning below.

What it said, and why it was right at the time: Permian, W. Siberia, S. Iraq, and E. Saudi sat in the dataset's flare bucket — a presentational subdivision of `T2-annual-calibrated` shown separately on Figure 4 (the coverage map) so readers could visually distinguish flat 24/7 base-load heat from dispatch-down curtailment. The envelope model was the same ±20% of `peakGW`, and `confidenceTier` returned the single label `T2-annual-calibrated` for both groups; the split was purely a label for the figure. Flare's flatness was methodologically correct: upstream oil production doesn't stop overnight, so the heat output is 24/7 base load. That flat shape was the truth, not an absence of hourly data — which is why the flat profile was not treated as a data gap.

Two live consequences remain. `scripts/validation/figure4_coverage_map.py` still recognises the legacy `flare` / `static` spellings so it can render pre-purge snapshots, and the committed `docs/figures/figure4_coverage_map.{png,pdf}` plus the paper's Technical Validation §4.5 still show the flare bucket, because both are pinned to the 384-region v1.3.1 vintage (see §4.5's own note). Neither is a claim about the current dataset.

### 11a. Brazil NE clustering uses ONS state codes, not plant-ID prefixes

Brazil NE wind and solar constrained-off rows are grouped by the ONS `id_estado` state field. This is intentionally not a manually curated `id_ons` prefix rule. ONS documents `id_estado`, `id_ons`, and ANEEL `ceg` fields in the constrained-off dictionaries; plant sets may carry `ceg = "-"`, so ANEEL SIGA remains a periodic cross-check rather than a row-by-row join for every constrained-off entry. See `docs/methodology/flare-ercot-brazil.md#brazil-ne`.

### 11b. Brazil hydro counts only the spill that idle turbines could have used

Brazil's ten hydro basins and the two halves of Itaipu use ONS's hourly *energia vertida turbinável*: the smaller of the energy in the usable spilled water and the capacity the plant had spare. Flood water beyond the turbines' reach is not counted. ONS does not give the reason a turbine stood idle, so low demand, transmission limits and capacity held in reserve all count. Itaipu is measured whole and split equally by treaty. Paraguay's half of Yacyretá and its Acaray plant are not in the file, so Paraguay's row is a floor. The figures are strongly seasonal: about 81% of the 2018 to 2025 total fell between January and May. See `docs/research/2026-12-24-brazil-ons-usable-hydro-spill.md`.

### 11c. Germany's cuts for its distribution grids are an estimate

The eight regions of the four transmission operators hold measured volumes, but only of cuts for limits in the transmission grid. The operators' file has none for the distribution grids, which were 35% of the 9,379 GWh of renewable output turned down in 2025, and 52% in the second quarter of 2026, by the regulator's count. Those are in `germany-distribution-wind` and `germany-distribution-solar`: Germany's output in each hour times the share lost in the same quarter of the latest year with figures. The regulator's volumes come about three months after the quarter, so growth since then is missing. From July 2025 to March 2026 each quarter's volume was 46 to 67% above the year before. Neither source says by the hour whether wind or solar was cut, so that division is an estimate in all ten rows. See "Germany" in `docs/data-source-log.md`.

### 11d. Some smaller grids show the volume of the same month or quarter a year ago

Alberta, Kenya and Ontario's hydro have no feed of what they lose on this site. A regulator or the plants' owner reports it by the month or quarter, one to several months later. Their rows take an even daily share of the latest volume for the same time of year, so they show last year's level until the new report is out, and no day or hour of them is measured. The Dominican Republic's row is the average of January to September 2026, from press reports of the coordinator's figures, because no later month was found. Hawaii has the figures of 2024. Italy's run-of-river hydro and Kenya's wind have one figure for a year. All of these rows are T3.

Spain's islands are close to this, with the grid operator's own figures (T1b). The Canary Islands take the share of output that was lost in the same month of the latest year with a figure, which is a year ago now. Once it is more than that, the rows read `degraded`. In the year before that the shares had grown by a fifth (January) to more than fourfold (November), so last year's may be too low. The Balearic Islands take the count of the newest month, and the loss in one month can be a third of that in the month before.

Each grid has a section in `docs/data-source-log.md`.

### 11e. Most of the world's hydro is here with its output only

Since 25 December 2026 every country's solar, wind, hydro or geothermal fleet of 1 TWh a year or more has a row. 88 rows each stand for such a whole fleet without a figure for the lost energy, 1,767 TWh a year in all and 1,637 of it hydro. They show the country's yearly output, for 2024 or 2025 in all cases but one, and say that the waste is unpublished. They add nothing to a total, so every total leaves out what these fleets lose. `docs/data-source-log.md` lists where a spill figure was looked for. China is counted by province: every one whose hydro makes 1 TWh a year or more has a row, 15 of them with their output only (229 TWh a year). Fleets under 1 TWh a year may have no row.

Since 26 December 2026 every country and territory in [Ember's yearly data](https://ember-energy.org/data/yearly-electricity-data/) that makes any such power has at least one row. Since the 27th so do eight that Ember leaves out: Åland, Jersey, the Isle of Man, Bermuda, Anguilla, Saint Martin, Saint Helena and Ross Island in Antarctica. Guernsey, Gibraltar, Sint Maarten, Saint Barthélemy, Niue, Tokelau and Norfolk Island have none, because they make less than 1 GWh a year or no figure was found. Western Sahara's wind farms count in Morocco's figures.

### 11f. Some figures rest on one old, indirect or unchecked report

- **Nepal:** the Auditor General's count for 2018-19. Hydro capacity has more than tripled since, so it is low for today.
- **Honduras:** a volume for 2023 that was credited to the grid operator's tables. The tables were not found again, so it is unchecked.
- **The Faroe Islands' wind:** the Environment Agency's count for 2023. The utility's share for 2024 gives the same volume, and nothing newer was found.
- **Orkney's wind:** a count for 2019, of the 23 turbines that the grid's automatic control can hold back. No later one was found.
- **Cabo Verde's wind:** the difference between what the wind farms could have made and what they made in 2025, by their owner's report. The report does not call it curtailment. A study of 2019 does, for the same gap.
- **Cyprus's wind farms on the transmission grid:** an analyst's figure for 2025. The grid operator publishes none.
- **Georgia:** one bank's estimate for May to July 2026. The other nine months read zero, which nobody has counted.
- **South Korea:** counts that members of parliament asked for. The second half of each year is partly an assumption, and the newest count for wind is of June 2025.
- **Russia's wind farm near Murmansk:** a study's estimate, 17.6% on top of the output, for the limits of the power lines. The system operator gives the hours and the power, not the energy. Russia's other wind farms have their output only.
- **Pakistan:** the regulator's counts for the year to June 2025. The one for solar is read from a think tank's chart, because the report could not be opened. It covers ten solar farms, and not the rooftops that make most of the country's solar power.

All of them are T3, and each has a section in `docs/data-source-log.md`.

### 11g. New Zealand's hydro spill is worked out from weekly averages

`new-zealand-hydro` takes the water spilled on four South Island rivers from a consultancy's weekly report, and counts it up to the stations' capacity less their output in that week. Turbines under repair count as room, and so does room in the hours without spill, which puts the figure too high. Two things put it too low. Water let out of Lake Takapō misses the Ōhau stations as well as Takapō's own, and only Takapō's are counted. And for Lake Pūkaki the output of the three stations that the water missed is worked out from that of all six on the river, without the rivers that join below. The report has no spill for the North Island, and the hours within a week are flat. All the water spilled would have made about twice as much in the year to October 2026 (4.05 against 2.09 TWh). See "New Zealand's hydro spill" in `docs/data-source-log.md`.

### 11h. India's cuts beyond the operator's daily report are known for six months only

Eight Indian states have the two tables of Grid-India's daily report, 5.9 TWh from December 2025 to November 2026. Emergency cuts are counted by grid station, and a station counts for the state where it stands, although a plant over the border can be connected to it. The report has no hours. It has typing errors: energy that a station's power could not have made in a day is left out, a state has no count on a day when too much of it is wrong, and the two stations Khandwa and Khavda are put back where the report has them the wrong way round. Cuts at plants with temporary access to the interstate grid are not in the report. They are on one row, "India, other cuts", with 6.5 TWh a year from the government's figure for April to June 2026 and Ember's for January to March. Nothing is published for July to December, so the row has no figure for the 30 days then. So India's sum is a lower bound: the energy group Prayas estimates 16 TWh for January to August 2026, where these rows have 10.6. The other 11 Indian rows show their output and no waste. See "India" in `docs/data-source-log.md`.

### 11i. What Spain's plants give back for balance is not counted

When the grid operator in Spain turns gas plants up for voltage, other plants have to give back as much, at prices they offer. In 2025 that was 10.1 TWh of wind and solar. The operator does not call it lost, and most of it had been sold but was never there: wind farms paid 58 EUR/MWh on average to give it back. But 1.9 TWh went at a mean price of zero or below, and part of that was a real loss. `spain-wind` and `spain-solar` leave all of it out. The associations APPA and AEE count all of it. See "Great Britain, Spain and Poland" in `docs/data-source-log.md`.

### 11j. The hours of a modelled loss are less certain than its volume

Where no operator counts the loss by the hour, the row's hours come from a model. For most "Anchored" rows, such as MISO, South Africa, Italy and Germany's distribution grids, that is the live output times a published rate, so the loss has the hours of the output. Held against the hours that operators counted in 2025, that is right for Great Britain's wind (5% of the energy at the wrong hour of the day). It is out by 16% to 33% for solar, and by 19% to 68% for wind in Spain, Poland, eastern Australia and Brazil, where wind is lost when the sun fills the grid. The highest hour is then too low, by about 30% in the middle of the 26 fleets tried. The volumes do not depend on this. The method and the figures are in `docs/research/2026-12-26-hours-of-the-loss.md`.

### 11k. Brazil's wind and solar are a cautious count

The Brazilian wind and solar rows take the grid operator's final figure for the output that a limit cost. It counts nothing above what a plant had declared available, and many plants declare less than they have: in 2025, 19% of the wind and 44% of the solar output in half hours without a limit came while the plant made over 5% more than it had declared. It also leaves out all or part of the loss when a plant ran well below its limit. And plants without valid wind, sun or availability data count as if they had lost nothing. The operator's own first estimate, without the first two of these, is 21% higher for 2025 (28.5 against 23.5 TWh) and 13% higher for the 30 days to 28 December 2026. The rule for plants below their limit changed on 1 August 2025, so later months count more of the same loss than earlier ones. See `docs/validation/brazil-ons-annual-floor-2025.md`.

### 12. v1f regional expansion uses documented fallback shapes where live feeds were hostile

See `data/coverage-audit/2026-04-26-world.csv` and the digest at `docs/coverage-audit/2026-04-26-world.md` for the canonical operator-by-operator coverage state. Per-row caveats live in the `notes` column. Phase-2.6 round-1 outcomes (Japan promotion, North India/Vietnam STOP-conditions) are annotated in the round-1 dispatch brief at `docs/proposals/2026-04-26-phase-2-6-static-promotions-dispatch.md`. The fallback shapes had no source for their level. Those that were left on 25 December 2026 lost their figure then (see 16).

### 13. Alaska is below the inclusion threshold, not omitted for lack of curtailment

See `data/coverage-audit/2026-04-26-world.csv` and the digest at `docs/coverage-audit/2026-04-26-world.md` for the canonical operator-by-operator coverage state. Per-row caveats live in the `notes` column.

### 14. v1k global expansion is coverage-first and fallback-labelled

See `data/coverage-audit/2026-04-26-world.csv` and the digest at `docs/coverage-audit/2026-04-26-world.md` for the canonical operator-by-operator coverage state. Per-row caveats live in the `notes` column. The figures of that expansion were yearly totals without a document behind them. Those that were left on 25 December 2026 were dropped then (see 16).

### 15. Rows that had an assumed figure until December 2026

Since 25 December 2026 most European rows no longer count a flat share of output without a source. Finland, Romania, Croatia, Austria and Norway's wind use the share that ACER, the agency of the EU's energy regulators, gives as curtailed in 2024. ACER does not define what its share counts. Portugal uses its renewables association's counts, and Greece the grid operator's plans for each day, split into wind and solar by an estimate for the year. A plan is made hours ahead, so it is not what plants did in the end. Italy's rates come from the regulator's volumes for 2025. It names the Centre-South and, for wind, the South, so the other zones share what is left, in line with their output. The Netherlands, Belgium, Switzerland, Hungary's solar and Sweden's wind go by the price (section 1). For 29 rows, Denmark's, Türkiye's, the hydro of Norway and the solar of the south of Sweden among them, no figure was found: they show their output and no waste. Since 26 December 2026 the wind and solar of Ontario and Western Australia do the same. Both places turn plants down. A think tank has 1.3 TWh of Ontario's wind a year for 2020 to 2023, when there was more surplus power, and for Western Australia nobody has a volume. The operators' own files could give both: see `docs/data-source-log.md`.

So no row has a rate or a volume any more that no document has. `docs/methodology/entsoe-rates.md` and `docs/data-source-log.md` say which rows had one, and what was found for them.

ENTSO-E A77 is the unavailability document (planned and forced plant outages), not a curtailment product, so it is no source for these rows either. Until each zone is reconciled to an operator curtailment series, the rows on a published yearly share should be read as floor/ceiling placeholders rather than publication-grade national statistics.

### 16. Phase-2.7 Pattern-D anchor-metadata sweep — Latin-America + Africa batches landed

**Latin-America (16 regions, ~2.9 TWh aggregate anchor).** Sixteen Caribbean, Central American, and small South American grids identified as `recommended_action: introduce-as-T3` in `data/coverage-audit/2026-04-26-latin-america.csv` are now present as `T3-modelled` static rows: Guatemala, El Salvador, Nicaragua, Costa Rica, Panama, Guatemala-SIEPAC corridor, Cuba, Dominican Republic, Jamaica, Trinidad & Tobago, Barbados, Bolivia, Ecuador, Guyana, Suriname, and French Guiana. Anchors are sourced primarily from IRENA Renewable Energy Statistics 2024 country tables, Ember Country Electricity 2024 totals where IRENA was thin, GGFR 2024-25 for the offshore-flare-anchored rows (Trinidad, Guyana, Suriname), and EDF SEI / EU GHG inventory references for French Guiana. None of these sixteen grids publish hourly renewable-curtailment dispatch series in a machine-accessible form at v0; each row carries a flat or solar-typical-shape profile under the ±40% T3-modelled envelope. Cuba's anchor reflects post-Hurricane-Ian grid-restoration mixed-fuel composite reporting. French Guiana sits at the inclusion threshold and is included for South-American Atlantic-coast completeness rather than because of a curtailment signal. Trinidad/Guyana/Suriname report a flare anchor lifted onto the country grid for coverage continuity rather than a renewable-curtailment series; their flat 24/7 profile is presented under the ±40% T3 envelope (not the ±20% T2-flare envelope used for the directly-observed Permian / W-Siberia / S-Iraq / E-Saudi flare bboxes) to keep the modelling-uncertainty signal honest. **2026-11-18:** French Guiana is no longer a static row. It is served by `src/data/edf-sei.json.ts` (EDF SEI real-time generation, waste unpublished) and its provisional 0.05 TWh/yr figure is dropped, so the aggregate above overstates what is served today.

**Africa (26 regions, ~11.7 TWh aggregate anchor).** Twenty-six new T3-modelled African static regions added on 2026-04-27, sourced from the `recommended_action: introduce-as-T3` subset of `data/coverage-audit/2026-04-26-africa.csv`. Anchors are drawn from IRENA Country Statistics 2024, Ember country reports, ERA Annual Performance 2024 (Uganda), STEG Annual Report (Tunisia), and GGFR 2024-25 Niger Delta data (Nigeria's flare component). All 26 regions land at T3-modelled (±40% envelope) per `src/lib/uncertainty.ts::deriveTier`. Six audit rows below the 0.05 TWh inclusion threshold (Burundi, Gambia, Lesotho, Liberia, Seychelles, Sierra Leone) were skipped per the brief's no-tiny-row rule and remain documented gaps.

**2026-09-29: nine of these anchors dropped.** A check against national generation (Our World in Data, from Ember and the Energy Institute) found seventeen statics anchors at or above the country's recorded generation of their fuel, which no grid's curtailment can reach. From these batches: Guatemala, Guatemala-SIEPAC and Nicaragua; Benin, Botswana, Côte d'Ivoire, Eswatini, Ghana and Nigeria. Their waste is now unpublished and they stay on the globe as grid markers. The aggregates above are the batches' original anchors. `tests/data/statics-anchor-vs-generation.test.ts` now keeps every statics anchor below national generation; see STATUS.md.

**2026-12-24: ten more dropped.** The same check found 27 statics anchors worth a quarter or more of the country's recorded generation of their fuel. A grid can lose that much, but it is rare enough to be reported ([Cyprus curtailed 29% of its renewable output in 2024](https://www.pv-magazine.com/2025/02/14/cyprus-curtails-29-of-renewable-energy-in-2024)), and none of the 27 named a curtailment figure. From these batches: Barbados; Algeria, Angola, Burkina Faso, Cabo Verde, Mauritania, Mauritius, Senegal, Togo and Tunisia. Iran, Mongolia and Colombia Solar lost figures without a source in the same change. The waste of all 30 is now unpublished and they stay on the globe as grid markers. The test now also keeps every statics anchor under a quarter of national generation. Since 26 December 2026 it compares with Ember's own table, and it names the two rows whose published loss is higher: wind on the Faroe Islands and in Cabo Verde.

**2026-12-25: Zambia and Zimbabwe.** Their hydro anchors, 0.5 and 0.3 TWh a year, cited no spill figure. The Zambezi River Authority's daily table has no spill at Lake Kariba, so Zimbabwe's row is now zero. Zambia also has dams for which no figure was found, so its waste is unpublished.

**2026-12-25: 124 rows whose figure had no document behind it.** They lost it: 85 countries and grids (17.4 TWh a year; Ethiopia, British Columbia, European Russia and Saudi Arabia were the largest), ten US grid areas with wind and solar each, Peru's 15 rows, New Zealand's wind, solar and geothermal, and Malaysia. They stay on the globe and show their output where it is known. Of the two batches above, only the Dominican Republic and Zimbabwe still have a waste figure, each from a named count. `docs/data-source-log.md`, "Rows whose figure had no source", lists the reports that were read and the rows that were not looked up one by one. A published volume for any of them is welcome.

**2026-12-26: Guyana, Suriname, and Trinidad and Tobago.** The flare anchors of the batch above left the site in June 2026, with every other gas flare. The rows of these three countries are new ones: the solar output of Guyana and of Trinidad and Tobago, and Suriname's hydro, without a waste figure.

Upgrade path for both batches: a region gets a waste figure again once its operator or regulator publishes a volume, and a live loader (Pattern-A) once hourly dispatch-down data are public. As of the 2026-04-26 audit, none had a parseable hourly endpoint. See `docs/proposals/2026-04-27-phase-2-7-pattern-d-dispatch.md` for the row-by-row mapping. Corrections / new operator data: simon@collins.nu.

Corrections welcome: simon@collins.nu.
