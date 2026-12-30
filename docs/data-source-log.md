# Data source log

Per-source notes on status, API quirks, and access. One section per feed.

---

## CEN Chile ERV reductions (used)

**Feed status:** public monthly XLSX workbooks from Coordinador Electrico Nacional, published after month close under `Reducciones de Generacion Renovable`.

**Primary source:** `https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/`

**Implementation:** `src/data/chile-cen-reductions.ts` fetches the latest workbook and parses:

- `Resumen-DiarioHorario-Solar` with `PFV-` plant rows for `atacama`.
- `Resumen-DiarioHorario-Eolico` with `PE-` plant rows for `chile-wind`.

**2026-04-29 outcome:** `chile-wind` promoted from T3 modelled to T1a live TSO because the current workbook exposes plant-level hourly wind reduction MWh. The loader sums hourly plant rows into regional wind curtailed MW and writes `data/snapshots/last-good/chile-wind.json`.

**Limitations:** the workbook comes out after the month closes. Since 2026-12-25 both regions take each day's volume from CEN's daily summary and only the hours from the workbook; see "Chile Atacama" below. The workbook lists a plant only on days it was cut, so the parser fills the other hours with zero.

---

## China NEA provincial static calibration (used)

**Feed status:** public annual/quarterly source chain, not a live hourly feed.

**Primary source:** China National Energy Administration, `国家能源局关于印发2024年度全国可再生能源电力发展监测评价结果的通知` / "National Energy Administration notice issuing the 2024 national renewable electricity development monitoring and evaluation results".

- Official notice: `https://www.nea.gov.cn/20251113/cc1fb0298a2944f8bd5441f67c9be9b3/c.html`
- Attachment mirror used for table extraction: `https://www.nmgxny.com/static/upload/file/20251114/1763104803440235.pdf`
- Relevant fields: 2024 national wind/PV/hydro utilisation, provincial wind utilisation, provincial PV utilisation, major river-basin effective hydro utilisation.

**Generation denominators:** public 2024 provincial generation-by-fuel pages from Huaon/NBS summaries, Gansu MIIT, Ningxia DRC/statistics, and Yunnan statistics.

**Method:** for wind and PV, `curtailed TWh = generation TWh * (1 / utilisation_rate - 1)`. Hydro is mapped from NEA major-river utilisation to the closest provincial hydro-spill mechanism and given wider uncertainty.

**Regions calibrated:** Inner Mongolia 12.6 TWh, Gansu 6.1 TWh, Qinghai 4.1 TWh, Ningxia 2.0 TWh, Xinjiang 8.2 TWh, Yunnan 1.8 TWh, Tibet/Xizang 0.6 TWh. Sichuan stayed at 30.0 TWh until 2026-12-24 and is now 10 (next paragraph).

**Sichuan hydro (since 2026-12-24).** NEA's quarterly press conferences gave the energy spilled on Sichuan's main rivers until [September 2021](https://hbj.nea.gov.cn/dtyw/gjnyjdt/202309/t20230917_107029.html); the last full year is [2020, 20.2 TWh](https://www.nea.gov.cn/2021-01/30/c_139708580.htm). Since then only the yearly bulletin has anything: table 5, the utilisation of eight rivers. The bulletin for a year comes out late in the next one (2024's in November 2025), and 2025's was not found on 2026-12-24. To renew the row, put the new Dadu and Yalong rates into the calculation in `docs/methodology/china-provinces.md`, "Sichuan".

**Implementation note:** the per-province fallback loaders for Inner Mongolia, Gansu, Qinghai, Ningxia, Yunnan, and Tibet are intentionally untouched; the task forbids editing those loader files. Their annual anchors are overridden in `src/lib/typical-profiles.ts` via `CHINA_PROVINCE_CALIBRATIONS`, with source notes appended at build time. Xinjiang lives in `src/data/statics.json.ts` and is updated there directly.

**Hours of the day (since 2026-12-26).** Searched on 26 December 2026 in Chinese and English for the hours at which wind and solar power is lost. One figure was found: more than 70% of the year's loss falls between 10:00 and 17:00, and two thirds of it in spring and autumn, says Dai Hongcai of the State Grid Energy Research Institute ([Yicai, 6 February 2026](https://www.yicai.com/news/103043431.html)). The institute's director, Wei Bin, expects 74% around midday in 2030 ([Sina, 10 August 2026](https://finance.sina.com.cn/tech/roll/2026-08-10/doc-inimvxcf8048396.shtml)). No report splits it by fuel or province.

**An independent estimate, not used.** [CREA and Global Energy Monitor](https://energyandcleanair.org/wp/wp-content/uploads/2026/08/CREA_GEM_China_Coal-power-review_H1-2026.pdf) (August 2026): about 360 TWh of wind and solar lost from January to June 2026, 26.1%, from weather and output by province. The official rates give 119 TWh. See `docs/methodology/china-provinces.md`, "Bulletin rates, month by month".

**Limitations:** no public hourly curtailment feed was found for these provincial grids. NEA utilisation rates count system-caused limits under NEA's monitoring rules, not asset-owner self-curtailment or market self-scheduling.

Detailed methodology: `docs/methodology/china-provinces.md`.

---

## China's hydro by province — Ember's output and the regulator's river rates (estimated, since 2026-12-25)

**Output:** Ember's [monthly generation by province](https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_chn_subnational_generation_monthly.csv), an open CSV (CC BY 4.0) that `npm run refresh-china` reads for wind and solar too. A month comes in the last week of the next one; January and February come together in March. `src/data/china-hydro.json.ts` reads it at each build. It counts pumped storage as hydro and leaves out small plants.

**Spill:** the NEA's yearly renewables bulletin, table 5, has the share of usable water that eight rivers turned into power: the upper Yangtze, the middle and lower Jinsha, the Yalong, the Dadu, the Wu, the upper Yellow River, the Nanpan and Hongshui, and the Lancang. They are typed into `data/china-river-utilisation.csv`, 2020 to 2025, each with its source. Those of 2020 and 2025 come from a broker's report that quotes the NEA, because no bulletin with the rates of these two years could be read in December 2026. The report agrees with the bulletins to 0.1 point in the years that both have.

**Looked for and not found (December 2026):** a volume of spill for any of these provinces after 2020, and river rates for 2026.

**To renew it:** the bulletin for a year comes out late in the next one ([2024's](https://www.nea.gov.cn/20251113/cc1fb0298a2944f8bd5441f67c9be9b3/c.html) in November 2025). Add its eight rows to the table; the loader takes the newest year.

Method and checks: `docs/methodology/china-provinces.md`, "Hydro by province".

---

## Colombia XM SINERGOX API

**Now (2026-12-24):** the API answers Vercel's build machines, so `src/data/colombia.json.ts` reads it live: `POST /daily`, `Entity: Sistema`, at most 31 days a request. `VertEner` is the day's spill in kWh, and XM lists only the days that had some. `AporEner`, the inflow of the rivers, is there for every day XM has published, so a day with inflow and no spill was dry, once it is three days old (the spill can come later). A relay with a Colombian address keeps a daily copy (`data/historical/colombia-vertimientos-daily.csv`) for builds XM does not answer, or answers with an old series. XM's own list of metrics is in `docs/research/colombia-xm-raw/`. What follows is the first attempt, in April 2026.

**Intended feed:** XM's documented public SINERGOX API, exposed by the official `pydataxm` client.

- Base URL: `https://servapibi.xm.com.co`
- Documented endpoints: `POST /hourly`, `POST /daily`, `POST /monthly`, `POST /lists`
- Auth: none. The official README states that API XM does not require a user or key.
- Official client: `https://github.com/EquipoAnaliticaXM/API_XM`
- Client implementation: `pydataxm.ReadDB` posts JSON to `https://servapibi.xm.com.co/{period_base}` and loads metric inventory from `POST https://servapibi.xm.com.co/Lists` with `{"MetricId":"ListadoMetricas"}`.

**Metric IDs confirmed from the official repo:**

- `Gene`: `Generacion Real`, entity `Sistema` and `Recurso`, `Horaria`
- `GeneProgDesp`: `Generacion Programada Despacho`, entity `Recurso`, `Horaria`
- `GeneProgRedesp`: `Generacion Programada Redespacho`, entity `Recurso`, `Horaria`
- `DesvEner`: `Desviaciones Energia`, entity `Recurso`, `Horaria`
- `CapEfecNeta`: `Listado Recursos Generacion`, entity `Recurso`, `Diaria`
- `ListadoRecursos`: `Listado Recursos`, entity `Sistema` and `Agente`, `Lista`
- The requested shorthand `Desp` and `DesvGene` were not present in `pydataxm/metricasAPI.json`; XM's published spellings are `GeneProgDesp` and `DesvEner`.

**Documented request shapes attempted:**

```json
POST https://servapibi.xm.com.co/Lists
{"MetricId":"ListadoMetricas"}
```

```json
POST https://servapibi.xm.com.co/hourly
{"MetricId":"Gene","StartDate":"2024-01-01","EndDate":"2024-01-02","Entity":"Sistema"}
```

```json
POST https://servapibi.xm.com.co/hourly
{"MetricId":"GeneProgDesp","StartDate":"2024-01-01","EndDate":"2024-01-02","Entity":"Recurso"}
```

**Local outcome on 2026-04-24:** not reachable from this build environment.

- Plain `curl` to `https://servapibi.xm.com.co/Lists` failed with `curl: (6) Could not resolve host: servapibi.xm.com.co`.
- `dig +short servapibi.xm.com.co` returned no usable answer.
- `nslookup servapibi.xm.com.co` first returned `SERVFAIL` from the local resolver, then showed `191.97.49.119` and `179.1.12.119`.
- Explicit `curl --resolve servapibi.xm.com.co:443:191.97.49.119 ...` timed out after 10 seconds; both `191.97.49.119` and `179.1.12.119` timed out after 75 seconds.
- General internet access from the same environment was working; `https://github.com/EquipoAnaliticaXM/API_XM` returned HTTP 200.

**Corroborating public issue:** EquipoAnaliticaXM/API_XM issue #37 documents the same DNS/proxy class of failure for `servapibi.xm.com.co` from outside Colombia and notes that routing through a Colombian proxy can resolve it.

**Decision at the time:** Colombia remains absent. It must not be represented by a modelled fallback; add it only when XM's documented public API is reachable in the production build path and response samples can be checked in as fixtures.

---

## Cambridge CBECI (intended) / mempool.space (used)

**Intended:** Cambridge Centre for Alternative Finance Bitcoin Electricity Consumption Index (`https://ccaf.io/cbnsi/cbeci`). CBECI is the canonical academic source for Bitcoin network energy estimates.

**Status:** CBECI's API endpoints are recaptcha-gated. `GET https://ccaf.io/cbeci/api/data/` returns HTTP 400 with body `Invalid recaptcha response`. The dashboard at `ccaf.io/cbnsi/cbeci` evidently solves the recaptcha in-browser before issuing the JSON request. Not usable from a server-side GitHub Actions loader.

**Substitute:** mempool.space mining-stats endpoint. Free, unauthenticated, reliable.

- Endpoint: `https://mempool.space/api/v1/mining/hashrate/24h`
- Response: `{ currentHashrate: <H/s>, currentDifficulty: <number>, hashrates: [{timestamp, avgHashrate}], ... }`
- Cadence: updates ~continuously; `currentHashrate` is a 24-hour rolling average.

**Annualised consumption derivation:** our loader computes consumption from observed hashrate at the dashboard's primary ASIC reference of 16 J/TH (CBECI's implied fleet average). Formula:

```
power_W          = hashrate_TH/s × 16 J/TH
consumption_TWh  = power_W × 8760 h / 1e12
```

At ~1000 EH/s this yields ~140 TWh/yr, within ~2% of CBECI's ~138 TWh/yr reported value.

**Methodology note for user-facing methodology page:** explicitly state:

1. Hashrate source: mempool.space 24-hour rolling average.
2. Consumption: derived at 16 J/TH, not pulled from CBECI.
3. CBECI is the canonical academic source but its API requires in-browser auth; we cross-check quarterly against CBECI's published dashboard value.
4. If hashrate × 16 J/TH diverges materially from CBECI's published consumption in future quarters, investigate (CBECI may revise fleet assumption; we then update our ASIC reference).

---

## Flare regions (World Bank GGFR / VIIRS Nightfire)

**Feed used:** World Bank/GFMR Global Flaring Data, specifically the 2025 Global Gas Flaring Tracker and the 2012-2024 individual flare-location workbook.

**Attribution chain:** NOAA VIIRS observations -> Payne Institute / Colorado School of Mines VIIRS Nightfire processing -> World Bank/GFMR annual flare-location and economy datasets.

**2026-04-24 audit outcome:** three static annual anchors changed because the latest 2024 individual-site sums differed from the previous dashboard values by more than 20%.

- `permian`: 5.575 bcm in the Permian bbox -> 20.6 TWh_e/yr, replacing 44.0.
- `w-siberia`: 11.479 bcm in the West Siberia bbox -> 42.4 TWh_e/yr, replacing 92.0.
- `s-iraq`: 14.233 bcm in the South Iraq bbox -> cross-check 52.6 TWh_e/yr, but the code remains 63.0 because this is within the +/-20% update threshold against the prior ~17 bcm basis.
- `e-saudi`: 2.203 bcm in the East Saudi bbox -> 8.1 TWh_e/yr, replacing 37.0. The old 10 bcm basis exceeded Saudi Arabia's entire 2024 country total of 2.459 bcm.

**Conversion:** `1 bcm * 10.55 TWh_th/bcm * 35% = 3.6925 TWh_e/bcm`. The 10.55 TWh_th/bcm heat-content assumption is roughly 38 MJ/m3 HHV.

**Uncertainty:** interpret each basin estimate with a +/-20% band. SkyTruth and Payne Institute provide spatial/measurement-chain cross-checks; SkyTruth does not redistribute its underlying map data, so it is not used as a numeric source. IEA Global Methane Tracker 2025 is used only as a qualitative cross-check for MENA/Russia methane and flaring context, not as a basin volume source.

**Methodology note:** see `docs/methodology/flare-ercot-brazil.md#flare`.

Sources:

- `https://www.worldbank.org/en/programs/gasflaringreduction/global-flaring-data`
- `https://thedocs.worldbank.org/en/doc/bd2432bbb0e514986f382f61b14b2608-0400072025/original/Global-Gas-Flaring-Tracker-Report-July-2025.pdf`
- `https://thedocs.worldbank.org/en/doc/bd2432bbb0e514986f382f61b14b2608-0400072025/related/2012-2024-Flare-Volume-Estimates-by-individual-Flare-Location.xlsx`
- `https://eogdata.mines.edu/products/index.html/global_gas_flare.html`
- `https://skytruth.org/flaring/`
- `https://www.iea.org/reports/global-methane-tracker-2025/regional-insights`

---

## ERCOT — hourly files and the record of every plant (used), with the EIA for hours before 19 December 2026

**Used since 2026-12-29.** Both are on ERCOT's public file list, without a key: `https://www.ercot.com/misapp/servlets/IceDocListJsonWS?reportTypeId=N` lists a report's files, and `https://www.ercot.com/misdownload/servlets/mirDownload?doclookupId=ID` sends one.

| Report | Number on the list | What it has | How long |
|---|---:|---|---|
| [NP4-732-CD](https://www.ercot.com/mp/data-products/data-product-details?id=NP4-732-CD), wind by the hour | 13028 | Output and high sustained limit of all wind farms together | A new file every hour with the last 48 hours, kept for a week |
| [NP4-737-CD](https://www.ercot.com/mp/data-products/data-product-details?id=NP4-737-CD), solar by the hour | 13483 | The same for solar | The same |
| [NP3-965-ER](https://www.ercot.com/mp/data-products/data-product-details?id=NP3-965-ER), 60-day record of every dispatch | 13052 | Limit, base point and output of every plant, every five minutes | One ZIP of about 50 MB a day, back to January 2024 |
| [NP4-160-SG](https://www.ercot.com/mp/data-products/data-product-details?id=NP4-160-SG), settlement points | 10008 | The load zone of each substation | The current list |

- **Kept hours:** `scripts/capture/ercot.ts` adds the week's hours to `data/historical/ercot-hsl/` every day (`.github/workflows/ercot-capture.yml`). They begin on 19 December 2026, 06:00 UTC. The build reads ERCOT's files too, for the newest hours.
- **What counts as lost:** in the record of every plant, the limit less the base point, which is what ERCOT told the plant to make. For 2025 this gives 5.75 TWh of wind and 4.21 of solar, 4.8% and 5.9% of what could have been made. S&P Global has 9.8 TWh in all, and the market monitor "roughly 4.7%" and "roughly 6%". Limit less output gives 6.1 and 4.3 TWh, because farms often fall a little short without an order.
- **The hourly files have no base point**, so that shortfall comes off as a share of the output: 0.6% for wind and 0.3% for solar in the year to October 2026.
- **The hourly limit of solar is about 11 minutes late.** It is below the output while the sun comes up and as much too high while it goes down: on 27 December 2026, with hardly any cuts, 4.8 GWh each way. Each hour gets the delay times the change of the limit in that hour (`differences` in `src/data/ercot.json.ts`). Over a whole day the delay cancels, so the day's sum of limit less output is a check: from 19 to 27 December 2026 the corrected hours come to 182 GWh, and those sums to 176. An hour beside a gap, and the newest one, is left to the EIA's output.
- **The table** `data/historical/ercot-loss-by-month-hour.csv` has output, loss and shortfall by fuel, month and UTC hour, for the West and the East, from November 2025 to October 2026. 30 and 31 October were not out yet. `scripts/research/ercot_loss_by_plant.py` makes it.
- **Five files, published from February to April 2026, lack the plants' table.** They are skipped, and no day is missing for it.
- **Effect:** with the hours up to 28 December 2026 the four rows lose about 1.1 TWh in 30 days, where the yearly rates gave 0.83. November and December are above the year's average.

### Before 2026-12-29: the EIA's output × a rate


**Intended:** ERCOT Public API via developer portal (`apiexplorer.ercot.com`), which publishes 5-minute wind output and separately reports dispatch-down curtailment.

**Status:** two independent barriers encountered from a NZ IP:

1. **Developer portal signup** is geo-blocked at the Incapsula WAF (Error 16 page). Workaround was a VPN-assisted signup.
2. **Even with valid OAuth2 credentials** (ROPC flow confirmed working against `ercotb2c.b2clogin.com`), `api.ercot.com/api/public-reports/*` and `data.ercot.com` both return HTTP 403 Incapsula challenge pages from NZ IPs. The block is geographic, not an auth failure.

GitHub Actions runners (US-based) would likely get through, but the loader would be untestable locally without a VPN round-trip on every iteration. Not a sustainable development posture.

**Substitute:** US EIA "Hourly Electric Grid Monitor" via the v2 REST API. Free registration, instant API key, no geo-block.

- Endpoint: `https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/`
- Query used: `frequency=hourly`, `facets[respondent][]=ERCO`, `facets[fueltype][]=WND`
- Auth: `api_key` query param (stored as `EIA_API_KEY` in `.env.local`)
- Response: `{ response: { total: N, data: [{ period: "YYYY-MM-DDTHH", respondent: "ERCO", fueltype: "WND", value: "<MWh>", ... }] } }`
- `value` is hourly wind generation in MWh (= average MW over that hour).
- `period` is the UTC hour the value ends in, not the one it starts in ([About EIA-930](https://www.eia.gov/electricity/930-content/about.html)). `eiaHourStartUtc()` in `src/lib/eia-iso.ts` converts it. Until 2026-12-24 it was read as the start.
- Cadence: hourly. The newest hour is 29 to 31 hours old.
- Window: the 30 days up to the newest hour, of the 45 that the loader asks for. Until 2026-12-27 it asked for the 30 days up to now, so its totals were 3 to 4% short.
- Output: the rows show it beside the loss (since 2026-12-27). See above for West and East.
- When the EIA gives no answer for one of the two fuels, or no output for the last four days, that fuel keeps its last good figures, marked as
  old, and the other one stays fresh (since 2026-12-27). Until then a missing answer for solar made its loss read zero.
- 24 hours of zeros or more in a row are a gap in the data, because a fleet of this size never stands still for a day, and the longest night in the feed since 2025 was 15 hours. With fewer than 660 of the 720 hours left, the
  fuel keeps its last good figures too. With more, the total is 30 times the mean day, so that the gap does not make it smaller.
- The small grids of `src/data/eia-vre-bas.json.ts` can have a day without output, so their zeros count. For Colorado (`PSCO`) the EIA
  lacked an eighth of the hours on 24 and 26 December 2026.
- Fixture: `tests/fixtures/ercot-eia-wind.json` (30-day window, 694 rows).

**Curtailment-proxy derivation (v0):**

EIA does not directly publish curtailment for ERCOT. We derive a proxy from live wind generation at a calibrated rate.

Calibration (from `research/energy_arithmetic.md`):

- ERCOT 2024 wind curtailment ≈ **8 TWh/yr** (Modo Energy; Amperon; book research)
- ERCOT 2024 wind generation ≈ **130 TWh/yr** (EIA annuals; book research)
- Curtailment ratio ≈ **8 / 130 ≈ 6.15 %** of wind output

Proxy formula applied per hourly point:

```
curtailment_MW(h)  = wind_generation_MW(h) × 0.0615
```

The 30-day time-of-day average of this series inherits the real diurnal shape of ERCOT wind (night-heavy output → night-heavy proxy curtailment), which matches the actual pattern of Texas curtailment (overnight low-demand + high-wind hours are when Generic Transmission Constraints bind most often).

**Rates from 2026-12-24 to 2026-12-27:** 4.7% of wind and 6% of solar, the shares curtailed in 2025 according to ERCOT's market monitor ([2025 State of the Market](https://www.potomaceconomics.com/wp-content/uploads/2026/06/2025-State-of-the-Market-Report-for-ERCOT.pdf)). It says "roughly" for both, and does not say whether the share is of output or of potential output.

**Rates from 2026-12-27 to 2026-12-29:** 5.0% of wind and 6.1% of solar. S&P Global counted 9.8 TWh of lost wind and solar in ERCOT's data for 2025, "nearly 42%" of it solar ([article of 4 May 2026](https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/05/renewable-energy-curtailment-offers-a-surplus-opportunity-for-texas-data-centers)). That is 5.7 TWh of wind and 4.1 of solar, over an output of 114.8 and 67.5 TWh (EIA-930).

- The monitor's shares fit this count as shares of potential output: 5.7 of 120.5 TWh is 4.7%, and 4.1 of 71.6 TWh is 5.7%.
- Over 2020 to 2025 the article has 5.4 to 8.0% of the potential output for solar and 4.0 to 4.9% for wind. The volume of 2025 is 98% above that of 2020.
- On the output of 2025 the change adds 0.35 TWh a year.
- Berkeley Lab has 6.9% for solar in 2025 ([slide 58](https://emp.lbl.gov/sites/default/files/2026-10/Utility%20Scale%20Solar%202026%20Edition%20Slides.pdf)), of all solar output including rooftops, which would be about 5 TWh.
- Modo Energy counted "over 8 TWh" for 2024.

**Methodology-page labelling:**

- Region cards: "ERCOT West" and "ERCOT East".
- Source label: the rate, its year and its source (`src/lib/regions.ts`).
- "Live observation" qualifier: **No** - this is a derived proxy, not a directly reported curtailment figure. Native ERCOT upgrade planned for v0.5.

**v0.5 B1 split, until 2026-12-27:** the single ERCOT series was emitted as two regions using a 66/34 West/East proportional split, matching the book's 2024 West+Panhandle share of ERCOT curtailment (5.3 TWh of ~8 TWh).

**2026-04-24 defensibility audit:** no authoritative public ERCOT zonal curtailment allocation was found. Potomac Economics' 2024 State of the Market Report publishes ERCOT-wide wind and solar production/estimated curtailment, and ERCOT public pages publish current wind/solar generation, HSL/forecast/resource-potential concepts, aggregate HDL/LDL, and renewable capacity by zone. Those sources do not publish a citable 2024 West/East dispatched-down-energy split. The 66/34 split therefore stayed in the code as an illustrative, book-derived allocation, and was labelled as such.

**West and East from 2026-12-27 to 2026-12-29:** each fuel had its own share of the loss and of the output. West is West Texas and the Panhandle.

| | West, loss | West, output | Source of the loss | Source of the output |
|---|---:|---:|---|---|
| Wind | 65% | 69% | 2023, [University of Massachusetts](https://doi.org/10.1145/3679240.3734627), table 1: 46.6% at ERCOT's West hub and 18.2% at the Panhandle hub | Plants' reports for 2025 (Form EIA-923): 81.6 of 118.1 TWh |
| Solar | 50% | 37% | 2025, [Berkeley Lab](https://emp.lbl.gov/sites/default/files/2026-10/Utility%20Scale%20Solar%202026%20Edition%20Slides.pdf), slide 58: "approximately half" in West Texas by its model of the plants | Plants' reports for 2025: 24.1 of 64.7 TWh |

- **Plants by place:** `scripts/research/texas_west_and_east.py` counts those west of 99° W and north of 30° N. With ERCOT's own zones West and Panhandle, by county ([capacity report of November 2022](https://www.ercot.com/files/docs/2022/11/29/CapacityDemandandReservesReport_Nov2022.pdf)), the shares of the output are 68 to 71% and 36 to 37%.
- **The study's text differs from its table:** it says 53.2% for wind at the West hub, which is the table's share of the nodes. The table is used.
- **Solar in other years:** West Texas had 82% of the lost solar in 2023 by the Massachusetts study, and about two thirds in 2024 by Berkeley Lab.
- **The old 66%:** [FactSet](https://insight.factset.com/ercot-curtailments-persist-as-load-rises) has 3.1 TWh of wind and 2.2 of solar for 2024 in ERCOT's West zone, together the book's 5.3. The Panhandle is a zone of its own there, and the share was for both fuels together.
- **Effect:** in the 30 days to 25 December 2026 the west's lost solar goes from 203 to 156 GWh, and the east's from 105 to 156.

**v0.5 upgrade path, not needed since 2026-12-29:**

1. Keep `ERCOT_USERNAME` and `ERCOT_PASSWORD` in `.env.local` (already present from the Option-A attempt, unused by the current EIA-based loader).
2. Run native-ERCOT loader via VPN-enabled GitHub Actions (or GitHub-hosted US runner, which should bypass the WAF).
3. Swap `ercot.json.ts` loader to use the native 5-minute dispatch-down series when its daily runs are proven stable for two weeks.

**v0.5 B2 hard-unlock attempt:** committed `src/data/ercot-native.json.ts` as an inactive probe behind `ERCOT_NATIVE_ENABLED = false` in `src/index.md`.

- Token path: ROPC token acquisition succeeds with the existing `ERCOT_USERNAME`, `ERCOT_PASSWORD`, and `ERCOT_API_KEY` setup.
- Native endpoint attempted: ERCOT's public `np6-915-cd` "Summary Report of HDL and LDL" SCED product. It is the closest public SCED aggregate candidate found in the one-day spike because it reports high/low dispatch limits after each SCED run. The loader resolves the product artifact endpoint dynamically from `api/public-reports/np6-915-cd`.
- Local outcome: token acquired, then HTTP 403 Incapsula challenge from `api.ercot.com` with an Error 16 incident page. The loader writes `data/snapshots/diagnostics/ercot-native.json` and falls through to `data/snapshots/last-good/ercot-native.json`.
- Vercel outcome: the first production build showed the three ERCOT env vars were absent from Vercel despite the prerequisite; they were added to Production from `.env.local`. The redeployed Vercel US build then acquired a token and bypassed Incapsula, but the SCED artifact data call returned HTTP 404 Resource Not Found.
- Product outcome: `ERCOT_NATIVE_ENABLED` remains `false`; the dashboard stays on the EIA proxy (`ercot-west` and `ercot-east`). The native loader remains in the repo for a future endpoint-discovery pass now that the Vercel-US auth path is known to reach ERCOT.

**v1 focused CSV spike:** added `.github/workflows/chile-ercot-csv-spike.yml` and `scripts/probe-chile-ercot.ts` so ERCOT endpoint reachability is recorded from a GitHub-hosted US runner instead of the NZ local network. The probe writes `docs/spikes/chile-ercot-csv-probe.md`.

- Candidate `https://www.ercot.com/mp/data-products/data-product-details?id=NP6-970-CD` is reachable in public crawls, but the page identifies NP6-970-CD as `RTD Indicative LMPs by Resource Nodes, Load Zones and Hubs`, not wind curtailment.
- Candidate `https://www.ercot.com/content/cdr/html/CURRENT_DAYWGRPP.html` is the actual current-day forecast/actual wind production table, but it is generation/forecast rather than direct dispatch-down curtailment and only current-day.
- Decision: keep `ERCOT_NATIVE_ENABLED = false` until the US-runner probe identifies a direct report with timestamped curtailment or enough SCED fields to defensibly derive it. Existing EIA proxy remains primary.

**2026-09-29: HTTP 400 in production build logs.** From 2026-09-10 until #1150 the build's loader prefetch (#967) ran every file in `src/data/`, so every production build ran this probe although no page has referenced `data/ercot-native.json` since #84 (2026-05-10). In trial run 36501200671 it logged `live fetch failed after 1.1s: HTTP 400 Bad Request`. The token was acquired (the log says so) and the product lookup succeeded (a failure there reads `product lookup HTTP …`), so the credentials work. Vercel sets no `ERCOT_PRODUCT_ID`, so the lookup was for NP6-915-CD, and it returned an artifact endpoint: the product is in ERCOT's API now, although ERCOT's published spec (`ercot/api-specs`, February 2024) does not list it. The 400 is ERCOT rejecting the report data call, `<artifact endpoint>?postDatetimeFrom=…&postDatetimeTo=…&size=5000` with `toISOString()` timestamps (milliseconds and `Z`). No endpoint in that spec takes `postDatetimeFrom`/`postDatetimeTo` (report endpoints that filter on posting time call them `postedDatetimeFrom`/`postedDatetimeTo`), and every timestamp filter there is `yyyy-MM-ddTH24:mm:ss`, without milliseconds or `Z`. ERCOT's error body went only to the diagnostics file on the build machine, so which part it rejects is unconfirmed. Since #1150 the prefetch runs only loaders the site reads, so builds skip the probe (it runs only if the prefetch cannot read the site's sources, or finds none of the loaders in them, and falls back to running every loader). A revival should send only the chosen endpoint's own filters in that timestamp format, and print ERCOT's error body to stderr.

---

## AEMO NEMWeb per-state direct dispatch-down (used)

**Feed used:** `https://nemweb.com.au/Reports/Current/Next_Day_Dispatch/`

**v1b change:** upgraded from intermittent-generation proxy to direct semi-scheduled dispatch-down measurement.

- Cadence: one ZIP per market day, published shortly after 04:00 AEST.
- Payload used: `DISPATCH_UNIT_SOLUTION` rows per DUID. A file unpacks to 128 MB, and these rows are at its start, so `src/lib/aemo-reports.ts` unpacks only the first part.
- Window: the newest 30 market days in the directory listing. A day can be issued twice, as 28 October 2026 was, and then its later file counts. Until 2026-12-27 the loader took the newest 30 files, and counted that day twice for a month.
- Second runs: an interval that AEMO dispatched again (`INTERVENTION` 1) counts once, by the second run. There were 12 in 2024 and 2025.
- Age: since 2026-12-27 the rows are `degraded` when the newest interval is more than three days old. Until then every successful fetch was `live`.
- Split logic: DUIDs mapped to NSW/VIC/QLD/SA/TAS via a checked-in unit map derived primarily from OpenNEM's published station metadata, with a small supplement for newer units cross-checked against public AESOP listings.

**Curtailment method:** direct measurement. When `SEMIDISPATCHCAP=1`, the semi-scheduled unit is actively capped; the loader estimates curtailed MW as `max(0, UIGF - TOTALCLEARED)` and aggregates by NEM state.

**Output (since 2026-12-27):** `TOTALCLEARED` of the same farms in every interval, which is within 0.4% of their metered output. Loss and output are counted apart, so these rows show the share lost: from 0.5% for Queensland's wind (2.5 GWh lost, 490 delivered) to 48% for South Australia's solar farms (68 and 72 GWh) in the 30 days to 25 December 2026.

**Methodology note:** "NEMWEB DISPATCHIS/Next Day Dispatch SEMIDISPATCHCAP direct curtailment per state".

---

## California — CAISO's Daily Renewable Report (used)

**Used for:** `caiso-wind` and `caiso-solar`, by `src/data/caiso.json.ts`.

- **Feed:** a page for each day, `https://www.caiso.com/documents/daily-renewable-report-dec-23-2026.html`, out on the next morning. For wind and
  for solar it has the MWh cut in each hour in six parts: economic cuts, cuts of self-schedules and operator instructions, each for local limits
  and for the whole system. The rows are the sum of the six.
- **Window:** the last 30 days with a report. For the 30 days to 23 December 2026 that is 132 GWh of solar and 108 of wind.
- **Output:** EIA-930, respondent `CISO`, since 2026-12-25. It is brought to 30 days, as the loss is, and left out when the EIA has under 660 of the 720 hours.
- **Out of reach:** with fewer than 20 days, the site serves the last measured copy as `cached`. Until 2026-12-25 it served the EIA output × 4.25% (solar)
  and 4.2% (wind) under the label "Measured".
- **Refused requests:** the site refuses some of the first connections. Since 2026-12-27 a refused day is asked for once more, and when the newest days still fail, the last measured
  copy stays. Until then older days took their place. In 11 of the 91 builds from 18 to 26 December 2026 the 30 days ended one to four days earlier than in the build before, and
  the total moved by up to 16%. The rows are `degraded` when the newest day is more than four days old.
- **Dead end:** `SLD_REN_CURTAIL` on CAISO's OASIS answers "Invalid Parameters" (tried on 2026-11-21).

---

## Southwest Power Pool — the VER Curtailments report (used)

**Used for:** `spp-wind` and `spp-solar`, by `src/data/spp.json.ts`, and `swpw-wind` and `swpw-solar`, by `src/data/swpw.json.ts`.

- **Feed:** a CSV for each day, `https://portal.spp.org/file-browser-api/download/ver-curtailments?path=/2026/11/VER-Curtailments-20261119.csv`. It has the MW
  cut in each five minutes by balancing authority: `SPP`, and since April 2026 `SWPW`, its part of the Western Interconnection. The rows are the redispatch
  cuts and the manual ones. `CurtailedForEnergy` reads as a part of the redispatch cuts and is left out. SPP does not explain the columns.
- **Window:** the last 30 days with at least 22 hours of values. For the 30 days to 24 December 2026 that is 1,122 GWh of wind and 14 of solar in SPP.
- **Output:** EIA-930, respondents `SWPP` and `SWPW`. It is brought to 30 days, as the loss is, and left out when the EIA has under 660 of the 720 hours.
- **Out of reach:** with fewer than 20 days, the site serves the last measured copy as `cached`. Until 2026-12-25 the two `spp-*` rows were then the EIA
  output × 4% (wind) and 3% (solar), under the label "Measured".
- **Refused requests and old data:** as for California above, since 2026-12-27.

---

## US ISO EIA Hourly Electric Grid Monitor expansion (used)

**Feed used:** EIA Hourly Electric Grid Monitor fuel-type data, same endpoint and API key path as the ERCOT/CAISO EIA proxy.

- Endpoint: `https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/`
- Query used: `frequency=hourly`, `data[0]=value`, `facets[respondent][]=<ISO>`, and for each fuel its two codes: `facets[fueltype][]=WND` and `WNB`, or `SUN` and `SNB`.
- Window: the 30 days up to the EIA's newest hour, as for Texas above. Wind and solar are fetched in parallel.
- **Two codes for a fuel.** Since July 2024 the EIA lists the plants with a battery by themselves, as `SNB` and `WNB`: their output less what charges the battery ([instructions of July 2026](https://docs.catalyst.coop/pudl/en/v2026.4.0/_downloads/2297feef7fae5877a95f4a67bdc3cab2/eia930_instructions_2026-07-31.pdf)).
  Until 2026-12-27 the site asked for `SUN` and `WND` only, which left out 5.8 TWh of solar a year in eleven grids. A
  series that is negative on balance is left out: the batteries of the Salt River Project charge from the grid. No grid has a row under `WNB` yet.
- **When an hour counts.** Each code can stop by itself, and the feed does not say so. In the 29 months to November 2026 that happened just once: Southern Company's plants with a battery, 7% of its solar, from
  9 July 2024 to 6 January 2025. In six grids the plants with a battery make a tenth of the solar or more: `BPAT` 13%, `EPE` 18%, `LDWP` 33%, `TEC` 13%, `TVA` 34% and `WALC` 78%, December 2025 to November 2026. There an
  hour needs both codes, and the row keeps its last good figures when one of them has stopped (`NEED_BOTH_SOLAR_CODES` in `src/lib/eia-iso.ts`; look at the shares again each spring). In the others an hour counts without them.
- **A day of zeros under `SNB` is real.** New England's plants had such days under snow on 25 and 26 January 2026. Los Angeles had 19 of them in April 2025, and the two codes together still came to 1.2 times
  what its plants reported for that month, as in the months around it.
- **Impossible hours.** The EIA corrects most faults, but not all: 35,545 MW on 18 September 2026 from the Tennessee Valley's solar plants with batteries, which reach 550. Since 2026-12-27 an hour above twice the top
  of the fourth best day of the 45 that the loader asks for is left out.
- **Checked against the plants** on 2026-12-27: `docs/research/2026-12-27-us-output-against-plant-records.md`. The feed had 100% of the wind and 92% of the solar that plants of 1 MW and more reported for 2025.
- A fuel that the EIA does not send, or sends as zeros, keeps its last good figures, as for Texas. Until 2026-12-27, a solar feed of only zeros
  got a made-up series instead: the wind's hours times a ratio. New York's solar was zero in the feed from 2018 until 23 November 2026.
- Method: calibrated curtailment proxy, merged wind+solar hourly generation with fuel-specific rates; `fuelShare` is computed dynamically from observed 30-day MW volumes.
- Shared implementation: `src/lib/eia-iso.ts`.

**Tier:** T1b ("Anchored") since 2026-12-25, and T1a before. The output is live, and the rates are what the market monitor or the operator counted in a quarter or a year.

**v1o regions and calibration citations:**

- MISO (`MISO`): Minnesota, Iowa, Illinois, Michigan, Indiana, Wisconsin, Missouri, Arkansas, Mississippi, Louisiana. Rates since 2026-12-24: curtailed over actual output in the market monitor's quarterly reports, each applied to its own months. Wind 4.3% ([fall 2025](https://potomaceconomics.com/wp-content/uploads/2025/12/IMM-Quarterly-Report_Fall-2025_MSC.pdf)), 3.7% ([winter](https://www.potomaceconomics.com/wp-content/uploads/2026/03/IMM-Quarterly-Report_Winter-2026-MSC.pdf)), 5.8% ([spring](https://www.potomaceconomics.com/wp-content/uploads/2026/07/2026-IMM-Quarterly-Report-Spring.pdf)) and 2.5% ([summer 2026](https://www.potomaceconomics.com/wp-content/uploads/2026/10/IMM-Quarterly-Report_-Summer-2026-MSC.pdf)); solar 1.2%, 1.0%, 2.6% and 1.0%. The four quarters come to 4.9 TWh. Before that, 8% and 4%, which took ~5 TWh of curtailed wind over ~65 TWh of output. For 2024 they gave 8.4 TWh on the EIA's output, against the monitor's 5.5 (`docs/methodology/validation-discrepancies.md`).
- PJM (`PJM`): Mid-Atlantic and Ohio Valley footprint. (Superseded 2026-12-25: output only, see "US grids without a published volume" below.) Rates until then: wind 2%, solar 2.5%, reflecting small but growing 2024 solar curtailment concentrated in NJ/MD/VA and smaller PA/WV/OH wind curtailment. Sources: PJM Renewable Integration Study 2024 and PJM Markets Monitor 2024 State of the Market.
- SPP (`SWPP`): Great Plains/Southwest Power Pool footprint. (Superseded: measured since 2026-11-21, see "Southwest Power Pool" above.) Rates until then, and as a stand-in until 2026-12-25: wind 4%, solar 3%, based on ~3 TWh 2024 wind curtailment on ~75 TWh wind and emerging Oklahoma solar. Sources: SPP 2024 State of the Market, Monitoring Analytics, and SPP 2024 Reliability Report.
- NYISO (`NYIS`): New York state including Long Island. Rates since 2026-12-24: wind 1.1%, solar 2.1%, the shares curtailed in 2025 ([2025 NYCA Renewables](https://www.nyiso.com/documents/20142/29609937/2025-NYCA-Renewables-Presentation.pdf/eec3027f-e47a-92e9-4b33-d83e4c547cc6)). Wind curtailment was 76.6 GWh and solar 20.2. By zone, wind was 47.8 GWh in the Central zone, 25.1 in zones D and E and 1.5 in the West (74.4 together), so zones D and E now get 34% of the state's wind figure, not 75%. The months of 2025 ran from 0.0% (August) to 2.6% (January). Before that, 3% and 2%, which gave 0.138 TWh for 2023 against NYISO's 0.162 for wind. The same slides have no output by zone. Since 2026-12-26 zones D and E show 52% of the state's output, their share of its wind capacity at the end of 2025 (679 MW in the North zone and 806 in the Mohawk Valley, of 2,861). Before that, both wind rows showed the output of the whole state.
- ISO-NE (`ISNE`): Massachusetts, Connecticut, Rhode Island, New Hampshire, Vermont, Maine. Rates since 2026-12-24: wind 2.1% and solar 1.2%, the volumes curtailed in 2025 (94 and 19 GWh, [market monitor's 2025 report](https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf), page 76) over EIA-930 output (4,531 and 1,602 GWh, the second with the solar plants that have a battery since 2026-12-27, 1,577 before). Before that, 3% and 2%, reflecting small total regional curtailment (source given: ISO-NE 2024 Regional Electricity Outlook). Maine and Vermont get 93% of the wind figure, their share of the curtailed renewable capacity of 2020 to 2024 (the monitor's 2024 report). Since 2026-12-26 they show 72% of the grid's wind output: 2.874 and 0.384 TWh in 2025 by the EIA's count by state ([Ember's file](https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_us_subnational_generation_yearly.csv)) over the 4.531 above. Before that, both wind rows showed the output of the whole grid.
- BPA (`BPAT`): Oregon, Washington, Idaho, western Montana. (Superseded 2026-12-25: output only, see "US grids without a published volume" below.) Rates until then: wind 6%, solar 2%, reflecting spring oversupply wind throttling during high-runoff, low-demand periods. Sources: BPA 2024 Oversupply Management Protocol implementation report and BPA Technical Operations.

---

## Belgium — Elia's wind and solar output (used)

**Feed used:** Elia Open Data, Opendatasoft CSV exports: quarter hours, semicolons, UTF-8 with a BOM, no key.

- Wind: `ods031`, column `measured`, a row per region and grid.
- Solar: `ods209`, column `measured_upscaled` (output scaled up from the plants that have a meter), rows with `gridconnectiontype` `Total`.

Both are Elia's historical sets and gain a day the next day.

**What it is for:** the output shown beside the two rows, and how they share the loss in each hour. The loss itself is Montel's count of
plants that stop at low prices: see "Spain, the Netherlands, Belgium, Finland, Switzerland and Hungary" below. Until 2026-12-25 the rows
were the output × 2%, a rate without a source.

**Changed on 2026-12-25.** The loader used to read the real-time sets, which start today and run on for a week. It served a week of mostly forecast wind as a 30-day total, and solar stood at zero from 26 October 2026, when Elia moved its solar output from `ods032` and `ods087` to `ods209` and `ods210`.

---

**Looked at on 2026-12-28, not used:** Elia's open data on redispatch (`ods170` and `ods184`) gives the energy moved, without the fuel. No loss of wind or solar can be read from it.

## France — plants that stop at negative prices (estimated)

**Used for:** `france-wind` and `france-solar`, by `src/data/france-negative-prices.json.ts`.

The grid operator (RTE) counts twice a year how much output wind and solar plants gave up because the price was negative.
It gives no hours, and says only that it estimates what the plants would have made. So the rows are France's output in the
hours with a negative day-ahead price, times the loss per MWh that gives RTE's volume for the first half of 2026.

- **Output:** RTE's eco2mix, average MW by the quarter-hour, columns `eolien` and `solaire`,
  `https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/{set}/exports/csv`, no key,
  [Licence Ouverte 2.0](https://www.data.gouv.fr/datasets/donnees-eco2mix-nationales-temps-reel-1). The set
  `eco2mix-national-tr` holds about the last two months. A month moves to `eco2mix-national-cons-def` once RTE has
  checked it, so the loader asks both.
- **Prices:** [SMARD](https://www.smard.de/en) (Bundesnetzagentur | SMARD.de), series 254, by the hour. They only tell
  which hours were negative. The site does not show them.

| Period | Negative hours, SMARD (RTE) | Output in them, TWh, wind / solar | RTE's volume, TWh, wind / solar | This method, TWh, wind / solar |
|---|---:|---:|---:|---:|
| First half of 2026 | 364 (407) | 1.374 / 4.882 | [1.1 / 1.4](https://assets.rte-france.com/prod/public/2026-07/2026-07-16-bilan-semestre1.pdf) | 1.1 / 1.4, by design |
| 2025 | 509 (513) | 1.718 / 5.351 | [1.3 / 1.6](https://assets.rte-france.com/analyse-et-donnees/2026-03/BE2025%20-%20Rapport%20Complet.pdf) | 1.38 / 1.53 |
| First half of 2025 | 363 (363) | 1.020 / 3.884 | [1.9 together](https://assets.rte-france.com/prod/public/2026-07/2026-07-16-bilan-semestre1.pdf) | 1.93 together |
| January to October 2026 | 515 | 1.787 / 7.186 | none yet | 1.43 / 2.06 |

- **Hours that SMARD misses.** SMARD gives prices to the cent, so a price just below zero comes as 0. That is the likely
  reason why it has fewer negative hours in 2026 than RTE. The loss per MWh is worked out on SMARD's own hours.
- **Perhaps too low since April 2026.** From the middle of that month plants under a purchase obligation can be told to
  stop too, 7.4 GW of them by June. The first half of 2026 has only eleven weeks of that.
- **A year.** The 30 days say little about a year, so `annualWasteTWh` has RTE's count for 2025, the latest whole year.
- **RTE's volumes for 2025 take in what it ordered down itself** (pp. 36 and 41 of the report), about 0.1 TWh of wind and solar (p. 43). Wind at sea is not in the 1.3: RTE ordered 63.8 GWh of it down (p. 45).
- **Not in the rows:** the cuts that RTE orders to keep the grid in balance. It gives no dates for them. They were
  [18 GWh in 2024](https://assets.rte-france.com/prod/public/2025-09/04092025-Bilan-electrique-2024-rapport-complet.pdf) and 0.15 to 0.2 TWh in the first half of 2026.
- **To renew,** when RTE has a new half-year (July, and February or March): put its volumes and the output from
  `scripts/calibration/negative-price-output.ts` into `FIRST_HALF_2026`, and a new whole year into `YEAR_2025`.

**Changed on 2026-12-25.** Until then both rows were 3% of all output, whatever the price. The rate had no source. As the
average of a year it was not far off (RTE has 2.4% for 2024), but it put the waste in the wrong months: 178 GWh in the 30
days to 24 December 2026, without one negative hour in them.

---

## Denmark Energinet ProductionConsumptionSettlement (used)

**Feed used:** `https://api.energidataservice.dk/dataset/ProductionConsumptionSettlement`, hourly for each price area, MWh, no key. An hour is published about ten days later. The answer is JSON with `records`, also with `?format=csv`.

**Regions:** the loader emits the four rows of the region list, DK1 (west) and DK2 (east), wind and solar, each from its own hours. Until 2026-12-25 it emitted one national record, `denmark`, which the pages divided 75/25 between the areas; that record is still in older snapshots and history files.

**Waste:** unpublished. Since 2026-12-25 the rows show their output only (`src/data/denmark-output.json.ts`). Until then they were output × 4%, a rate without a source: 85 GWh in 30 days of
December 2026, and 1.1 TWh in the twelve months to November.

- That is about what Denmark used to lose. Energinet stopped wind turbines to spare the German grid, [up to about 1,000 GWh a year](https://via.ritzau.dk/pressemeddelelse/13771855/slut-med-stoppede-vindmoller-i-blaesevejr?publisherId=10304728&lang=da), and 7.3% of the wind output in 2021.
- It is not what Denmark loses now. In 2023 Energinet moved this trade to the intraday market, where others can take up the power. For the second half of that year it put the cuts at 0 to 10 GWh.
- No later figure was found in December 2026, and no count of what owners stop because of the price, which was below zero in 441 hours of 2025 in DK1 and in 265 in DK2
  ([Energinet's market report](https://www.energinet.dk/media/c4jc0xn5/250226-elmarkedsrapport-2025.pdf)).
- Onshore wind made 5.6% of its year in those hours in DK1 and 3.4% in DK2, offshore wind only 1.2% and 0.4% ([Symbolon](https://symbolon.energy/insights/negative-prices-and-curtailment-in-a-danish-ppa)). So it is mostly offshore farms that stop then.
- **Idea:** the same service has hourly forecasts. The forecast less the output, in hours with a price below zero, would show what stops then.

---

**Looked at on 2026-12-28, not used:** `MfrrEnergyActivationMarket` has the energy that plants were paid to turn down: 412 GWh for local limits and 35.5 GWh of special regulation in 2026 to 28 December. `RegulatingBalancePowerdata` has 69.7 GWh of special regulation for 2024. Neither says how much was wind or solar, so no loss is taken from them.

## New Zealand EMI Generation_MD CSV (used)

**Feed used:** `https://www.emi.ea.govt.nz/Wholesale/Datasets/Generation/Generation_MD/YYYYMM_Generation_MD.csv`

**Endpoint surprise:** on 23 April 2026 the latest published file is `202603_Generation_MD.csv`; `202604_Generation_MD.csv` returns 404. The loader reads the files of the current month and the ones before it and skips one that is not there yet. Since 2026-12-25 it serves the newest 30 days in them; before, it added up every file it had read, up to two months, and served the sum as a 30-day total. The files for March to November 2026 came out 24 to 50 days after the month. The rows read `degraded` when the newest hour is more than 85 days old.

**What the rows show:** output only, since 2026-12-25. Until then wind, solar and geothermal output was multiplied by 1.3%, a rate without a source. No published count of what these plants are told to turn down was found (see "Rows whose figure had no source" below). EMI units are kWh by half-hour trading period, converted to hourly average MW before profiling.

**Clock:** trading periods are half-hours from local midnight, so a day has 46 or 50 when the clocks change. Until 2026-12-24 the loader took midnight as UTC+12 all year, an hour late in daylight time.

---

## New Zealand's hydro spill — Energy Link's Hydro Watch (used)

**Used for:** `new-zealand-hydro`, by `src/data/new-zealand-hydro-spill.json.ts`.

**Feed:** `https://energylink-nz.s3.ap-southeast-2.amazonaws.com/public/Uploads/HydroWatch/YYYY-MM-DD_HydroWatch_Weekly.pdf`, one PDF for every Thursday
([17 December 2026](https://energylink-nz.s3.ap-southeast-2.amazonaws.com/public/Uploads/HydroWatch/2026-12-17_HydroWatch_Weekly.pdf)). The bucket answers 403 for a date
that it does not have. Energy Link is a consultancy, and the report needs no account.

- **What it has:** the average of the seven days before its date. Spill in cumecs at Lake Takapō, Lake Pūkaki, on the Clutha (an estimate) and at the Māraroa Weir
  below Lake Manapōuri, and output in MW of the stations on each. It has the Waikato's output too, but no spill there.
- **Delay:** the reports of November and December 2026 came out up to five days after their date. The ones of 25 December 2025 and 1 January 2026 came out on 12 January.
- **Energy:** MW for every cumec, and capacity, from tables 6 and 7 of the [EMBER 2.0 Online Companion](https://www.epoc.org.nz/papers/EMBEROnlineCompanion.pdf)
  (Guan and Philpott, University of Auckland, 2018).

| River | The spill misses | MW per cumec | Capacity, MW |
|---|---|---:|---:|
| Takapō | Tekapo A and B | 1.5169 | 187 |
| Pūkaki | Ōhau A, B and C; the water is back in the river at Lake Benmore | 1.3338 | 688 |
| Clutha | Clyde and Roxburgh | 0.9197 | 752 |
| Manapōuri | the power station | 1.5314 | 800 |

- **What is counted:** the spill's energy up to the stations' capacity less their output in the week. The rest is more water than the turbines can take. ONS leaves it
  out in Brazil too.
- **Pūkaki:** the report's output is that of all six stations below the lake. The spilled water still runs through the last three, Benmore, Aviemore and Waitaki (1.2900 MW per
  cumec, 865 MW). So they made 1.2900 parts in 2.6238 of the output and the spill's energy together, and at most 865 MW. The rest of the output is that of Ōhau A, B and C, and what they had
  left of their 688 MW is the room.
- **Manapōuri:** 16 cumecs come off first: the lower Waiau must have 12 to 16, by season
  ([Meridian's compliance report for 2023](https://meridianenergy.co.nz/public/about-us/consent-documents/Manapouri-Hydrometric-Compliance-Report.pdf)).

| Period | All the spill, GWh | Counted | Output |
|---|---:|---:|---:|
| 52 weeks to 1 October 2026 | 4,052 | 2,094 | 18,114 |
| of which Manapōuri | 2,096 | 451 | |
| of which the Clutha | 1,391 | 1,158 | |
| of which Pūkaki | 522 | 479 | |
| of which Takapō | 43 | 6 | |
| 4 weeks to 17 December 2026 | 788 | 293 | 1,509 |

- **Checks**, on the 64 reports from 2 October 2025 to 17 December 2026. None is missing, and all have the four rivers.
  - Meridian has 521 GWh for "the most recent spill event", in a passage about Lake Pūkaki
    ([interim results of February 2026, slide 19](https://www.meridianenergy.co.nz/public/Investors/Reports-and-presentations/Interim-results-and-reports/2026/Transcript-of-interim-results-announcement-25-Feb-2026.pdf)).
    The reports give 522 for that lake from December 2025 to February 2026.
  - The output on the Waitaki and at Manapōuri comes to 9,624 GWh for October 2025 to June 2026, and 3,619 for July to September. Meridian, which owns those stations, has 9,589
    and 3,644 ([yearly results](https://www.meridianenergy.co.nz/public/Investors/Reports-and-presentations/Annual-results-and-reports/2026/Investor-Presentation.pdf),
    [September 2026](https://www.meridianenergy.co.nz/public/Investors/Reports-and-presentations/Monthly-operating-reports/FY27/September-2026-monthly-operating-report.pdf)). So
    the Waitaki's figure is without Takapō's two stations.
  - The reports have the flow of the Waitaki River too. If the output of its last three stations is worked out from that, Pūkaki comes to 502 GWh in the 52 weeks and not 479, and
    to 94 in the last four and not 84. In weeks without spill the flows and the factors above give 9% more than the six stations made, on average.
  - The reports also have the inflow and storage of the lakes in GWh. At Manapōuri, the inflow less what was stored and what the station made leaves 2,828 GWh. The spill × the
    factor, less the 16 cumecs, gives 2,918.
- **An average year is lower.** Meridian puts it at about 600 GWh at Manapōuri and 800 with the Waitaki, all water counted
  ([August 2026, slide 11](https://www.meridianenergy.co.nz/public/Investors/Reports-and-presentations/Annual-results-and-reports/2026/Transcript-Annual-Results-2026.pdf)). Its
  inflows in the year to June 2026 were the highest [since 1998](https://www.meridianenergy.co.nz/news-and-events/meridian-energy-monthly-operating-report-for-june-2026).
- **Replaces** the output at nodes with a price of $0 or less, from the Electricity Authority's `DispatchNodalPricesAndVolumes`. That is power sold for nothing, not spill. From
  August 2026 it read zero, or 0.02 GWh at most, while Manapōuri and the Clutha spilled.

---

## Norway — five price areas via ENTSO-E (used)

**Feed used:** ENTSO-E Transparency API `A75` actual generation per type, for the price areas NO1 (`10YNO-1--------2`), NO2
(`10YNO-2--------T`), NO3 (`10YNO-3--------J`), NO4 (`10YNO-4--------9`) and NO5 (`10Y1001A1001A48H`): a hydro row (`B11` and `B12`) for
each, and a wind row (`B19`) for all but NO5.

- **Wind** counts 0.12% of the output, ACER's share for Norway in 2024: see "Europe — ACER's yearly shares of curtailed output" below. Until
  2026-12-25 it had the hydro's rates.
- **Hydro** shows its output and no waste since 2026-12-26. Until then it counted 1.5% of the output in NO1, 8% in NO2, 4% in NO3 and 6% in NO4,
  and 0.11 TWh a year in NO5, about 6 TWh a year in all. No document has these rates.
- **What is published on the hydro:** the regulator NVE puts the water that goes past the turbines, in floods and for minimum flows, at about
  14 TWh a year ([report 29/2013](https://publikasjoner.nve.no/rapport/2013/rapport2013_29.pdf), p. 21, mean of 1981 to 2010). It does not say how much of
  it idle turbines could have used, which is what this site counts. Some 20 reports of NVE, the grid operator Statnett and the broadcaster NRK had
  no volume by zone, month or year.
- **NO5's code.** The loader and the archive asked for `10YNO-5--------8`, which does not exist. ENTSO-E answers a code it does not know as it does an
  area without data, so in June 2026 the zone was taken for one that is not reported, and the loader stopped asking. The right code is in ENTSO-E's
  [list of areas](https://transparencyplatform.zendesk.com/hc/en-us/articles/15885757676308). Lithuania (`10YLT-1001A0008Q`) and Kosovo
  (`10Y1001C--00100H`) had wrong codes from September 2026, when their rows were added, and the south of Italy (`10Y1001A1001A788`) had one in the archive
  only. All are corrected since 2026-12-26. `tests/eic-codes.test.ts` checks the last character of every code, which follows from the ones before it.

---

## Brazil Northeast curtailment clusters (used)

**Feed used:** ONS constrained-off wind CSVs at `restricao_coff_eolica_tm` and constrained-off solar CSVs at `restricao_coff_fotovoltaica_tm`.

**Change in v0.5 B1:** the loader now clusters plant-level rows by `id_estado` before profiling.

- `RN -> brazil-rn`
- `CE -> brazil-ce`
- `BA -> brazil-bahia`
- `PI -> brazil-piaui`
- `PE -> brazil-pernambuco`
- `PB -> brazil-paraiba`
- `MA -> brazil-maranhao`
- everything else -> `brazil-other`

**2026-04-24 provenance audit:** this is a state-code mapping, not a plant-ID prefix mapping. ONS data dictionaries document `id_estado` as the required two-character state code and `id_ons` as the plant or plant-set identifier. The loader uses `id_estado` directly, which avoids missing plants when ONS plant-set identifiers change or when `ceg` is `-` for plant sets.

**2026-04-29 northern-Brazil refinement:** sampled April 2026 ONS wind/solar CSVs showed the former residual bucket was hiding material Paraiba curtailment (31.333 GWh wind plus 29.055 GWh solar in the month-to-date sample) and smaller Maranhao wind curtailment (4.725 GWh). Both are now explicit live ONS rows; `brazil-other` remains only as a residual for smaller untracked state codes.

March 2026 ONS constrained-off rows observed the following member counts in the five NE dashboard clusters:

- `RN -> brazil-rn`: 54 wind members, 7 solar members.
- `CE -> brazil-ce`: 21 wind members, 13 solar members.
- `BA -> brazil-bahia`: 46 wind members, 15 solar members.
- `PI -> brazil-piaui`: 10 wind members, 8 solar members.
- `PE -> brazil-pernambuco`: 4 wind members, 7 solar members.

ONS `capacidade-geracao` was used as the installed-capacity cross-check by state because the direct ANEEL SIGA open-data CSV endpoint timed out from this NZ worktree. The ANEEL SIGA page remains the authoritative public reference for capacity by "Resumo Estadual" and "Usinas e Agentes de Geracao"; the ONS capacity table carries the ANEEL `ceg` field and is sufficient to validate state correspondence for this loader.

**2026-12-25, averages:** ONS lists every plant in every half hour, limited or not, and a half hour without a limit counts as zero. So does the time before a state's first plant joins the file. Any other half hour without a row for a state is a gap and is left out. A state with under 27.5 days left keeps its last good record, and so does one that had plants and is gone from the files.

This remains a direct curtailment feed, not a calibrated proxy. See `docs/methodology/flare-ercot-brazil.md#brazil-ne` for the citation chain and unresolved direct-SIGA download limitation.

---

## Brazil hydro and Itaipu: ONS usable spill (used, 2026-12-24)

**Feed used:** ONS *Energia Vertida Turbinável*, hourly by plant: `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/energia_vertida_turbinavel_ho/ENERGIA_VERTIDA_TURBINAVEL_YYYY_MM.csv` (about 17 MB a month, semicolon-separated, no key, CC-BY). [Dataset page and dictionary](https://dados.ons.org.br/dataset/energia-vertida-turbinavel).

**Implementation:** `src/data/brazil-hydro.json.ts` sums `val_energiavertidaturbinavel` (spill the turbines could have used) and `val_geracao` (generation) over the plants of each river basin, for the 30 days to the newest hour. It feeds ten basin regions, `brazil-itaipu-hydro` and `paraguay`.

- Stamps are Brasília time (UTC−3) at the start of the hour. ONS adds each day the evening after it ends, so a new month's file can be missing for its first two or three days; the loader does without it then, and fails to the last good copy if any other month is missing.
- Itaipu is on the Paraná but is kept apart, and split equally between the two countries (article XIII of the 1973 treaty).
- A blank figure is missing, not zero: the row is left out of both sums.
- A region with fewer than 660 hours in the window keeps its own last good copy, and the others go on.
- A region reads `degraded`, and its note names the plants, in two cases. Plants are told apart by ONS's code (`cod_usina`).
  - One of its main plants has fewer than 660 hours in the window. Those are the 43 plants in `MAIN_PLANTS` that each gave at least 5% of their region's usable spill from 2018 to 2026.
  - The hours missing may hide over 5% of its spill, at each plant's own average over the window.
- ONS's files for 2025 and 2026 do this twice: on the Teles Pires on 5 to 7 September 2025, when Juruena joined the file, and in the lower Amazon from 27 October to 28 November 2025, because the file has no rows for Santo Antônio do Jari and Cachoeira Caldeirão from 23 to 29 October.
- In the files for 2018 to 2026 (11.6 million rows) no main plant was out for more than a week, no row lacked either figure, no plant had two rows for one hour, and no plant changed its name, code or basin. Three plants come and go (Fontes, Nilo Peçanha and Henry Borden), with 0.001 TWh of usable spill between them.
- The loader throws, and the last good copy of every region is served, if every region is short, if no plant in Brazil spilled, or if the file names a basin that is not in `BASINS`. That could be a new name for one of them, whose plants would then be misplaced or counted twice. ONS has added two basins since 2015 (the Xingu and the Santa Maria da Vitória) and renamed none. A single basin at zero is normal and is published as `measured-zero`.

**Checks and nine years of totals:** `docs/research/2026-12-24-brazil-ons-usable-hydro-spill.md`.

---

## ENTSO-E regional expansion (used)

What `src/data/entsoe.json.ts` counts as lost, as a share of the output that ENTSO-E has (2026-12-26):

| Zones | Share | Where it is from |
|---|---|---|
| Finland, Croatia, Romania, Austria | 0.01% to 0.87% | ACER's figure for 2024: see "Europe — ACER's yearly shares of curtailed output" below |
| Portugal | 0.5% | APREN's bulletins: see "Portugal" there |
| Italy, 14 rows | 0.26% to 6.3% | The regulator's volumes for 2025: see "Italy's wind and solar" below |
| Bulgaria, Czechia, Estonia, Luxembourg, Moldova, Slovakia, Slovenia; wind in Hungary, North Macedonia and Serbia; solar in Sweden's SE4 | none | No published figure: output only |
| Albania, Bosnia and Herzegovina, Kosovo, Latvia, Lithuania, Malta, Montenegro; solar in Sweden's SE1 and SE2 | none | Output only |

Not here any more: Denmark and France since v1b, Germany, Spain and Poland, which publish what is cut, and the Netherlands, Switzerland, Hungary's
solar, Sweden's wind and Greece. The first four go by the price since December 2026 and Greece by monthly volumes, and they only take their output
from ENTSO-E. Sweden's loader takes the prices from there too.

**Held values (2026-12-25).** The platform answers with curve type A03, which lists a position only where the value changes: a value holds until the next position listed, and the last one until the end of the period ([ENTSO-E, version 1.4](https://eepublicdownloads.entsoe.eu/clean-documents/EDI/Library/cim_based/Introduction_of_different_Timeseries_possibilities__curvetypes__with_ENTSO-E_electronic_document_v1.4.pdf)). The parser used to read the listed positions as if they were all there were. Zones with small fleets, reported in whole MW, lost up to 18 of their 30 days (Slovakia's wind), and solar lost most of its night hours. Since most of what was lost held a low or zero output, the totals hardly change; the averages by hour do, at dawn and dusk.

**v1f zero-data audit:** the ENTSO-E parser now handles multiple `Period` blocks and `PT60M`/`PT30M`/`PT15M` resolutions. This fixed the previously invisible Netherlands, Romania, Italy North, and NO-4/N. Norway profiles. Turkey (`10YTR-TEIAS----W`) was probed against `B16`, `B18`, `B19`, `B11`, `B12`, and `B14`; ENTSO-E returned no usable A75 renewable generation data from this environment, and no stable unauthenticated TEIAS/EPIAS curtailment endpoint was integrated in the time-box. Turkey is therefore removed rather than shown as a zero-rate invisible region.

**2026-04-24 Turkey re-probe:** Turkey is promoted back to live through EPIAS' newer electricity-service dashboard endpoint. Probe details from this worktree:

- `https://seffaflik.epias.com.tr/electricity-service/technical/en/index.html`: HTTP 200, 3,379,338 bytes. API docs confirm `GET /v1/dashboard/realtime-generation` and the `RealTimeGenerationDto` fields `wind` and `sun`; docs still mark TGT auth as required for most range/history endpoints.
- `https://seffaflik.epias.com.tr/transparency/rehber`: timed out after 30 seconds with 0 bytes from this environment.
- `https://seffaflik.epias.com.tr/electricity-service/v1/dashboard/realtime-generation`: HTTP 200, 1,801 bytes, unauthenticated with `Accept: application/json` + User-Agent. Response shape: `{ items: [{ date, hour, wind, sun, ... }], latestUpdateTime }`. It returned current-day Turkey hourly generation through `2026-04-24T04:00:00+03:00` during the probe.
- `POST /electricity-service/v1/generation/data/realtime-generation`: HTTP 406, 209 bytes without TGT (`TGT` required message). Not integrated.
- `POST /electricity-service/v1/renewables/data/generation-forecast`: HTTP 401, 397 bytes without TGT. Not integrated.
- `POST /electricity-service/v1/renewables/data/licensed-realtime-generation`: HTTP 401, 397 bytes without TGT. Not integrated.
- Legacy `https://seffaflik.epias.com.tr/transparency/service/production/{real-time-generation,generation-forecast,renewable-sm-production,renewable-sm-forecast}` probes timed out or returned an empty reply from this environment. Not integrated.
- `https://www.teias.gov.tr/en-US`: HTTP 200, 177,226 bytes. TEIAS homepage exposes gross temporary live headline widgets, but the probed HTML showed zeroed source totals and no stable JSON history/curtailment endpoint.
- ENTSO-E A75 for `10YTR-TEIAS----W` with `B16`, `B19`, and `B18`: HTTP 401 without `ENTSOE_API_TOKEN` in this worktree. No ENTSO-E Turkey loader was added.
- EXIST/EPIAS corporate/publication pages: HTTP 200, but no unauthenticated curtailment or hourly historical wind+solar feed was found beyond the EPIAS dashboard service.
- IEA Türkiye renewables page: HTTP 403 from this environment, so it was not used as a machine-readable source.

**Loader (since 2026-12-25):** `src/data/turkey-output.json.ts` shows the output of wind and solar, and no waste. Until then the rows were output × 0.8%, a rate made from an assumed 0.5 TWh for 2024. No count
of cuts was found. They also gave one day as the total of 30.

- The dashboard has the current day only, from midnight in Istanbul. The 30-day output is the newest day that a build has seen to 8 p.m. at least, times 30. Builds earlier in the day keep the record
  of the day before.
- An hour fills up while the plants report it. It can read zero at first, and a third too low for the hour after that. So the newest hour with wind does not count yet.
- The hours that a day still lacks have no sun. For wind they are drawn between the last complete hour and midnight. The dashboard starts the next day before it has the hour from 23:00, so at least two hours are drawn.
- **Check, on the site's own builds:** 28 days of November 2026 come to 4.2 TWh of wind and 0.47 of solar for 30 days, where Ember counts 4.5 and 2.18 for the country. The builds saw 83 of the 85 days from 1 October to 24 December to 8 p.m.
- A capture every night, or a free account at EPIAS, would give whole days and the past.

---

## Vietnam 2026 probe (fallback retained)

_The typical shape is gone since. The row says that its loss is unpublished, and shows the country's yearly output (see "Yearly output without a loss")._

**Decision:** no live loader. The 2026-04-24 probe did not find an accessible unauthenticated hourly Vietnam curtailment feed. The existing `vietnam.json.ts` typical solar fallback remains in place; no live data was fabricated.

**What would be required for promotion:** a public endpoint or file series with timestamped curtailed/dispatch-down MW or MWh, preferably plant-level or at least national hourly data. Annual reports, news articles, operating-plan decisions, and market-design slides are useful context but are not sufficient for `latestProfile` or 30-day live profiles.

Probe environment: local worktree `codex/vietnam-live`, Pacific/Auckland, 2026-04-24. Requests used `HEAD` and `GET` with a browser-like user agent, redirects enabled, and 20-30s timeouts.

| Source candidate | URL | HEAD result | GET result | Notes |
| --- | --- | --- | --- | --- |
| EVN public site | `https://www.evn.com.vn` | 200 `text/html; charset=utf-8`, `content-length=134586` | 200 `text/html; charset=utf-8`, 134586 bytes | Public article/report portal. Navigation exposes annual reports, national-operation summary pages, hydro-reservoir pages, and renewable-energy news, but no machine-readable hourly curtailment endpoint was found. |
| EVN English site | `https://en.evn.com.vn` | 200 `text/html; charset=utf-8`, `content-length=94213` | 200 `text/html; charset=utf-8`, 94213 bytes | English news/report portal. No API/CSV/JSON link for hourly curtailment found. |
| EVN 2025 annual report PDF | `https://en.evn.com.vn/userfile/files/2026/4/AnnualRepot2025_V23-20260408155435105.pdf` | 200 `application/pdf`, `content-length=4940283` | 200 `application/pdf`, 4940283 bytes | Useful annual context for 2024 system capacity and generation, but not hourly curtailment data and not a live feed. |
| EVNEPS | `https://www.evneps.com.vn` | DNS failure (`Could not resolve host`) | DNS failure (`Could not resolve host`) | Candidate host not reachable from this environment. HTTP variant also failed DNS. |
| NSMO / former NLDC | `https://www.nldc.evn.vn` | Connection timeout after 20s | Connection timeout after 20s | Candidate national system-operator host did not return a public page. HTTP variant failed to connect on port 80. |
| NSMO alternate | `https://www.nsmo.vn` | Connection timeout after 20s | Connection timeout after 20s | Search results confirm NSMO exists institutionally, but this host did not expose a reachable public data service. HTTP variant failed to connect on port 80. |
| NSMO alternate apex | `https://nsmo.vn` | Connection timeout after 20s | Connection timeout after 20s | Same outcome as `www.nsmo.vn`; HTTP variant failed to connect on port 80. |
| ERAV legacy host | `https://www.erav.vn` | DNS failure (`Could not resolve host`) | DNS failure (`Could not resolve host`) | MOIT still lists `erav.vn` in an ERAV profile page, but the probed host did not resolve. |
| Electricity Authority of Viet Nam (current ERAV/EAV site) | `https://www.eav.gov.vn/en-US` | 200 `text/html; charset=utf-8` | 200 `text/html; charset=utf-8`, 70381 bytes | Public regulator/news portal. The page includes an "Electricity market" button with `href="#"`; no downloadable hourly curtailment feed found. |
| Electricity Authority of Viet Nam (Vietnamese homepage) | `https://www.eav.gov.vn` | 200 `text/html; charset=utf-8` | 200 `text/html; charset=utf-8`, 257566 bytes | Public article/legal-document portal. HTML contains CMS listing calls for articles/legal documents, not an hourly electricity dataset. |
| MOIT homepage | `https://moit.gov.vn` | 200 `text/html; charset=UTF-8` | 200 `text/html; charset=UTF-8`, 188084 bytes | Ministry portal and news/legal-document source, not an hourly curtailment feed. |
| MOIT ERAV profile | `https://moit.gov.vn/en/administrative-departments/directorate-agency/electricity-regulatory-authority-of-vietnam` | 200 `text/html; charset=UTF-8` | 200 `text/html; charset=UTF-8`, 48847 bytes | Confirms ERAV/EAV mandate and legacy website reference; no data endpoint. |
| IEA Vietnam country page | `https://www.iea.org/countries/viet-nam` | 403 `text/html; charset=UTF-8` | 403 `text/html; charset=UTF-8`, 5605 bytes, challenge page | Not accessible to server-side fetch from this environment. Even if accessible, the IEA country page is annual/monthly country statistics rather than an hourly curtailment feed. |
| Vietnam wholesale electricity market portal | `https://www.thitruongdien.evn.vn` | DNS failure (`Could not resolve host`) | DNS failure (`Could not resolve host`) | Historical NLDC market slides reference this host, but it did not resolve. |
| Vietnam wholesale electricity market portal apex | `https://thitruongdien.evn.vn` | DNS failure (`Could not resolve host`) | DNS failure (`Could not resolve host`) | Same outcome without `www`. HTTP variants also failed DNS. |
| NLDC/VWEM 2019 market-design slide deck | `https://vepg.vn/wp-content/uploads/2019/09/3.-DPPA_VNWholesaleElecMarket_EVNNLDC_20190612_En.pdf` | 200 `application/pdf` | 200 `application/pdf`, 1225497 bytes | Confirms Vietnam Wholesale Electricity Market portal/database concepts and references `https://www.thitruongdien.evn.vn`, but it is a historical PDF, not a current data endpoint. |

Context found during the probe:

- EVN pages and older EVN material document the 2021 renewable-curtailment problem, including an EVN/Institute of Energy estimate that 2021 unutilized renewable output could reach about 1.68 billion kWh, split roughly 1.25 billion kWh solar and 0.43 billion kWh wind. This supports keeping Vietnam visible as a documented fallback region, but it is not a live feed.
- World Bank REACH materials describe curtailment-reduction grid investments and NLDC visibility issues for the large solar fleet. These are project documents, not an operational time series.
- Current public EVN/MOIT/EAV material found in this pass is report/news/legal-document oriented. No CAISO/ONS/AEMO-style CSV, XML, JSON, XLSX, or API endpoint with timestamped curtailed MW/MWh was exposed.

**Implementation outcome:** `src/data/vietnam.json.ts` remains a `withFallback`-wrapped typical solar profile with `latestProfile: null`. `src/data/statics.json.ts` has no Vietnam entry in this branch, so there is no static-output removal to perform.

**Fallback freshness disclosure:** `withFallback` stamps every successful snapshot with `lastSuccessAt`. If a later build serves that cache and the successful refresh is more than 24 hours old, the payload is labelled `sourceStatus: "degraded"` rather than `cached`. The 24-hour default is intentionally permissive: it avoids marking ordinary one-build upstream hiccups as stale while still surfacing multi-day outages to reviewers and dashboard readers. Individual loaders can override the threshold where a source has a slower expected cadence.

---

## v1f fallback expansion regions (used)

These regions intentionally use typical-shape fallback profiles after one-day live-access probes found no stable unauthenticated hourly curtailment endpoint. Each loader still wraps in `withFallback` and writes a last-good snapshot.

- Argentina: CAMMESA public site probed; Patagonia wind fallback, 0.5 TWh/yr, wind profile. (Superseded: the output is CAMMESA's own since 2026-06, and the loss a published volume since 2026-12-26. See "Argentina" below.)
- Uruguay: ADME/UTE probed; national wind fallback, 0.4 TWh/yr, wind profile.
- Paraguay: Itaipu/ANDE probed; Itaipu hydro spill fallback, 10 TWh/yr, near-flat hydro profile. (Superseded 2026-12-24 by half of the spill ONS measures at Itaipu; see "Brazil hydro and Itaipu" above.)
- Mexico: CENACE public reports and SENER mirror path probed; northern solar fallback, 1.2 TWh/yr, solar profile peaking UTC 19:00. (Superseded 2026-09-20: the two rows show CENACE's hourly output and say that the waste is unpublished. The hours in the file, `data/historical/mexico-generacion.csv`, are central time; until 2026-12-25 the loader read them as UTC and showed the output six hours early.)
- Japan: OCCTO/JEPX/METI probed; Kyushu solar fallback, 1.7 TWh/yr, solar profile peaking UTC 03:00.
- Vietnam: EVN/EVNEPS/NSMO/EAV/MOIT/IEA/VWEM re-probed in the 2026 section above; no accessible hourly feed found, so the existing `vietnam.json.ts` typical solar fallback remains.
- Thailand: EGAT/ERC probed; central solar fallback, 0.3 TWh/yr, solar profile peaking UTC 05:30. (Dropped 2026-12-25: no source.)
- North India: NRLDC/CEA/MERIT probed; Rajasthan/Northern Region solar fallback, 1.5 TWh/yr, solar profile peaking UTC 06:30. (Superseded; see "India" below. The May-2026 findings in the next lines are research only.)
- Rajasthan (research, 2026-05-07): RRVPNL SLDC RE curtailment PDF source confirmed at `https://sldc.rajasthan.gov.in/rrvpnl/re-curtailment` from a non-datacenter egress (times out from NZ and 403s from a Bangalore droplet). The research extractor (`scripts/research/rajasthan-curtailment-reconciliation.mjs`) parses both event-style PDFs and monthly-summary text PDFs, integrating `Relief/Curtailment (MW) × curtailment-period hours`; the Jan–May 2026 month-filter sample produced 75 event/fuel rows and 0.052327 TWh after adding 52 explicitly tagged `manual_from_scanned_pdf` rows for scanned official PDFs. The research CSV preserves `source_page` and `notes` for manual rows. February 2026, November 2025, and December 2025 remain scanned/image-only under `pdftotext`; Tesseract 5.5.2 OCR plus contact-sheet review found no obvious non-NIL curtailment pages in those reports, but they should remain OCR-reviewed rather than machine-confirmed zero until independent review. The listing inventory finds 15 unique curtailment PDFs. Dashboard remains T3-modelled; the >50× gap against the CEA × Ember anchor is tracked separately.
- Karnataka (research, 2026-05-07): KPTCL/KSLDC official `RE Curtailment Details` source confirmed at `https://kptclsldc.in/recurtail.aspx` (still public 2026-09-10). The ASP.NET TreeView postback exposes iframe paths under `RE Curtailment/<filename>.pdf`; `scripts/research/karnataka-curtailment-postback-probe.mjs` resolves and downloads six one-page official PDFs, producing `docs/research/2026-05-07-karnataka-curtailment-instruction-inventory.{md,csv}`. The PDFs are text-extractable and yield seven instruction rows, but they report percentage curtailment instructions/windows rather than curtailed MWh. A denominator search found the official `loadwindhis.aspx` historical LoadWindSolar page, but the visible archive is 2026-era and does not cover the six 2019/2021/2024 instruction windows. Dashboard remains T3-modelled.
- India CEA monthly anchors (research, 2026-05-07): CEA renewable generation PDFs expose Table 11, `RE Curtailment Data as available from SLDCs`, with state-level monthly curtailment in MU and source attribution. `scripts/research/cea-monthly-curtailment-extract.mjs` source-locks Dec 2019 and Dec 2021 into `docs/research/2026-05-07-cea-monthly-curtailment.{md,csv}`. Dec 2019 includes Andhra Pradesh `22.53 MU`, true `0` rows for Telangana/Karnataka/Rajasthan/Madhya Pradesh, and missing dash rows for Tamil Nadu/Maharashtra/Gujarat. Dec 2021 has the same table structure with blank/dash/underscore values that must remain missing, not zero. Jan 2025 was a negative control: the broad overview no longer contains the curtailment table and instead has `RE Deviation Data for ISGS`, which must not be treated as curtailment.
- Gujarat (research, 2026-05-07): `sldcguj.com` returned HTTP 403 to plain `curl`; search/model passes identify `https://sldcguj.com/EnergyAccount/Energy_Block.php` and `Energy_Block_New.php` as `Wind Energy Blocked` leads, but no table, units, or definition was captured. UI-RE/DSM PDF patterns appear to be INR deviation/settlement-charge accounts, not curtailment volume. (STATUS 2026-08-19: NordVPN Indian egress on `abed` now reaches `www.sldcguj.com` HTTP 200 past the WAF.)
- Cyprus: TSOC/EAC probed; isolated-grid solar fallback, 0.1 TWh/yr, solar profile peaking UTC 10:00. (Superseded 2026-12-25 by EAC's daily reports; see "Cyprus" below.)
- Ethiopia: EEP probed; GERD/cascade hydro-spill fallback, 5 TWh/yr, near-flat hydro profile. This estimate is speculative and derived from reservoir capacity and seasonal inflow assumptions. (Dropped 2026-12-25: no source.)

---

## v1k fallback expansion regions (used)

These 12 regions close Australia non-NEM, South/Southeast Asia, East Asia, Russia non-flare, and Middle East coverage gaps. All loaders wrap in `withFallback`; live probes are attempted by the executable loaders, while unit tests use deterministic typical-profile exports. No stable unauthenticated machine-readable hourly curtailment feed was integrated in the v1k time-box.

**Since 2026-12-25** NT & Pilbara, Indonesia, Russia, Taiwan, Saudi Arabia, UAE and Oman no longer serve the figures below, because none had a source. Malaysia shows its output only. South Korea has the power exchange's counts. See "Rows whose figure had no source" and "South Korea" below.

- Western Australia (SWIS): (Superseded: the output of its plants is read live, see "Western Australia" below.) Probed `https://data.wa.aemo.com.au/public/market-data/wem/` (404 from this environment), `https://aemo.com.au/energy-systems/electricity/wholesale-electricity-market-wem/data-wem/data-dashboard-wem` (Cloudflare 403), and `https://data.wa.aemo.com.au/` (market-data shell only). Fallback: solar-shaped SWIS profile peaking UTC 04:00, 0.4 TWh/yr, fuelShare solar 70% / wind 30%.
- NT & Pilbara: probed Horizon Power public site; Pilbara captive mining networks expose no public hourly curtailment. Fallback: solar profile peaking UTC 04:00, 0.2 TWh/yr.
- Indonesia: probed PLN public site; daily/generation materials are not an unauthenticated hourly curtailment feed. Fallback: Java-Bali solar profile peaking UTC 05:00, 0.3 TWh/yr.
- Malaysia: probed TNB/SEDA public sources; no hourly curtailment endpoint integrated. Fallback: Peninsular solar profile peaking UTC 04:00, 0.15 TWh/yr.
- South Korea (mainland): probed KPX English/EPSIS path; no mainland hourly curtailment feed integrated, with Jeju kept separate. 2026-04-24 refresh found KPX/Data Portal generation APIs but they require an approved Korea Open Data Portal `serviceKey`; direct `openapi.kpx.or.kr` calls timed out from this IP. Fallback: mainland solar profile peaking UTC 03:00, 0.5 TWh/yr.
- Russia (European grid): probed SO UES; sanctions/language/access constraints and no unauthenticated hourly hydro-spill feed. Fallback: seasonal hydro profile using Volga/western Russia NH spring-summer shares, 1 TWh/yr.
- Taiwan: probed Taipower generation-status page, data.gov.tw search, and T-REC. Taipower exposes live generation HTML, data.gov.tw exposes a portal shell, and T-REC is certificate metadata, not curtailment. Fallback: mixed offshore-wind + solar profile, 0.6 TWh/yr, fuelShare wind 67% / solar 33%.
- Jordan: probed NEPCO public site; annual/report-level curtailment references only. Fallback: mixed wind + solar profile, 0.35 TWh/yr, fuelShare wind 70% / solar 30%, calibrated to the 17% wind-curtailment headline.
- Saudi Arabia (solar): probed SEC/ECRA public path; no hourly solar curtailment endpoint integrated. This is separate from the `e-saudi` flare region. Fallback: solar profile peaking UTC 09:00, 0.3 TWh/yr.
- UAE: probed DEWA/EWEC public path; no hourly solar curtailment endpoint integrated. Fallback: solar profile peaking UTC 08:00, 0.2 TWh/yr.
- Oman: probed OPWP/Nama public path; annual-report level data only. Fallback: solar profile peaking UTC 08:00, 0.1 TWh/yr.
- Israel: probed Noga/IEC public path; no hourly solar curtailment endpoint integrated. Fallback: Negev solar profile peaking UTC 10:00, 0.15 TWh/yr.

---

## South Korea mainland live-probe refresh (2026-04-24)

_Superseded 2026-12-25 by the power exchange's own counts: see "South Korea" below. The table of addresses is kept for the output feeds._

Decision: keep fallback. KPX and EPSIS are reachable, and Korea Open Data Portal advertises KPX hourly solar/generation APIs, but the useful feeds require a free approved API key (`serviceKey`). The task explicitly forbids fabricating API keys, so no production live loader was added. Jeju remains a separate island-grid fallback.

Korea Open Data Portal API pages found:

- `https://www.data.go.kr/data/15103243/openapi.do` - KPX regional hourly solar generation. Swagger host `apis.data.go.kr/B552115/PvAmountByLocHr`, operation `getPvAmountByLocHr`; required params include `serviceKey`, `pageNo`, `numOfRows`, `dataType`, optional `tradeYmd`. This is generation, not curtailment, and needs key approval.
- `https://www.data.go.kr/data/15113384/openapi.do` - KPX fuel-by-fuel generation, system basis. Swagger host `apis.data.go.kr/B552115/PwrAmountByGen`, operation `getPwrAmountByGen`; required params include `serviceKey`, `pageNo`, `numOfRows`, `dataType`, optional `baseDate`. The portal note says this is mainland plus Jeju, so it is not directly a mainland-only curtailment feed.
- `https://www.data.go.kr/data/15142651/openapi.do` - KPX current fuel-by-fuel generation status. Service URL `https://openapi.kpx.or.kr/openapi/sumperfuel5m/getSumperfuel5m`; required `serviceKey`. This is current generation status, not curtailment.

Local endpoint probes:

| URL | HTTP | Content type | Size | Notes |
| --- | ---: | --- | ---: | --- |
| `https://www.kpx.or.kr/` | 200 | `text/html;charset=UTF-8` | 93,372 | KPX Korean homepage reachable; HTML portal only. |
| `https://www.kpx.or.kr/eng/` | 200 | `text/html;charset=UTF-8` | 26,949 | KPX English homepage reachable; links to EPSIS but no machine-readable mainland curtailment feed. |
| `http://epsis.kpx.or.kr/` | 000 | none | 0 | Port 80 connection failed from this IP. |
| `https://epsis.kpx.or.kr/` | 200 | `text/html` | 208 | Redirect shell to `/epsisnew/`. |
| `https://epsis.kpx.or.kr/epsisnew/` | 200 | `text/html;charset=UTF-8` | 44,459 | EPSIS portal shell reachable; menus expose statistics pages, not unauthenticated hourly curtailment JSON/CSV. |
| `https://epsis.kpx.or.kr/epsisnew/selectMain.do` | 200 | `text/html;charset=UTF-8` | 44,459 | Same EPSIS portal payload. |
| `https://www.keei.re.kr/` | 200 | `text/html;charset=UTF-8` | 79,675 | KEEI homepage reachable; links onward to KESIS. |
| `https://kesis.keei.re.kr/` | 200 | `text/html;charset=UTF-8` | 35,205 | KESIS statistics portal reachable; no live curtailment API found in this pass. |
| `https://kesis.keei.re.kr/portal/main/main.do` | 404 | `application/json;charset=UTF-8` | 131 | Guessed KESIS path not present. |
| `https://www.data.go.kr/` | 200 | `text/html;charset=UTF-8` | 135,498 | Korea Open Data Portal reachable. |
| `https://www.data.go.kr/data/15103243/openapi.do` | 200 | `text/html;charset=UTF-8` | 177,565 | KPX regional hourly solar generation API detail page; application flow and required `serviceKey`. |
| `https://www.data.go.kr/data/15113384/openapi.do` | 200 | `text/html;charset=UTF-8` | 179,502 | KPX fuel generation API detail page; application flow and required `serviceKey`. |
| `https://www.data.go.kr/data/15142651/openapi.do` | 200 | `text/html;charset=UTF-8` | 181,331 | KPX current fuel generation API detail page; application flow and required `serviceKey`. |
| `https://apis.data.go.kr/B552115/PvAmountByLocHr/getPvAmountByLocHr?pageNo=1&numOfRows=24&dataType=json&tradeYmd=20240401` | 401 | `text/plain; charset=utf-8` | 13 | Gateway returns `Unauthorized` without `serviceKey`. |
| `https://apis.data.go.kr/B552115/PwrAmountByGen/getPwrAmountByGen?pageNo=1&numOfRows=30&dataType=json&baseDate=20240401` | 401 | `text/plain; charset=utf-8` | 13 | Gateway returns `Unauthorized` without `serviceKey`. |
| `https://openapi.kpx.or.kr/openapiv2/PvAmountByLocHr?serviceKey=&pageNo=1&numOfRows=24&dataType=json&tradeYmd=20240401` | 000 | none | 0 | Timed out after 25 s from this IP. |
| `https://openapi.kpx.or.kr/openapiv2/PwrAmountByGen?serviceKey=&pageNo=1&numOfRows=30&dataType=json&baseDate=20240401` | 000 | none | 0 | Timed out after 25 s from this IP. |
| `https://openapi.kpx.or.kr/openapi/sumperfuel5m/getSumperfuel5m` | 000 | none | 0 | Timed out after 25 s from this IP. |
| `https://openapi.kpx.or.kr/openapi/sukub5mMaxDatetime/getSukub5mMaxDatetime` | 000 | none | 0 | Timed out after 25 s from this IP. |
| `https://openapi.kpx.or.kr/sukub.do` | 000 | none | 0 | Timed out after 25 s from this IP. |
| `https://www.komipo.co.kr/` | 200 | `text/html; charset=UTF-8` | 199 | KOMIPO redirect shell; no curtailment endpoint identified. |
| `https://www.khnp.co.kr/` | 200 | `text/html; charset=utf-8` | 321 | KHNP redirect shell; no curtailment endpoint identified. |
| `https://www.kosep.co.kr/` | 000 | none | 0 | DNS resolution failed. |
| `https://kosep.co.kr/` | 000 | none | 0 | TLS certificate name mismatch. |
| `https://www.koenergy.kr/` | 200 | `text/html;charset=UTF-8` | 247 | Korea South-East Power redirect shell; no curtailment endpoint identified. |
| `https://www.iea.org/countries/korea` | 403 | `text/html; charset=UTF-8` | 5,404 | Cloudflare challenge from this IP; country data is not a live curtailment feed. |

The existing South Korea mainland loader remains a conservative typical solar profile at 0.5 TWh/yr, peaking UTC 03:00 and excluding Jeju.

---

## Ontario — IESO's output by plant (used), and no count of the loss

**Used for:** `ontario-wind` and `ontario-solar`, by `src/data/ontario-output.json.ts`.

**Feed used:** `https://reports-public.ieso.ca/public/GenOutputCapability/PUB_GenOutputCapability*.xml`

- **What it has:** a file for each day, renewed every hour, with the hourly output, forecast and available capacity of every plant of 20 MW or more.
- **Method:** the output of all plants with `FuelType` `WIND`, and of all with `SOLAR`, over 30 days. The rows count no waste.
- **Until 2026-12-26** they counted 4% of the wind and 2% of the solar as lost, 63 GWh together in the 30 days to 25 December 2026. No document has these
  shares.
- **What is published:** the [Macdonald-Laurier Institute](https://macdonaldlaurier.ca/wp-content/uploads/2024/09/20240724_Wind-power-Sepulveda_PAPER-v13-FINAL.pdf)
  has 1.3 TWh of wind cut a year, the average of 2020 to 2023 (pp. 24 and 25), a tenth of the output. It is the IESO's forecasts less the output.
  It would be too high for today, because the surplus behind it has shrunk: the water that Ontario Power Generation spilled for the same reason came to 2,191 GWh a
  year in 2020 to 2023, 350 in 2024 and 751 in 2025 (see "Ontario's hydro" below). So it is in the note of the wind row and not in the total.
- **Why this feed does not show the cuts:** its forecast for a plant follows the output by an hour. In the 30 days to 25 December 2026 the forecasts added
  up to 0.8% less than the output, so forecast less output is not a loss. IESO itself adds the lost energy back only for plants that it knows were cut
  ([Reliability Outlook Methodology](https://ieso.ca/-/media/Files/IESO/Document-Library/planning-forecasts/reliability-outlook/ReliabilityOutlookMethodology2025Dec.pdf), 4.5.3).
- **Idea for a count:** plant by plant, the forecast less the output only where a plant falls far short of its forecast within the hour. The dated files go back
  about three months.
- **Read in December 2026, without a volume for 2024 or later:** the yearly [State of the Market reports](https://oeb.ca/node/521) of the Market Surveillance Panel
  for 2022 to 2025, the IESO's year-end data for 2025, and the Auditor General's reports of 2022 and 2024 on the sector.
- **Clock:** hour 1 is 00:00 to 01:00 Eastern Standard Time, all year ([gridstatus](https://opensource.gridstatus.io/en/v0.29.1/_modules/gridstatus/ieso.html) documents this for the IESO's reports). Until 2026-12-24 the hours were read as UTC.

---

## Western Australia — AEMO's output by plant (used), and no count of the loss

**Used for:** `wa-swis-wind` and `wa-swis-solar`, by `src/data/wa-swis-output.json.ts`.

- **Feed:** a zip for each day, a day or two later, with the energy of every plant in five-minute steps,
  `https://data.wa.aemo.com.au/public/market-data/wemde/facilityScada/previous/`. Wind farms have a code that ends in `WF` and a number, and solar farms one that ends in
  `PV` and a number. Merredin's (`NAMKKN_MERR_SG1`) is the exception.
- **Method:** the output over 30 days. The rows count no waste.
- **Until 2026-12-26** they counted 8% of the output as lost, 34 GWh in the 30 days to 23 December 2026. That share was credited to a figure of AEMO's for 2024, about
  0.4 TWh lost, and no document with that figure was found.
- **There are cuts.** AEMO says that wind made 22 MW more in the second quarter of 2025 than a year before "mainly due to less curtailment"
  ([WA Electricity Consultative Forum, 7 August 2025](https://www.aemo.com.au/-/media/files/stakeholder_consultation/working_groups/wa_meetings/waecf/2025/waecf-meeting-papers-7-august-2025.pdf), slide 31).
  It gives no volume.
- **Read in December 2026, without a volume:** sections 1 and 2 of AEMO's 2026 WEM Electricity Statement of Opportunities, the WEM Operation Effectiveness Report 2025,
  five papers of the Market Advisory Committee from February to December 2026, those of the Electricity Consultative Forum of August and November 2025, and the slides of five
  [Real-Time Market Insights Forums](https://www.aemo.com.au/consultations/industry-forums-and-working-groups/list-of-industry-forums-and-working-groups/real-time-market-insights-forum)
  from April 2025 to August 2026.
- **Not read:** the part on Western Australia at the end of AEMO's Quarterly Energy Dynamics, which our reader cut off.
- **Idea for a count:** AEMO's dispatch files, in the folders beside the feed above, have the limits on each plant.

---

## Alberta — the Market Surveillance Administrator's quarterly volumes (used)

**Used for:** `alberta-wind` and `alberta-solar`, from `PUBLISHED` in `src/data/published-volumes.json.ts`.

Alberta's market regulator counts "constrained intermittent generation" in its Wholesale Market Report: wind and solar output that the
system operator (AESO) limited because the grid could not carry it. There is no feed, so the volumes are typed in.

| Quarter | Wind, GWh | Solar, GWh | Report |
|---|---:|---:|---|
| Q4 2025 | 715.4* | 13.6* | [pp. 59, 62 and 64](https://www.albertamsa.ca/assets/Documents/Wholesale-Market-Report-Q4-2025.pdf) |
| Q1 2026 | 558.7 | 3.3 | [pp. 39 to 45](https://www.albertamsa.ca/assets/Documents/Wholesale-Market-Report-Q1-2026.pdf) |
| Q2 2026 | 604.9 | 37.1 | [pp. 50 to 57](https://www.albertamsa.ca/assets/Documents/Wholesale-Market-Report-Q2-2026.pdf) |
| Q3 2026 | 233.5 | 9.5 | [pp. 48 to 55](https://www.albertamsa.ca/assets/Documents/Wholesale-Market-Report-Q3-2026.pdf) |

*The report gives the total, 729 GWh, and the six solar plants that lost the most, which were 76% of all solar. Wind has the rest.

- **Earlier:** 508 GWh in 2024, and 161, 310 and 269 GWh in the first three quarters of 2025, so 1,468 GWh in that year.
- **Cross-checks for 2025:** 1,277 GWh by [AESO](https://www.aeso.ca/assets/Annual-Market-Stats-2025.pdf), and over 1,400 GWh, 8% of what could have been
  produced, by the [Pembina Institute](https://www.pembina.org/sites/default/files/2026-05/Lost_In_Transmission_May_2026.pdf).
- **To update:** when a report is out, its quarter takes the place of the same quarter a year older in `PUBLISHED`.

**Replaced on 2026-12-25.** AESO's current supply and demand page (`http://ets.aeso.ca/ets_web/ip/Market/Reports/CSDReportServlet`). The loader
took the output at the moment of the build, repeated it over 30 days and multiplied it by an assumed 5%. The page has no curtailment.

---

## Ireland and Northern Ireland: EirGrid and SONI's dispatch-down workbook (used)

**Feed used:** EirGrid and SONI's half-hourly dispatch-down workbook (`DD-HH-<year>-V<n>.xlsx`), linked from [EirGrid's report page](https://www.eirgrid.ie/grid/system-and-renewable-data-reports).

- A row for each half hour, unit type (`UT_TYPE`: wind or solar) and jurisdiction (`JURISDICTION`: Ireland or Northern Ireland). The loader adds up the dispatch-down in MWh, which covers curtailment (limits of the whole system) and constraints (limits of the grid), and fails on a unit type or jurisdiction it does not know.
- A month is added two to three weeks after it ends, so the newest hour is two to eight weeks old. The loader serves the newest 30 days.
- The workbook has small solar volumes after dark while wind is being cut: up to 2 MW in Northern Ireland, about half of its solar volume in November 2026. It does not say what they are. No panel can lose output then, so half hours in which the sun is down all over the island count as zero for solar, and the row's note gives the share left out.

**Changed on 2026-12-25.** Until then the loader added up all rows, divided them 58/42 between the jurisdictions and added 3% for solar. The workbook has both splits.

---

## Peru COES generation (used)

**Feed used:** `https://www.coes.org.pe/Portal/portalinformacion/Generacion`, by `src/data/peru-output.json.ts`

- Auth: none. One POST for each of the 30 days, with `fechaInicial` and `fechaFinal` as dd/mm/yyyy.
- Each answer has every company's output of the day by fuel, in MWh (`GraficoPorEmpresa`), and the country's output by fuel and half hour, in MW (`GraficoTipoCombustible`). A half hour is named by its end, in Lima's time (UTC-5).
- **Waste: unpublished.** COES decides on claims for energy that a plant could not feed in (*energía dejada de inyectar*). Two were found: 71.63 MWh at Repartición, granted in February 2026, and 3.904 at Majes, in November 2025. No total was found. In April 2026 the president of COES said that cuts can happen in single places, for lack of lines, and are not a problem of the whole system ([Energiminas](https://energiminas.com/2026/04/17/peru-enfrentara-vertimiento-localizado-si-no-se-acelera-inversion-en-transmision/)). A survey of Latin America from 24 December 2026 has volumes for Brazil, Chile, the Dominican Republic and Argentina, and none for Peru ([Energía Estratégica](https://www.energiaestrategica.com/es/notes/el-mapa-del-curtailment-en-latam-brasil-22-dominicana-14-y-chile-preve-77-menos-en-diciembre)).
- Until 2026-12-25 the rows were output × 2%, worked out from "about 0.8 TWh a year" without a document. That gave 65 GWh in the 30 days to 24 December 2026, 55 of them hydro.
- **15 rows from one feed:** the country's hydro, wind and solar, and twelve wind and solar plants. A plant is the output of its company, and the country's wind and solar rows are what the companies of those plants leave.
- Two companies also run a plant without a row, and are divided by capacity. Energía Eólica S.A. has Cupisnique (83.2 MW) and [Talara (30.9)](https://www.contourglobal.com/location/peru/). Orygen has [Rubí and Clemesí (260 MW)](https://energiminas.com/2024/10/01/minem-y-orygen-inauguran-central-solar-clemesi-que-evitara-emision-de-135000-toneladas-de-co2-al-ano) and [Wayra Solar (94.2)](https://energiminas.com/2026/12/01/orygen-pone-en-marcha-primer-complejo-hibrido-de-energia-eolica-y-solar-a-gran-escala-del-peru/), which has fed in since August 2026. Rubí and Clemesí share theirs 57 to 43, as in June and July 2026.
- To find the next such plant, compare the GWh by company in the build log with what its plants can make: in December 2026 Orygen's solar stood out at 50% of 260 MW, where [San Martín (252.4 MW)](https://elperuano.pe/noticia/275380-generacion-solar-en-peru-alcanza-748-mw-con-17-centrales-en-operacion) ran at 38%. Engie, with [Intipampa (91.7 MW)](https://energiminas.com/2026/10/26/ampliacion-de-intipampa-51-mw-adicionales-y-capacidad-instalada-elevada-a-91-7-mw/), is building [Hanaqpampa (140.8 MW)](https://energiminas.com/2026/06/23/engie-energia-peru-inicio-construccion-de-central-solar-hanaqpampa/) for early 2028. When COES lists no output under a company's name for three days, its rows and the country's row of that fuel keep their last good record. If the name has changed, add the new one to `PLANTS` and leave the old one in for 30 days.
- **Hours.** Wind plants follow the country's wind. Solar follows the metered hours of the seven plants from 24 June to 31 July 2026 (`data/historical/peru-coes-per-plant.csv`). The series named `SOLAR` cannot be used for that: on 23 March 2026 it came to 1,824 MWh, and `BAGAZO` to 7,243, which is what the solar companies add up to.
- **The twelve plants read that file until 2026-12-25.** A server at home fetched it from COES's metering page, which refuses cloud networks, and stopped on 1 August 2026 ([#692](https://github.com/honeybeesquad/every-last-joule-dashboard/issues/692)). Its hours are averages over a plant's units, so six of the plants showed a half or a quarter of what they made in an hour. `scripts/relay/peru-coes-fetch.py` and the daily pull are still there, but no row reads the file now.

---

## Uruguay ADME restriction workbook (used)

**Feed used:** `https://www.adme.com.uy/panelControl/ro_excel.php`

- Auth: none; public control-panel workbook.
- Cadence: month-complete DTE/control-panel publication, with latest available month advertised in `controlpanel.php`.
- **Used for:** `uruguay` (wind) and `uruguay-solar`, by `src/data/uruguay.json.ts`.
- Window: loader fetches the latest complete month and emits the latest 30 complete days from the workbook.
- Method: parse the hourly "Restricciones Operativas" XLSX, match renewable plant columns against `info_consignas.php` plus a fallback renewable plant registry, and sum hourly MWh directly.
- **Wind and solar** have a row each since 2026-12-27. The solar farms are the ones that ADME names in its [forecast for 2025](https://adme.com.uy/db-docs/Docs_secciones/nid_1594/Complemento_informe_PES_nov24_2025_.pdf)
  (tables 1 and 2), and Kahirós, whose "PF" in the workbook is short for *parque fotovoltaico*. In September 2026 they lost 0.5 GWh of the 13.2. The workbook bears the list out:
  these plants lost energy by day only, and every wind farm that lost any also lost some at night. In the energy balance for 2024, below, 3.6% was solar. A new plant counts as solar
  when its name has PF, FV or Solar in it, and else as wind.
- **Hours:** a row of the workbook has the end of its hour, from 01:00 on the first of a month to 00:00 on the first of the next. Until 2026-12-27 the site took it for the start, so every
  hour was one late.
- **Age:** ADME fills in a month about six weeks after its end: October 2026 came about 13 December. Until then the workbook of that month is all zeros. Every month known so far had
  a loss (2025 in the monitor below, June to October 2026 in the workbook), so the loader takes a month without one for a month that is not out, and goes back to the one before. The
  rows are `degraded` when the newest hour is more than 90 days old. Until 2026-12-27 they were `live` at any age.
- Calibration rationale: no rate calibration is applied; ADME workbook values are already hourly MWh of energy not supplied from operating restrictions.
- What it holds: ADME's annual reports ([2025](https://adme.com.uy/db-docs/Docs_secciones/nid_526/Informe_Anual2025_ADME_2026.pdf), annex II, pp. 25 and 26, and [2021](https://adme.com.uy/db-docs/Docs_secciones/nid_526/Informe_Anual_2021.pdf), p. 26) call it wind and solar energy not supplied because of operational restrictions.
- Cross-check: the Catholic University's monthly monitor has ADME's figure for each month of 2025, in GWh: [January 36.5](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/5276/Monitor-Enero-2025.pdf), [February 8.4](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/5919/Monitor-Febrero-2025.pdf), [March 3.3](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/5920/Monitor-Marzo-2025.pdf), [April 16.4](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/5918/Monitor-Abril-2025.pdf), [May 42.3](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/6059/Monitor-Mayo-2025.pdf), [June 18.7](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/6058/Monitor-Junio-2025.pdf), [July 5.3](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/6670/Monitor-Julio-2025.pdf), [August 4.8](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/6669/Monitor-Agosto-2025.pdf), [September 23.0](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/6671/Monitor-Setiembre-2025.pdf), [October 12.4](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/7085/Monitor-Octubre-2025.pdf), [November 76.7](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/7084/Monitor-Noviembre-2025.pdf), [December 19.5](https://www.ucu.edu.uy/Institucionales/MONITOR-MENSUAL-DEL-SECTOR-ELECTRICO-uc1481/7083/Monitor-Diciembre-2025.pdf). That is 267 GWh. It defines the figure as what the plants could have made, but did not because the dispatch centre asked.
- **Our own sums are too low:** 0.407 TWh for 2024 and 0.204 for 2025 (`docs/research/2026-05-08-uruguay-adme-annual-floor.md`). Until 2026-11-21 the code turned "Peralta" into "ralta" and never found those plants, and its list lacked Juan Pablo Terra. They have to be made again, from a network that reaches adme.com.uy. The restrictions by wind farm on p. 30 of [UTE's report for 2025](https://portal.ute.com.uy/sites/default/files/memorias/Memoria%20anual%202025_0.pdf) are a check: 13.1 GWh at Juan Pablo Terra, 18.1 at Pampa, 12.1 at Arias, 10.8 at Valentines and 7.6 at Artilleros.
- Uruguay's [energy balance](https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/anuario-estadistico-nacional-2025-vol-102/45-energia/4513-balance) has 0.49 TWh of wind and solar that were not used in 2024. Until 2026-12-25 this line had ~0.108 and ~0.0055 TWh, which nothing in the repository reproduces.
- Quirk: source is measured TSO data but monthly-fresh, not real-time; if the workbook or plant matching fails, `withFallback` serves the last-good snapshot.

---

## South Africa — Eskom's hourly output × NTCSA's excess energy (used)

**Used for:** `south-africa-wind` and `south-africa-solar`, by `src/data/eskom.json.ts`.

- **Output:** the file `Total_Hourly_Generation.csv` behind Eskom's
  [renewables page](https://www.eskom.co.za/dataportal/renewables-performance/total-hourly-renewable-generation/): hourly MW of wind, PV and CSP. Its path
  has the month in it, so the loader reads the link from the page and also tries the last months' paths. It is filled with zeros up to the end
  of the month. It disappears for hours now and then: it answered 404 on 22 December 2026, and again from the afternoon
  of 24 December (UTC) into the next day. It seems to be renewed on working days only: on Sunday 13 December it was 4.0 days old. Since 2026-12-27 the rows are
  `degraded` when its newest hour is more than six days old. The committed copy (`data/snapshots/last-good/eskom.json`) has the output that the live site read
  on 24 December, up to the 22nd, with the rate below in place of the old one. Since 2026-12-27 the rows show it beside the loss.
- **After dark:** 3% of the solar output comes after 19:00 solar time, from the solar thermal plants with stored heat. The daylight rule for solar
  leaves this row alone (since 2026-12-27), so the loss is 18.7% of the output in every hour.
- **Rate, 18.7%:** the grid company (NTCSA) counts "excess energy", renewable energy that the system could not absorb: 2,580 GWh from January to
  September 2026 ([Medium-Term System Adequacy Outlook 2027-2036](https://www.ntcsa.co.za/wp-content/uploads/2026/10/Medium-Term-System-Adequacy-Outlook-2027-2036.pdf), pp. 18 and 66).
  The loader divides it by nine twelfths of the 18,405 GWh that wind (11,624) and solar (6,781) produced in Eskom's year to March 2026
  ([performance report](https://www.eskom.co.za/wp-content/uploads/2026/09/Eskom-performance-report-2026.pdf), p. 8). The record of what this site
  served has about 13.4 TWh of output for the same nine months, which would make it 19%.
- **It grows fast:** 307 GWh in 2024 and 403 GWh from January to September 2025
  ([outlook 2026-2030](https://www.ntcsa.co.za/wp-content/uploads/2025/10/Medium-Term-System-Adequacy-Outlook-2026-2030.pdf), p. 41). NTCSA put the energy cut in
  April 2026 at [almost nine times](https://www.citizen.co.za/business/ntcsa-is-paying-more-to-buy-nothing/) that of April 2025, and Investec has the first half of 2026 at
  [about ten times](https://www.investec.com/en_za/focus/economy/curtailment-signals-grid-evolution-in-sa-energy-market.html) the year before.
- **To update:** with every outlook, once a year in October.

**Replaced on 2026-12-25.** A rate of 12%, which cited 4,363 GWh of curtailment in 2024 from the outlook of October 2025. That outlook does not contain the figure.

---

## Chile Atacama / Coordinador Electrico Nacional (v1 daily PDF + XLSX path used)

**Intended:** native Chile renewable-reduction or vertimiento data from Coordinador Electrico Nacional.

**v0.5 B2 hard-unlock attempt:** Playwright headless Chromium can load the public `reportes-y-estadisticas` landing page from this environment after waiting for the Cloudflare check. That page exposes relevant leads including `Reducciones de Generación Renovable`, `Generación de Energía`, `Histórico Generación Horaria por Central`, and `Vertimientos`.

**v1 unlock:** the Cloudflare-gated listing pages remain hostile to plain fetch, but direct WordPress XLSX upload URLs are reachable. The loader now tries predictable monthly upload paths such as `https://www.coordinador.cl/wp-content/uploads/2026/03/Reducciones-de-Energia-Eolica-Solar-Hidro-en-el-SEN_Febrero-26-PE-PFV_Publicar.xlsx`.

- Direct XLSX probe: February 2026 workbook returned HTTP 200 with `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- Parser: unzip XLSX with the system `unzip`, parse `xl/workbook.xml`, shared strings, and `Resumen-DiarioHorario-Solar`; sum PFV plant rows across hourly MWh columns.
- Local result on 2026-04-23: 350 hourly points, `0.42905233735574794` TWh in the workbook month, peak hourly average `1.6409249376527262` GW, latest point `2026-02-28T22:00:00.000Z`.
- Other Chile paths checked: `energiaabierta.cl` did not connect locally; `infotecnica.coordinador.cl` returned HTTP 200; `api.coordinador.cl` and `sic.coordinadorelectrico.cl` did not resolve; `datos.gob.cl` returned HTTP 200; `generadoras.cl` redirected to `generadoras.cl`.

**2026-04-24 source refresh:**

- CEN `reportes-y-estadisticas`: documents the public report/product map. Relevant operational products include Generación de Energía (hourly, by technology and by plant), Histórico Generación Horaria por Central, Histórico Embalses/Vertimientos, Informe Diario de Novedades del CDC, and Reportes Mensuales.
- CEN `Reducciones de Generación Renovable`: still describes the reduction workbook series as a **registro mensual** of ERV reductions during real-time operation. Probing likely March 2026 direct XLSX names in the April 2026 upload directory returned 404 on 2026-04-24, while the February 2026 workbook remained reachable, so the XLSX cadence has not improved to daily/weekly.
- CEN developer portal: `https://portal.api.coordinador.cl/documentacion?service=sipubv2` exposes the SIP Swagger spec (`/swagger/spec/sip.json`, service endpoint `https://sipub.api.coordinador.cl`). It documents hourly real generation endpoints such as `/generacion-real/v3/findByDate`, but the security scheme requires `user_key` and says to request it through mesa de ayuda. Unauthenticated calls return `403 Authentication parameters missing`.
- CEN developer portal: `https://portal.api.coordinador.cl/documentacion?service=operaciones` exposes the Operación Swagger spec (`/swagger/spec/operaciones.json`, service endpoint `https://operacion.api.coordinador.cl`). It documents `/reduccion/v1/generacion` ("Obtener reducción generacion del sistema Neomante"), but the same `user_key` security applies; unauthenticated calls return `403 Authentication parameters missing`. This is the best candidate for a future direct API upgrade once a key is explicitly provisioned.
- CEN Informe de Novedades CDC: daily `Resumen Ejecutivo de Operación DD-MM-YYYY V1` PDFs are public and direct WordPress PDF URLs are reachable. On 2026-04-24, direct probes found `Resumen-Ejecutivo-de-Operacion-22-04-2026-V1.pdf` HTTP 200 while 23/24 April were not yet published. These PDFs include daily real/programmed generation plus "Reducción Energía Eólica y Solar durante la Operación en Tiempo Real (OTR)" with daily solar MWh and accumulated annual GWh.
- Implementation decision: use daily Resumen Ejecutivo solar-reduction MWh as the primary recent-volume source, apportioned across the 24 UTC hours using the measured hourly shape from the monthly XLSX. This reduces freshness from monthly to daily without replacing CEN-measured curtailment with a typical shape. If the daily PDF path or its text extraction fails, the loader returns the monthly XLSX result. If both live paths fail, `withFallback` serves the last-good snapshot.
- 2026-11-22: text extraction moved from poppler `pdftotext` (absent from Vercel's build image, so production had always fallen back to the monthly XLSX) to pdf.js in `src/lib/pdf-text.ts`. On 33 daily reports (18 Oct to 20 Nov 2026) the parsed solar reduction matched `pdftotext -layout` on every one.
- 2026-12-25: `chile-wind` reads the wind row (`Eólica`) of the same daily summaries, spread over the day in the proportions of the workbook's wind sheet. Until then it averaged each hour of the workbook over the days that had a cut in that hour. Both regions add up the newest 30 summaries that can be read, at least 28; the floor used to be 7. With fewer, the last workbook's own hours stand in and read `degraded`.
- 2026-12-27: the hours go by Chile's own clock (`America/Santiago`). Until then all of April and the first days of September had summer time, so their hours were an hour early. The volumes were right.
- Ember / OWID / IEA cross-checks: Ember and OWID publish annual or monthly Chile electricity-generation datasets rather than public daily/hourly Chile curtailment. IEA's VRE curtailment chart cites CEN's `Reducciones de energía eólica y solar en el SEN` workbooks and includes 2025 partial-year points, useful as annual cross-check only. These are not better primary feeds for the dashboard.

---

## ENTSO-E calibrated-rate audit (2026-04-24)

**Feed used:** ENTSO-E Transparency API actual generation per type (`documentType=A75`, `processType=A16`) in `src/data/entsoe.json.ts`.

**Audit outcome:** rate constants are now documented in `docs/methodology/entsoe-rates.md`.

- Germany was split into onshore wind (`B19`) and offshore wind (`B18`) using BNetzA 2024 curtailment figures and BNetzA/SMARD 2024 generation denominators. The old single wind rate was a blended proxy and is no longer used.
- Netherlands offshore wind was reduced to the 4.9% aggregate 2024 wind+solar curtailment rate reported by IEEFA; onshore wind and solar were already within the 1 percentage-point no-churn band.
- Poland wind and solar rates were recalculated from URE's 2024 redispatch report and Ember's 2024 generation denominators.
- Greece wind and solar rates were recalculated from HAEE/IPTO's official 2024 RES curtailment total and Ember's 2024 wind+solar generation denominator.
- No public 2023/2024 curtailed-energy totals were found for Portugal, Finland, Romania, Italy's ENTSO-E bidding-zone split, Sweden, Hungary, Bulgaria, or Lithuania/Baltics. Spain has IEA/REE evidence but no exact open annual value extracted in this pass.

**Upgrade path:** none through ENTSO-E. The A77 product that was named here holds outages of plants, not curtailed output (checked on 2026-06-24, see
`docs/methodology/entsoe-rates.md`).

**Since then:** Germany and Poland use their operators' volumes, and since 2026-12-25 most of the other rates are replaced by a published figure or gone:
see "ENTSO-E regional expansion" above.

---

## South Korea mainland — 2026-08-20 Ember-anchored revision

_Superseded 2026-12-25 by the power exchange's own counts, which are about a nineteenth of the solar figure here: see "South Korea" below._

The 2026-04-24 session left the mainland loader on a conservative typical solar profile at 0.5 TWh/yr (solar) / 0.05 TWh/yr (wind), citing "IEA Korea 2024" without an explicit rate. On 2026-08-20 this was replaced with a two-source-cited computation (`src/data/south-korea.json.ts`):

- **Generation**: Ember / Our World in Data, South Korea, 2025 — wind 3.64 TWh, solar 37.80 TWh.
- **Rate**: published 2024 curtailment — 4.1% wind / 3.2% PV in major (mainland) power systems (MDPI 2024, citing IEA; "curtailed wind and PV increased ~55% in 2024"). Jeju excluded.

Resulting curtailed energy: **solar 1.21 TWh/yr**, **wind 0.149 TWh/yr**. This is consistent with the repo's own prior rate narrative ("~5% solar / ~2% wind curtailment, IEA/KPX") — the old 0.5/0.05 TWh anchor was inconsistent with that stated rate. Tier unchanged: `estimated` / T3-modelled / cached / modelled-fallback. The KPX/data.go.kr live feed remains blocked on a Korean-identity `serviceKey` (not obtainable; documented, not wired). See PR #829.

---

## Cyprus — EAC's daily curtailment reports (used)

**Used for:** `cyprus`, by `src/data/cyprus-curtailment.json.ts`.

The distribution system operator (EAC) publishes a PDF for every month in the first two weeks of the next, on its
[page for curtailments](https://www.eac.com.cy/EL/RegulatedActivities/Distribution/DistributionSystemOperation/Pages/res-e_curtailments.aspx). Each day with a cut has a block with the hours of the cut
and the energy that the plants lost: the output expected of them less what their meters showed, in 15-minute steps
([method](https://www.eac.com.cy/app/uploads/2026/05/Annex_A_Curtailment_Calculation_Methodology.pdf)). It covers the plants on the distribution grid, mostly solar.
Beside it stand the rooftop systems that the operator switched off by remote control, with hours of their own and its estimate of their energy.

- **Reading a block.** The labels wrap around their values in the PDF's text, so the loader finds the lost energy by the percentage that the block
  prints. The printed percentage is up to 0.14 points off the amounts. The hours come from the title of the day's chart. The times beside
  "Αποκοπής" are those of the rooftop systems, and "RIPPLE" and "IoT" are the two ways to switch them off. A block with an amount that none of
  these labels explains stops the loader.
- **Check:** for the metered plants January to May 2026 add up to 163.8 GWh, and
  [CyprusGrid](https://cybermediacreations.com/cyprus-curtails-65-of-solar-generation-in-january-may-2026/) has about 162.
- **Rooftop systems** (added on 2026-12-26): 14.5 GWh in May 2026 beside 49.4 GWh of the plants, and 7.6 beside 26.9 in November. That they come on top
  shows in the output that a report expects of the plants, which is that of some 450 MW of solar parks. The size agrees with two other figures for
  2025. The transmission operator has [395 GWh](https://en.sigmalive.com/imported-oil-and-grid-limits-drive-energy-crisis/) for all of Cyprus, which leaves 79 after the plants' 307 and the 9.5 of the wind farms on its grid.
  [CyprusGrid](https://www.energymag.gr/energeia/ape/116215_oi-perikopes-stis-kypriakes-ape-xeperasan-kai-tin-ellada-o-prokopioy-cyprusgrid) says that household systems lost 10% of their output. No document says how the operator makes the estimate.
- **2025:** 356 daily reports add up to 306.9 GWh. An industry estimate in the [Cyprus Mail](https://cyprus-mail.com/2026/03/19/why-cyprus-wastes-nearly-half-its-solar-energy-and-what-battery-storage-could-fix) has 306.
- **Months of 2026, GWh, without the rooftop systems:** January 14.1, February 24.4, March 35.0, April 40.9, May 49.4, June 40.1, July 25.7, August 23.5, September 30.0, October 34.9,
  November 26.9: 345 in all. Every day from June to September has a cut. June's report says that its figures can be incomplete, because the operator was
  changing its system.
- **Access.** `pilot.eac.com.cy`, where the reports were until December 2026, now redirects to `www.eac.com.cy`. Vercel's build machines can read it.

**`tsoc.org.cy` does not help.** The transmission operator's site answers 403 to every client that is not a browser, from two unrelated
addresses. Its table (`#production_graph_data`, 15 minutes) has only the current day, wind output and an estimate of rooftop solar, and no curtailment.

**Replaced on 2026-12-25.** ENTSO-E's solar output for Cyprus, scaled to an assumed 0.15 TWh a year. That feed is broken now and then: in February, April
and July 2026 about 95% of its intervals read near zero.

---

## Brazil ONS — 2026-09-10 alignment to ONS's frustrated-generation definition

The ONS constrained-off open-data bucket publishes a data dictionary next to the CSVs
(`DicionarioDados_RestricaoContrainedoff_UsiEolicas.json` / `…UsiFotovoltaica.json`). Two definitions in
it settle how the loader should compute curtailment:

- `val_geracaonaorealizadaapurada` (GNRa): *"estimativa de geração frustrada … diferença entre a geração de
  referência e a geração verificada (se menor que zero, GNRa = 0), nos períodos em que houve limitação de
  geração"* — i.e. `max(0, val_geracaoreferencia − val_geracao)` on half-hours where `val_geracaolimitada`
  is non-null. The column itself appears in files from 2026.
- `val_geracaoreferenciafinal`: *"calculado apenas para os patamares em que houve restrição por
  indisponibilidade externa (REL) … para fins de … cálculo dos ESS por constrained-off"* — a CCEE
  settlement input that exists only for one restriction reason.

`src/data/brazil-ne.json.ts` now uses GNRa directly when the column is present and recomputes it from the
definition otherwise. Verified on the 2026-08 wind and solar files: 119,581 and 40,772 GNRa-populated
half-hours, mean absolute difference between the recomputation and ONS's column **0 MW**. The previous
`max(0, referencia − limitada)` formula (2026-05-17, eabf8e5) is ~4% low on the same files (3.869 vs 4.022
TWh wind; 1.546 vs 1.595 solar) because the cap binds within 1 MW in only 37–42% of limited half-hours.

Calendar-2025 across all 24 monthly files, as they were on 2026-09-10 (`scripts/research/brazil-ons-calendar-year.mjs 2025`): **37.2 TWh**
(wind 26.2, solar 11.0); by reason ENE 20.0 / CNF 12.4 / REL 4.8; under the old formula 35.4. Public
reporting puts 2025 curtailment above 20% of wind+solar generation, consistent with this magnitude. The
per-region `sourceNote` now carries the 30-day reason split.

A May-2026 research branch (`codex/global-source-elevation-sweep`) had changed this loader to
`val_geracaoreferenciafinal − val_geracao`; that column exists only for REL half-hours, so the formula
captures ~13% of curtailment (3.8 TWh for 2025). It was never merged — see
`docs/research/2026-09-09-wip-triage.md`.

**2026-12-25, window and average.** The files have a row for every plant in every half hour, with or without a
limit, and are complete to about a day ago. The loader now takes the 30 days up to the newest half hour in the
files, and counts a half hour without a limit as zero. Before, the 30 days ended at the time of the build, so
one or two of them were empty, and each hour's average was an average over the half hours with a limit, 1.4
times too high for the country. The same rows give the plants' output, so each state can show the share it lost.

**2026-12-26, ONS has rewritten its files.** All of them, back to October 2021, are dated 2026-12-23, and version 1.6 of the
dictionary is of 2026-12-18. Every file now has GNRa, and a second figure beside it, `val_geracaonaorealizadaapuradafinal`: what goes
to CCEE for the settlement, cut to the declared availability and with a tolerance. For a group of plants the reference is the sum of
those with valid wind (or sun) and availability data, and the others count as zero.

- **Older months are lower than they were.** 2025 comes to **28.5 TWh** (wind 22.5, solar 6.0) where the same files had 37.2 in September. August
  2026 has 3.41 TWh of wind and 1.02 of solar where it had 4.02 and 1.60.
- **How much is missing** shows in the half hours without a limit, where the reference should be about what the plants made. For 2025 it covers 89% of
  the wind and 62% of the solar output, for January to September 2026 96% and 72%, and since October 2026 106% and 97%.
- **The 30 days on the site** are of the last kind. But from 22 to 24 December it was 92% and about 80%, so the new rule may have reached the
  current month too. If it has, Brazil's rows will come out too low.
- **It will change again.** ONS is calculating September 2023 to 10 February 2025 anew and publishes the result by March 2027
  ([Madrona](https://madronaadvogados.com.br/publicacoes/conhecimento-em-foco/ons-inicia-recebimento-de-dados-para-recalculo-da-apuracao-de-constrained-off-de-usinas-eolicas-e-fotovoltaicas/)).

**2026-12-30, the final figure counts.** By the owner's decision the site, the yearly tables and the hourly file take that second figure (GNRaf), in place of GNRa.

- **What it is.** `max(0, val_geracaoreferenciafinal − val_geracao)`. The final reference is at most what the plant declared available. If the plant ran below its limit by more than 5% or 5 MW,
  whichever is smaller, then the half hour counts as zero until July 2025. Since 1 August 2025 it counts the loss down to the limit. The dictionary names the two adjustments without these numbers,
  which are from [Cenário Energia](https://cenarioenergia.com.br/2025/08/18/serena-energia-preve-aumento-de-15-em-ressarcimentos-apos-mudanca-de-criterio-do-ons/).
  With them the other columns give ONS's figure to within 2 kW in 99.9% of the half hours of 2025.
- **How much lower it is.** 2025 comes to **23.5 TWh** (wind 18.4, solar 5.2) where GNRa has 28.5. The 30 days to 28 December 2026 come to 2.71 TWh where GNRa has 3.06.
- **What is weak about it.** Many plants declare less than they have, so a part of what it leaves out was really lost. The evidence is in
  [the page on Brazil](validation/brazil-ons-annual-floor-2025.md).
- **Where it is blank.** In half hours with a limit and no loss, and in 61 half hours of one solar plant in Rio Grande do Norte in August 2024 that did have one. There GNRa stands in, and the
  region's note says what share of the 30 days that is.
- **Reasons with a line break.** In the wind file of November 2026, 241 rows have a line break inside the quoted reason, and the loader read each as two broken rows. It puts them together now.

## Global source-elevation closeout (research pass 2026-05-07, landed 2026-09-10)

The May 2026 source-elevation sweep produced a release-gating package rather than a redrafted dashboard claim.
It sat uncommitted for four months and was recovered and triaged on 2026-09-09
(`docs/research/2026-09-09-session-handoff.md`, `docs/research/2026-09-09-wip-triage.md`):

- `docs/research/2026-05-07-global-source-elevation-closeout.md` is the controlling closeout note (with a
  2026-09-10 revision banner).
- `scripts/research/public-release-layer-manifest.mjs` classifies the annual reconciliation table into five
  public layers; `scripts/research/global-source-readiness-audit.mjs` sorts the release-readiness queue.
- `scripts/research/source-verified-floor.mjs` emits `data/source-verified-floor/2025.{csv,json,md}` — official
  measured calendar-year curtailment only — from `scripts/research/brazil-ons-calendar-year.mjs` (Brazil ONS,
  all 24 monthly files) and `docs/research/2026-05-08-chile-cen-annual-floor-2025.csv` (Chile CEN monthly
  workbooks, wind and solar, hydro excluded). Validation: `docs/validation/brazil-ons-annual-floor-2025.md`,
  `docs/validation/chile-cen-annual-floor-2025.md`.

**Brazil correction at landing.** The May pass computed Brazil with `max(val_geracaoreferenciafinal −
val_geracao, 0)`. ONS's dictionary defines that column as computed only for REL (external-unavailability)
half-hours, for CCEE settlement; it was empty in 97% of 2025 rows and gave 3.8 TWh. The floor now uses ONS's
own frustrated-generation definition (`val_geracaonaorealizadaapurada`: `max(0, referencia − geracao)` on
limited half-hours), verified to reproduce ONS's published column to the MW on 2026-08. **Brazil 2025 =
37.18 TWh** (wind 26.18 / solar 11.00; ENE 19.9 / CNF 12.4 / REL 4.9), 28.5 since ONS rewrote its files, and 23.5 by ONS's final figure since 2026-12-30 (see above). The 2025 floor was 43.2 TWh over 18
rows until 2026-12-26 (see the next section). The dashboard loader's alignment to the same definition is PR #960.

Layer discipline is unchanged: source-verified floor, measured-feed annualisation backlog, source-derived
research candidates, modelled envelope, excluded/missing. Do not publish a single undifferentiated global
total from the reconciliation table. High-risk modelled rows that must not be treated as floor include
Paraguay, Yunnan, Shandong, Inner Mongolia, Vietnam, Guangdong, and Rajasthan's dashboard-scale anchor
(≈6.3 TWh/yr on `main` as of 2026-08; the official-PDF research sample is 0.052 TWh for Jan–May 2026 and
remains research-only pending QA).

**Uruguay stays out of the floor** (updated 2026-12-26: what the columns hold is settled, but our sums miss some plants; see
"Uruguay ADME restriction workbook" above). `scripts/research/uruguay-adme-annual-floor.ts` sums the ADME
`ro_excel.php` workbook's renewable plant columns to 0.407 TWh (2024) / 0.204 TWh (2025), while the
dashboard loader reads the same workbook family as zero for 2026-07 (STATUS 2026-09-05). Column semantics
are unreconciled; rows are marked `production_ready=no`. Since then the country's energy balance has turned up
0.49 TWh of wind and solar not used in 2024, which supports the sums (see `docs/validation/uruguay.md`).

---

## Energy lost in a calendar year: the official counts for 2025 (used)

**Used for:** `data/source-verified-floor/2025.csv`, since 2026-12-26: 72 rows, 97.6 TWh in 16 countries (102.6 until 2026-12-30, with ONS's first estimate for Brazil). The rule for what counts is in the README beside it.
Each source, what it counts and the check against someone else's count is in [`docs/validation/annual-floor-2025.md`](validation/annual-floor-2025.md). This section has what
helps to make another year.

- **Operators' files.** `scripts/research/operator-calendar-year.ts` reads Great Britain, Spain, Poland and Australia, some 150 MB for a year, with the loaders' own code where a loader reads the same files.
  Australia's loader works from a list of plants. The script takes AEMO's totals by state instead (`DISPATCHREGIONSUM`: `SS_WIND_UIGF` less `SS_WIND_CLEAREDMW`, and the same for solar).
- **Spain's archive.** Until September 2026 a day's file is an Excel 97 workbook, which `scripts/lib/xls.ts` reads. For 2025 the archive has every day, 2 October twice, and 2 May and 5 August
  as bare workbooks instead of zips. Until October 2025 sheet 08 has a column with the unit's name before the code.
- **Cyprus.** EAC's reports for 2025 are PDFs with one page for every day with a cut. The days were read by hand into `docs/research/2026-12-26-cyprus-curtailment-days-2025.csv`.
- **Published totals** are typed into `docs/research/2026-12-26-published-volumes-2025.csv`, with their pages. RTE's report for 2025 came out in March 2026, TenneT's in April, and EPRA's second half of 2025 in March.
- **Looked for, and not found:** an official volume for 2025 in Argentina (whole year), Belgium, Denmark, Finland, and for Germany's stops at negative prices.
- **Next:** Chile's hydro, 161 GWh in the same workbooks as its wind and solar. The US Plains for the calendar year, from SPP's own files (portal.spp.org). Uruguay, once its
  workbook is added up again.
- **Earlier years,** since 2026-12-26: `data/historical/counted-by-year.csv` has 18 grids from 2020 on, for the history page. The rule, the breaks in each series and how to add a year are in [`docs/methodology/counted-by-year.md`](methodology/counted-by-year.md).
  - The same script reads the operators' files back to 2020. NESO's begin in April 2018, REE's I3DIA archive is by the hour until 23 May 2022, AEMO's has wind and solar in one column until August 2020, and PSE's begins on 24 September 2024.
  - REE's archive has gaps: 8 January 2022 has no output, 4 to 6 January 2024 have an error in place of the real-time cuts, 31 March 2024 lacks an hour, and 9 November 2024 is not there. In 2019 a code occurs that the loader does not know (`UPLTRT`), so 2019 is not read.
  - **By the hour,** since 2026-12-26: `scripts/research/counted-by-hour.ts` makes `data/historical/counted-by-hour.parquet` from the same files and from ONS's, some 1 GB for a year. Gaps and the operators' terms are in [`docs/methodology/counted-by-hour.md`](methodology/counted-by-hour.md). ONS has no yearly file of the hydro spill for 2025, so the months are read. Its wind files have Minas Gerais from 24 June 2025 only.
  - California's December sheet of key statistics has the year's total only since 2022. For 2020 and 2021 the daily curtailment report of 31 December has the year to date.
  - China's energy regulator printed volumes for 2020, 16.6 TWh of wind and 5.26 of solar, and only the share used since. For 2021 an institute has [6.78 TWh of solar](https://paper.people.com.cn/zgnybwap/html/2022-06/27/content_25925794.htm), and for wind only the share was found.
- **Not made again:** `docs/research/2026-09-10-public-release-layer-manifest.*` still has the 18 rows of September. Its other rows are the reconciliation of May 2026, which the site has left behind.

---

## Great Britain, Spain and Poland — the operators' own cut volumes (used since 2026-12-24)

These eight rows were generation × a fixed rate. Each operator turned out to publish the energy it ordered
cut, openly and without a key. All three files were read for whole years and compared with a count made by
someone else before they were wired in.

| | Great Britain | Spain, mainland | Poland |
|---|---|---|---|
| File | NESO, [Wind BOA Volumes](https://www.neso.energy/data-portal/wind-bmu-boa-volumes) | REE, I3DIA files, [ESIOS archive 32](https://www.esios.ree.es/en/downloads): sheets 03 and 08; output from sheet 02 | PSE, [poze-redoze](https://raporty.pse.pl/); output from its his-wlk-cal report |
| Format | One CSV per April-to-March year | One zip per day; `.xls` up to September 2026, CSV from October | JSON |
| Step | Half hour, wind farm | Quarter hour, technology | Quarter hour, wind and solar |
| Delay | A few hours | 4 to 5 days | 1 day |
| Unit | Average MW, negative for a cut | MWh | Average MW, negative for a cut |
| Easy to get wrong | Several rows for one half hour are parts: add them. A half hour without a row is zero. | Codes `UPLPVP*` (sheet 03) and `UPLTROR` (sheet 08) are cuts for the grid. Codes `ECO*` are power that plants gave back for balance: not lost, and not counted. | `dtime_utc` is the end of the quarter hour. A day's rows are made the day before, empty, so a month without a cut looks like a report that has stopped. |
| 2025, wind | 10,226 GWh | 1,171 GWh | 395 GWh |
| 2025, solar | not published | 3,500 GWh | 982 GWh |
| 2026 so far, wind | 12,552 GWh, to 24 December | 1,439 GWh, to 20 December | 547 GWh, to 23 December |
| 2026 so far, solar | not published | 6,722 GWh, to 20 December | 1,264 GWh, to 23 December |
| Someone else's count for 2025 | 10.2 TWh, over 98% in Scotland ([Montel](https://theenergyst.com/record-wasted-wind-could-have-powered-every-home-in-london-in-2025/)); these rows give 98.3% | REE's own, for all renewables, in [APPA's yearly report](https://www.appa.es/wp-content/uploads/2026/02/Informe-anual-Energias-Renovables-2025-EXT.pdf) (pp. 25 and 27): 3,518 GWh after the day-ahead market and 1,375 in real time; these files give 3,434 and 1,237 for wind and solar | 1,376 GWh ([Forum Energii](https://www.gramwzielone.pl/energia-sloneczna/20369542/wylaczenia-fotowoltaiki-w-polsce-przybieraja-na-sile)); these rows give 1,377 |

**What the files leave out.** Great Britain: solar, wind farms outside the balancing mechanism, and cuts by the
local networks. Spain: offers that found no buyer in the day-ahead
market (7.19 TWh in 2025 by APPA's count, in rows of their own since 2026-12-25: see "Spain, the Netherlands, Belgium,
Finland, Switzerland and Hungary" below) and the islands. Poland: cuts ordered by the
distribution companies (27 of 749 GWh in 2024, according to the regulator). In all three, plants that stop by
themselves at negative prices, which have rows of their own.

**Corrected on 2026-12-26.** Until then Spain's rows also had what plants gave back for balance, and this page checked them against APPA's
12.50 TWh for 2025. APPA adds up the same files, so that match only showed that they were read correctly. It did not show that the power was lost.

**Quiet spells.** In the British and the Polish feed a day without a cut looks the same as a day nobody filled in.
Each loader takes the feed for stopped once a spell is longer than its limit. In Great Britain the longest since
April 2024 is four days, and so is the limit. (Before that there were eight days in June 2023, and 23 in August and
September 2021.) Poland's limits differ by fuel and time of year, in days:

| Poland | April to September | October | November to March |
|---|---|---|---|
| Wind: longest since October 2024 | 13 | 10 | 30 |
| Wind: limit | 20 | 20 | 45 |
| Solar: longest since October 2024 | 5 | 14 | 52 |
| Solar: limit | 8 | 21 | 75 |

The Polish loader reads 90 days of cuts, so it still knows in the middle of winter that a report stopped in
September. Quiet days in March don't count against April's shorter limit. Tried on every day from 22 December 2024
to 23 December 2026, the limits raise no false alarm.

**How far to trust the British volumes.** A cut is measured from the output the farm announced.
[Bloomberg found in 2024](https://www.bnnbloomberg.ca/why-wind-farms-are-getting-paid-millions-to-turn-off-1.2029637)
that about a third of the wind farms it checked had overstated that output by at least 10%.

**What Spain's plants give back for balance is not counted** (since 2026-12-26). REE turns some plants up to hold
voltage, and then others have to give back as much: 10.1 TWh of wind and solar in 2025 (codes `ECO*`). The rows had it
as lost, because little of it was sold again later in the day. That does not show that it was ever there, and three
things say that most of it was not:

- **REE does not call it lost.** Its monthly report on renewable output that could not be integrated has only the cuts
  for the grid, and these files give the same volumes. In GWh:

| | June 2025 | August 2025 | December 2025 | January 2026 | June 2026 | November 2026 |
|---|---|---|---|---|---|---|
| REE's report, all renewables | [192.6](https://api.esios.ree.es/documents/3552/download?locale=es) | [693.3](https://api.esios.ree.es/documents/3584/download?locale=es) | [51.2](https://api.esios.ree.es/documents/3752/download?locale=es) | [128.3](https://api.esios.ree.es/documents/3848/download?locale=es) | [1,111.6](https://api.esios.ree.es/documents/4245/download?locale=es) | [218.6](https://api.esios.ree.es/documents/3386/download?locale=es) |
| Codes `UPLPVP*`, wind and solar | 187.0 | 697.1 | 51.0 | 126.2 | 1,132.9 | 221.6 |

  For the whole of 2025 REE says that [96.6%](https://www.ree.es/sites/default/files/2026-07/2307_NP_RRTT_2026.pdf) of the renewable output scheduled in the markets was integrated. The cuts
  for the grid, day-ahead and in real time, are 3.4% of the 136.8 TWh of wind, solar, hybrids and other renewables that
  were sold day ahead (sheet 14). With what was given back for balance it would be 10.8%.
- **Plants pay to give it back.** REE takes their offers from the highest price down
  ([operating procedure 3.2](https://ree.es/sites/default/files/2025-04/PO_3_2_BOE-A-2025-5342.pdf), 6.2.2). In 2025 wind farms paid 58 EUR/MWh on average and solar panels 37 (sheet 09). In
  the hours with a day-ahead price over 5 EUR/MWh, wind farms had sold at 73 and gave back at 67. A farm that has the wind
  loses money by that. One that has sold more than it will make saves some.
- **Some of it cannot have been there.** Panels sold 79 GWh for hours after dark in 2025 and gave it back this way.

**What goes with it.** 1.9 of the 10.1 TWh was given back at a mean price of zero or below, so there the plants were paid
to stop. Part of that was a real loss, and it is missing here now. Part was not: in the hours of 2025 with such a price, wind farms gave
back 777 GWh and sold 364 GWh more in the intraday market that followed. For solar panels it was 885 and 73.

**Others count all of it.** AEE has [9.2 TWh](https://www.energias-renovables.com/eolica/estos-son-los-retos-e-licos-de-20260415) of lost wind for 2025, and APPA [12.50 TWh](https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf) of wind and solar panels that the
operator turned down (chart 8.3).

**Spain's solar panels after dark are left out** (since 2026-12-25). Panels sell some output for hours when the sun
is down, and give most of it back for balance: 79 GWh in 2025, which left 19 in the final programme, and 54 GWh in
2026 to 20 December. They could not have made that energy. The loader counts panels as zero, in the cuts for the grid
and in the output, while the sun is more than 4 degrees below the horizon on the whole mainland. Solar
thermal plants and solar plants with a battery do run after dark, and stay in.

**Spain's hybrids are filed by name** (since 2026-12-25). `Híbrida renovable-almacenamiento` is solar with a
battery: 160 to 190 MW by day in the 30 days to 20 December 2026, 230 in the hour after sunset and 20 at night. It
counts as solar. `Híbrida renovable` has 160 to 190 MW at night and 270 at noon. It counts as wind. By least squares
on the output of the wind and the solar fleet in 2026, 70% of it is wind. The first kind made 0.74 TWh in 2026 to 20
December and the second 1.52; the cuts for the grid were 91 and 71 GWh. Until then both were solar whenever any solar was
running, and wind otherwise.

**Output next to the cuts.** The site shows what share is lost where the operator also gives output for the same
quarter hours. PSE counts it. REE's daily files hold the final programme (P48), the schedule after every cut: from
January to May 2026 it had 50.2 TWh of wind, solar and hybrids, 4.8% more than the 47.9 that REE metered
([bulletin for May 2026](https://www.ree.es/sites/default/files/publication/2026/06/downloadable/boletin-mensual-mayo-2026.pdf)).
NESO's file has cuts only.

**Access.** ESIOS's firewall refuses about a third of requests at random with an HTML page and status 403; the
loader waits and asks again. The download endpoint needs no token. The indicator list does: past the firewall it
answers `{"Status":403,"message":"Forbidden"}`.

**Replaced.** Elexon generation × 6.9%, split 70/30 between Scotland and the rest; ENTSO-E × 6.7% and × 3.9% for
Spain, × 2% and × 1% for Poland.

**The Spanish islands** are separate systems and are not in these files. See "Spain's islands" below.

---

## Great Britain's distribution grids — searched (not used)

NESO's file has the cuts that it orders on the main grid. The local networks hold back wind and solar farms of their own, most of them under contracts that allow it.
Searched on 26 December 2026. **None of the documents gives the lost energy of a whole network.** Only Orkney's is known, see the last point.

- **SP Energy Networks** (central Scotland, Merseyside and North Wales) is the one that counts it: the energy that its automatic control held back, in MWh, by type of generator and by grid supply point,
  for the last three months ([method](https://www.spenergynetworks.co.uk/userfiles/file/Curtailment_SPEN_009_Methodology.pdf)). The tables are on its open data portal (`spenergynetworks.opendatasoft.com`, datasets `generator-type` and `gsp`), which was not in reach. They come first when it is.
- **National Grid Electricity Distribution** (the Midlands, the South West and South Wales) counts what it avoided, not what was lost: 58 GWh in the year to March 2024, 242 in the next ([indicators](https://dso.nationalgrid.co.uk/downloads/15052/dso-performance-q4-fy25-end-of-year.pdf))
  and 835 in the year to March 2026 ([indicators](https://dso.nationalgrid.co.uk/downloads/15144/dso-key-performance-indicators-q4-2025-26.pdf), [submission](https://dso.nationalgrid.co.uk/downloads/15053/ng-dso-performance-panel-submission.pdf)).
  The 242 GWh raised the generators' income by £3.4 million, £14 for each MWh, so they are probably capacity times hours and not energy.
- **UK Power Networks** (London, the East and the South East): 49 generators with 500 MW were held back by 2% of their output, after 8.7% two years earlier ([21 January 2026](https://www.ukpowernetworks.co.uk/news/new-help-for-renewable-generators-delivers-more-green-energy-to-homes)). Its list of events needs a login.
- **Scottish and Southern Electricity Networks** has Orkney's output by the half hour for 2016 to 2024, without the cuts. A [study of 2020](https://localenergy.scot/wp-content/uploads/2022/02/HSO-report-Final-Version-for-LECF-Nov-2020.pdf) (table 6.1, p. 46)
  has them for 23 of Orkney's wind turbines: 2.2 MW on average in 2019, which is about 19 GWh a year, and 2.6 MW from 2014 to 2019. `orkney-wind` uses it: see [Small grids and missing territories](#small-grids-and-missing-territories-used).

---

## Germany — the transmission operators' redispatch measures (used)

**Feed used:** [netztransparenz.de Web-API](https://www.netztransparenz.de/en/Web-API), `GET https://ds.netztransparenz.de/api/v1/data/redispatch/{from}/{to}`, CSV. It needs a free account (OAuth2 client credentials) and
takes at most two requests a second from one address; past that it blocks the address for two hours.

- One row per measure, with start, end, energy and the operator that ordered it. A cut of renewable output has
  `PRIMAERENERGIEART` `Erneuerbar` and `RICHTUNG` `Wirkleistungseinspeisung reduzieren`.
- The loader takes the 30 days up to the day before yesterday, spreads each measure evenly from its start to its end,
  and counts an hour without a measure as zero. The feed can be read that early because it settles fast. Each
  month's total from September to November 2026, a day after the month ended, was within 0.02% of what the same
  request gave weeks later (`data/historical/curtailment_history.parquet`).
- An operator without a single measure of any kind for ten days reads `degraded`, since a feed that has stopped looks
  like a quiet spell. One without any row in the file keeps its last good records. If over 1% of the cuts are under a
  name that is none of the four operators', all eight rows read `degraded` and their notes give the volume. A zero is
  published as measured only when none of this applies.
- A row that cannot be read is left out and logged. A file with over 1% of such rows is refused, and the last good
  snapshot is served.

**Wind or solar.** The feed says only "renewable". Each hour's volume is divided by what the operator's wind and solar
would each have lost in that hour at last year's rates: output in the control area from
[SMARD](https://www.smard.de/en) (Bundesnetzagentur | SMARD.de, CC BY 4.0; no key, one to two hours old) times 12.8% for
offshore wind, 1.5% for onshore wind and 1.4% for solar. SMARD gets a minute; without its answer each hour of the day is
divided as in the last build, and the volumes stay as measured. Until 2026-12-27 such a build went back to the output of 2025, and the split
jumped: one build of 2026-12-26 gave TenneT 76 GWh of solar, where the builds before and after it gave 8. The rates are the regulator's
[volumes for 2025](https://www.smard.de/page/en/topic-article/5892/220534/volume-of-measures-stable-in-the-year-as-a-whole)
(3,351, 3,225 and 2,704 GWh) less the distribution grids' part (none, 1,623 and 1,661 GWh; next section), over the
[output of the year](https://www.bundesnetzagentur.de/SharedDocs/Pressemitteilungen/EN/2026/20260104_SMARD.html?nn=694186)
(26.1, 106.5 and 74.1 TWh). The volumes are measured; the split is an estimate, which is why these rows are T1b.

**Output (since 2026-12-27).** SMARD's wind, onshore and offshore, and its solar in the control area stand beside the losses. Because the split
follows from that output, a share lost would mostly return the rates above. So only wind shows one, and only while the split gives it at least nine
tenths of the operator's cuts: 99% at TenneT and 95% at 50Hertz in the 30 days to 23 December 2026. Amprion and TransnetBW cut nothing then.
The other rows have `split-by-output` as their `generationBasis`, and so has wind while cuts may be missing from the file. Without SMARD's answer
the rows have no output.

**What the feed leaves out.** The cuts for limits in the distribution grids. In 2023 the operators' platform listed 6,062 GWh of
renewable cuts, by the count in a [study of redispatch power](https://arxiv.org/pdf/2508.06500) (its supplement), where the
regulator counted 10,479 GWh for all grids, 38 to 44% of it for the distribution grids. They have rows of their own; see
the next section.

**Changed on 2026-12-25.** Until then the loader served the last whole calendar month as the last 30 days,
averaged each hour over the measures instead of the days, and divided all hours by one wind share, which put solar
curtailment at night. It also asked ENTSO-E for the shares, and when ENTSO-E was slow it ran out of time and
the measured volumes were thrown away with them: 28 of the 49 builds from 20 to 24 December served an old copy.

---

## Germany — cuts for limits in the distribution grids (estimated)

**Used for:** `germany-distribution-wind` and `germany-distribution-solar`, by `src/data/germany-distribution.json.ts`.

The regulator (Bundesnetzagentur) counts all renewable output that was turned down, and the share of it that was for limits in the
distribution grids, once a quarter and about three months late. No finer figures of the energy were found. So the rows
are Germany's output in each hour
([SMARD](https://www.smard.de/en), series 4067 for onshore wind and 4068 for solar) times what each fuel lost to the
distribution grids, per unit of output, in the same quarter of the latest year with figures.

| Quarter | Cut, all renewables, GWh | For the distribution grids | Onshore wind cut, GWh | Solar cut, GWh | Onshore wind output, TWh | Solar output, TWh | Source |
|---|---:|---:|---:|---:|---:|---:|---|
| Q3 2025 | 2,411 | 41% | 747 | 1,157 | 21.3 | 25.7 | [cuts](https://www.smard.de/page/home/topic-article/444/219200/volumen-und-kosten-gestiegen), [output](https://www.smard.de/page/en/topic-article/5892/218336/renewables-hit-quarterly-high) |
| Q4 2025 | 2,552 | 29% | 1,194* | 145* | 35.9* | 7.6 | [cuts](https://www.smard.de/page/en/topic-article/5892/220534/volume-of-measures-stable-in-the-year-as-a-whole), [output](https://www.smard.de/page/en/topic-article/5892/219570/records-for-solar-and-wind-offshore) |
| Q1 2026 | 2,215 | 34% | 1,054 | 288 | 33.1 | 11.5 | [cuts](https://www.smard.de/page/en/topic-article/5892/221272/lower-volume-of-measures-and-costs), [output](https://www.smard.de/page/en/topic-article/5892/220422/net-export-of-electricity-in-the-first-quarter) |
| Q2 2026 | 2,102 | 52% | 527 | 1,124 | 19.7 | 31.8 | [cuts](https://www.smard.de/page/home/topic-article/444/221652/volumen-gesunken-kosten-leicht-gestiegen), [output](https://www.smard.de/page/en/topic-article/5892/221078/slight-increase-in-generation-and-consumption) |

*What the year 2025 leaves after its first three quarters. Onshore wind: 3,225 GWh less 758, 526 and 747, and 106.5 TWh
less 26.9, 22.4 and 21.3. Solar: 2,704 GWh less 234, 1,168 and 1,157.

- **Wind or solar.** The regulator divided the distribution grids' part by fuel once, for the
  [second quarter of 2025](https://www.smard.de/page/en/topic-article/5892/218754/increase-in-measures-due-to-causes-in-the-distribution-system):
  301 of 526 GWh of onshore wind and 802 of 1,168 GWh of solar. The other quarters take the same proportions, scaled
  to their own volume. That gives 1.7, 1.6, 1.6 and 1.8% of onshore wind output for the first to the fourth quarter,
  and 1.6, 2.5, 2.5 and 1.2% of solar output. The volume includes 1 to 2% of other renewables.
- **Likely too low while the volume grows.** The same quarters a year earlier had 671, 508, 452 and 1,121 GWh, so three of the
  four grew by 46 to 67% and the last fell by 3%.
- **To update:** when the regulator's article for a new quarter is out, replace the same quarter in `QUARTERS`.
- **Where the cuts fall.** Bavaria had 614 of the 1,121 GWh in the second quarter of 2025 and Brandenburg 167, so the solar
  marker stands in Bavaria and the wind marker in Brandenburg. Both rows cover all of Germany.
- **Better, if it comes:** the energy of each cut. E.ON's grid companies list theirs on
  [redispatchdaten.de](https://redispatchdaten.de/) with start, end and step, but
  [without the energy](https://www.enlapa.de/en/project-developers/grid-methodology).

---

## Germany — plants that stop at negative prices (estimated)

**Used for:** `germany-negative-prices-wind` and `germany-negative-prices-solar`, by
`src/data/germany-negative-prices.json.ts`.

No operator counts these cuts. The volumes are from a paper by Lion Hirth,
["Do wind and solar curtail at negative electricity prices?"](https://arxiv.org/pdf/2609.10053) (version of 10 November 2026, table A5; not marked
as peer-reviewed). It takes the output that the weather allowed, and subtracts the output in SMARD and what the grid
operators turned down. The rows spread that volume as for France: output in the hours with a negative day-ahead price, times
a fixed loss per MWh. Output (series 1225, 4067 and 4068) and prices (4169) are from [SMARD](https://www.smard.de/en).

| Period | Negative hours, SMARD (paper) | Output in them, TWh, wind / solar | The paper's volume, TWh, wind / solar | Lost per MWh, wind / solar |
|---|---:|---:|---:|---:|
| 2025 | 573 (573) | 9.207 / 17.807 | 2.11 / 0.63 | 0.23 / 0.04 |
| January to October 2026 | 462 (462) | 6.710 / 17.141 | 2.50 / 1.76 | 0.37 / 0.10 |

- **The rows use the second line.** Plants react more every year, so a rate from both periods would be too low now.
- **How sure the volumes are.** The paper's solar figure is -0.14 TWh for 2023 and -0.27 for 2024, and a true one cannot
  be below zero. So an error of 0.3 TWh is possible. [Montel](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf) adds up the offers in the day-ahead auction
  between the negative market price and zero, which found no buyer. It has 1.75 TWh for 2025, wind and solar together, and
  says that the true figure may be much higher.
- **One loss per MWh for every negative price.** In the paper, plants give up more as the price falls: wind 15% of what it
  could make at -10 to 0 EUR/MWh and 57% below -100, solar 2% and 8%. With those steps the sum of a year is the same, but
  not that of a month. For 2024 and 2025 this method has 0.7 to 1.4 times the wind and 0.9 to 1.6 times the solar of a
  month. It is low in April, when prices fall furthest, and high in winter months with few such hours. That is why the
  rows have a band of ±50%, not the ±20% of their tier.
- **Not counted twice.** The paper's cuts for the grid in 2025 are 6.57 TWh of wind, which is the regulator's total for all
  grids (3,351 GWh at sea and 3,225 on land). So the cuts of the two sections above are off before the loss at negative
  prices is worked out. The paper gives no such figure for solar.
- **A year.** The 30 days say little about a year, so `annualWasteTWh` has the paper's volumes for 2025, the latest whole
  year.
- **Not in the rows:** the loss in hours in which only the price within the day was negative. The paper finds some.
- **To renew,** when a later period is published: put its volumes and the output from
  `scripts/calibration/negative-price-output.ts` into `JANUARY_TO_OCTOBER_2026`, and a new whole year into `YEAR_2025`.

---

## Spain, the Netherlands, Belgium, Finland, Switzerland and Hungary — plants that stop at low prices (estimated)

**Used for:** `spain-low-prices-wind`, `spain-low-prices-solar`, `netherlands-wind`, `netherlands-solar`,
`finland-low-prices-wind`, `switzerland` and `hungary-solar`, by `src/data/europe-low-prices.json.ts`, and `belgium-wind` and
`belgium-solar`, by `src/data/belgium-low-prices.json.ts`.

When the day-ahead price is zero or below, part of the wind and solar on offer finds no buyer, and plants stop. Nobody
publishes these cuts by the hour. What is published is a volume for a half-year or a year. So the rows find the hours with such
a price, and give each of them the loss that adds up to the published volume. Wind loses the same in every such hour. Solar
goes by the height of the sun, so its hours are weighted by it.

| Row | Volume, GWh | Period | Hours | Lost per hour, GWh | Where the volume is from |
|---|---:|---|---:|---:|---|
| Spain, wind | 2,270 | 2025 | 800 | 2.84 | [AEE](https://www.energias-renovables.com/eolica/estos-son-los-retos-e-licos-de-20260415): 9.2 TWh of lost wind, less the 6.93 that the grid operator cut |
| Spain, solar | 4,920 | 2025 | 578.1 | up to 8.5 | [APPA](https://www.appa.es/wp-content/uploads/2026/10/Estudio-del-Impacto-Macroeconomico-de-las-Energias-Renovables-2025.pdf), chart 8.3: 7.19 TWh that found no buyer, less the wind |
| Netherlands, wind | 626 | First half of 2026 | 259 | 2.4 | Energieopwek.nl: about 1 PJ [in the first quarter](https://solarmagazine.nl/nieuws-zonne-energie/i43384/nederland-produceert-in-eerste-kwartaal-11-procent-meer-duurzame-energie) and 4.5 [in the second](https://solarmagazine.nl/nieuws-zonne-energie/i44195/opwek-duurzame-energie-vertraagt-door-afname-nieuw-vermogen), 41% of it wind |
| Netherlands, solar | 901 | First half of 2026 | 202.4 | up to 4.5 | The other 59% |
| Finland, wind | 23 | First half of 2026 | 49 | 0.47 | [Montel, first half of 2026](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5) |
| Switzerland, solar | 50 | First half of 2026 | 146.5 | up to 0.34 | The same |
| Belgium, both | 17 | First half of 2026 | 228 | 0.075, shared by output | The same |
| Hungary, solar | 54 | 2025 | 273.7 | up to 0.20 | [Montel, 2025](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf) |

- **Prices:** [Ember's file](https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/price/outputs/european_wholesale_electricity_price_data_hourly.zip)
  of hourly day-ahead prices, taken from ENTSO-E, CC BY 4.0. It is renewed every morning at about 09:15 UTC with the prices of
  that day. Hours that are missing from it stay missing: a whole day for the Netherlands and Hungary on 19 December 2026. A
  row still works with 660 of its 720 hours, and its note says how many it had. With fewer it keeps its last good copy, and
  the other countries' rows are renewed. The prices of Germany, Luxembourg and
  Austria in it have been wrong since October 2025: they no longer equal a neighbour's in any hour, as every other coupled
  country's do in some. Belgium's prices are from [SMARD](https://www.smard.de/en), series 4996.
- **Why zero counts too.** Spain had 537 hours at exactly zero in 2024 and 244 in 2025. APPA counts 6.10 TWh without a buyer
  for 2024 and 7.19 for 2025. Per hour at zero or below that is 7.8 and 9.0 GWh. Per hour below zero it would be 25 and 13.

How steady the loss per hour is (hours with a price of zero or below, volume, and GWh lost per hour):

| | 2024 | 2025 | First half of 2026 | Third quarter of 2026 |
|---|---|---|---|---|
| Spain | 784 h, 6.10 TWh: 7.8 | 800 h, 7.19 TWh: 9.0 | 782 h, no count yet | 168 h, no count yet |
| Netherlands | 542 h, 3.3 TWh: 6.2 | 650 h, 4.7 TWh: 7.2 | 259 h, 1.53 TWh: 5.9 | 146 h, about 0.6 TWh: 4.1 |
| Finland | – | 611 h, 297 GWh: 0.49 | 49 h, 23 GWh: 0.47 | – |
| Switzerland | – | 309 h, 173 GWh: 0.56 | 188 h, 50 GWh: 0.27 | – |
| Belgium | – | 575 h, 58 GWh: 0.10 | 228 h, 17 GWh: 0.075 | – |

- **The band is ±50%** for these reasons: the loss per hour changes from one period to the next, and the hours of a month are an
  estimate. A renewed volume can move a row by a third or more.

**Spain.**

- **Not counted twice.** APPA's study, made by Deloitte, has 19.69 TWh of lost renewable output in 2025: 11.41 TWh of technical
  cuts, 1.09 in real time and 7.19 that the market did not take. The operator's files have 12.61 TWh for wind, solar
  panels and hybrids, for the grid and for balance. That is the first two parts together (12.50), so the third is not in them.
  `spain-wind` and `spain-solar` have the part for the grid.
- **A little may be sold later.** In the 780 hours of 2025 with a price of zero or below, the intraday market added 305 GWh to the programme
  of wind and 89 GWh to that of solar panels.
- **The split between wind and solar is uncertain.** AEE, the wind association, and APPA give 32% wind. A
  [count of the offers in the auction](https://alexandredanthine.substack.com/p/five-years-of-spanish-curtailment) has nearly 9 TWh
  for January to November 2025, 42% of it solar.
- **2026 may be too low.** On 22 December 2026 APPA put the market's part at
  [about 8% of what could have been produced](https://www.merca2.es/2026/12/22/vertidos-renovables-espana-2586597/). By our arithmetic that is some
  13 TWh. The rows have 8.9 TWh from January to November.

**The Netherlands.**

- **There are two counts for 2025.** The state's [Monitor Zon-PV 2026](https://www.solar365.nl/365-nl/_sitefiles/file/zon-pv-2026-monitoring-rvo.pdf) (p. 18) gives both and calls
  the subject very uncertain: about 1 TWh by TenneT, from the bids in the auction (1,026 GWh in its [Annual Market Update 2025](https://tennet-drupal.s3.eu-central-1.amazonaws.com/default/2026-04/Annual%20Market%20Update%202025.pdf), p. 26), and about 4.7 TWh by Entrance, which makes
  Energieopwek.nl: what the plants could have made less what they made. The rows use the second. It is the same kind of
  count as Germany's and RTE's, and bids only show part of what stops. If the first is right, the rows are over four times too high.
- **It has every kind of cut in it,** those by the grid operators too, so the country has no other row. ACER has 62 GWh of those
  for 2023.
- **The split** is Martien Visser's [for 2024](https://energiepodium.nl/artikel/afschakelen-doet-pijn): 59% solar and 41% wind.
- **The third quarter came out too high:** 0.90 TWh in the rows, about 0.6 at
  [Energieopwek.nl](https://solarmagazine.nl/nieuws-zonne-energie/i44958/minder-wind-en-zonne-energie-in-derde-kwartaal-biomassabijstook-enige-motor-achter-hernieuwbare-groei).

**Finland, Switzerland, Belgium and Hungary.** Great Britain, Poland and Austria have the next section.

- **Montel counts** what was offered in the day-ahead auction at a price between the plants' technical minimum and zero, and did
  not sell. It calls this a simplification. It does not see plants that stop later in the day or do not bid, so it is a
  low count.
- **It does not say which plants.** Finland's volume goes to wind, because the country has little solar. Switzerland's and
  Hungary's go to solar, because no hour with such a price was at night, in 2025 or in 2026. Some of Switzerland's may be
  water. Belgium's is shared by wind and solar in line with Elia's output in each hour.
- **Cuts by the grid operators** are not in it. Finland has them in `finland-wind`. For Belgium ACER has 0.02% of output in 2024.
  Montel says that most cuts in Hungary happen at prices above zero, which it does not count.

**Output beside the cuts** is from ENTSO-E for `netherlands-wind`, `switzerland` and `hungary-solar`, and from Elia for Belgium. It
does not enter the loss (except Belgium's split). ENTSO-E leaves many builds without an answer. Then a row keeps the output of
an earlier build, and its note says up to which day. ENTSO-E lacks most Dutch solar, so that row has no output.

**A year.** The 30 days say little about a year, so `annualWasteTWh` has the volume of 2025, the latest whole year. The Dutch 4.7
TWh and Montel's volumes for 2025 are in the tables above; Belgium's 58 GWh is a quarter wind, from the months' output and the
height of the sun.

**2026 by these rows,** GWh in the 30 days up to the end of each month:

| | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Spain, wind | 57 | 621 | 377 | 477 | 372 | 318 | 199 | 173 | 94 | 85 | 54 |
| Spain, solar | 79 | 932 | 846 | 1,112 | 883 | 712 | 443 | 417 | 237 | 224 | 117 |
| Netherlands, wind | 0 | 5 | 39 | 261 | 167 | 123 | 150 | 131 | 70 | 39 | 0 |
| Netherlands, solar | 0 | 8 | 52 | 366 | 260 | 171 | 229 | 212 | 107 | 36 | 0 |

Finland, Switzerland and Hungary stay under 25 GWh in each of these windows.

**To renew,** when a newer volume is published: `npx tsx scripts/calibration/low-price-hours.ts Spain 2025-01-01 2026-01-01` gives the
hours of a period. Put both into `counted` in the loader, and a new whole year into `annualWasteTWh`.

**Changed on 2026-12-25.** Until then the Dutch rows were ENTSO-E's output × 4.5% to 4.9%, Belgium's Elia's output × 2%,
Switzerland × 1.5% and Hungary's solar × 3%, whatever the price. The Dutch rate was IEEFA's for 2024 and missed most solar. The
others had no source. In the 30 days to 24 December 2026 these countries had no hour with a price of zero or below, and the old
rates still gave 127 GWh. Spain and Finland had no row for these cuts.

---

## Great Britain, Poland and Austria — plants that stop at low prices (estimated)

**Used for:** `gb-low-prices-wind`, `poland-low-prices-solar` and `austria-low-prices-solar`, by `src/data/europe-low-prices.json.ts`, since
2026-12-27. The method is that of the section above: hours with a day-ahead price of zero or below, each with the loss that adds up to a published
volume.

**The volumes** are Montel's counts of what was offered in the day-ahead auction below zero and did not sell, for [2025](https://email.montel.energy/hubfs/Montel_European%20price%20sensitive%20curtailment%20report.pdf) and for the
[first half of 2026](https://dmscdn.vuelio.co.uk/publicitem/9670f570-fc67-4cd6-9321-39e0c6e96cd5), in GWh. The hours are those with a price of zero or below.

| | First half of 2025 | Second half of 2025 | First half of 2026 | Together | Hours | Lost per hour, GWh |
|---|---:|---:|---:|---:|---:|---:|
| Great Britain | 40 in 73 h | 53 in 97 h | 40 in 52 h | 133 | 222 | 0.60 |
| Poland | 65 in 278 h | 6 in 74 h | 45 in 253 h | 116 | 605, weighted 471.2 | up to 0.25 |
| Austria | 28 in 317 h | 7 in 131 h | 64 in 225 h | 99 | 673, weighted 539.8 | up to 0.18 |

- **Why three half-years.** The loss per hour is not the same in each of them. It was 0.9 to 1.3 times the average in Great Britain, 0.4 to 1.2 in
  Poland, and 0.6, 0.4 and 1.9 in Austria, where Montel puts 2026 down to a few days with much German solar on the market. So Austria's row has a
  band of ±100%, and the other two have ±50%.
- **2025 in Montel's chart.** Its labels for Poland and Belgium come out of the PDF in the wrong order, 71 and 58. Poland had 65 GWh in the first
  half alone, so the 71 are Poland's.
- **Which plants.** Montel does not say. In these hours wind made 75% of Great Britain's wind and solar output (the grid operator's
  [record by fuel](https://api.neso.energy/dataset/88313ae5-94e4-4ddc-a790-593554d8c6b9/resource/f93d1835-75bc-43e5-84ad-12472b180a98/download/df_fuel_ckan.csv)), and 62 of the 222 were dark, so the volume goes to wind. In Poland solar made 80%
  ([the grid operator's count](https://api.raporty.pse.pl/api/his-wlk-cal)), and 18 of the 605 hours were dark. In Austria none was at night. Those
  two go to solar. Rooftop systems do not follow the price, so the real part of solar may be smaller.
- **Not counted twice.** The grid operators' cuts come after the auction and have their own rows: `gb-scotland-wind`, `gb-england-wales-wind`,
  `poland-wind` and `poland-solar`. Austria's other two rows have ACER's 0.02% of output, about 3 GWh a year.
- **Prices:** Ember's file for Great Britain, two or three days late, and for Poland. Austria's have been wrong in it since October 2025, so the row
  takes SMARD's series 4170, "Austria". The two agree in the week of 2 June 2025, in all 19 hours at zero or below. The hours of 2025 in the table
  are from Ember's file, and those of 2026 from SMARD's 27 weekly files, where Montel counts 223. In the last quarter of 2025 Austria had none:
  SMARD has no such price in the two weeks in which Germany had them.
- **To renew:** Montel's next report, about early in 2027. `npx tsx scripts/calibration/low-price-hours.ts "United Kingdom" 2025-01-01 2026-07-01` gives the hours.
  For Austria it reads SMARD.

---

## Sweden — wind that stops at prices under 3 EUR/MWh (estimated)

**Used for:** `sweden-se1-wind`, `sweden-se2-wind`, `sweden-north` and `sweden-south-wind`, by `src/data/sweden-low-prices.json.ts`. They are the
wind of the price areas SE1 to SE4, from north to south. `sweden-north` is SE3, in the middle of the country, whatever its id says.

**The volume** is from [a degree project with the grid operator Svenska kraftnät](https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf):
Olivia Lundbergh, "Estimation of daily wind power potential in Sweden's bidding areas" (UPTEC STS 26031, June 2026). It sets the output of 2025
against what a model makes of the weather, and finds 2.90 TWh that was not made: 64.77% in SE2, 23.16% in SE1 and the rest in SE3 and SE4.
2.53 TWh of it, 87%, fell in hours with a day-ahead price under 3 EUR/MWh (table 7). Nobody publishes the loss of a day or a month.

**The rows** work like those of the countries above: every hour with such a price loses the amount that gives the volume of 2025.

| Row | Price area | Volume, GWh | Hours under 3 EUR/MWh in 2025 | Lost per hour, MWh |
|---|---|---:|---:|---:|
| `sweden-se1-wind` | SE1 | 586 | 2,148 | 273 |
| `sweden-se2-wind` | SE2 | 1,639 | 2,626 | 624 |
| `sweden-north` | SE3 | 202 | 983 | 205 |
| `sweden-south-wind` | SE4 | 103 | 920 | 112 |

- **Volume by area:** the study's shares are of the 2.90 TWh. The rows apply them to the 2.53. SE3 and SE4 have one share together, divided here
  by their output (10.78 and 5.51 TWh).
- **Hours:** 8,760 less the hours that were left when the study took out those under 3 EUR/MWh (table 6).
- **Check:** the mean of the four losses per hour is 304 MWh. The study has 302 (table 7).
- **Left out:** the 0.37 TWh at prices of 3 to 10 EUR/MWh, because the study does not say in how many hours they fell. Above 10 it counts no loss.
- **Likely a little high.** Below 10 EUR/MWh the study takes the larger of the output and the model as what was possible, so an error of the model
  can only add to the loss. What stopped for another reason in such an hour, for example by order of the grid operator, is in the volume too.
- **Why 3 EUR/MWh:** it is the limit that the study has a volume for. SE2 had [679 hours with a negative price](https://www.solarplaza.com/resource/13528/article-how-congestion-and-negative-prices-affect-nordic-project-revenues-2026/)
  in 2025, and 2,626 under 3 EUR/MWh.
- **Other counts:** the same article has 2.4% of the wind lost in "South Sweden" from January to September 2025, and does not say whose count that is. The
  study's 0.35 TWh for SE3 and SE4 are 2.1% of their output. ACER has 1 GWh of curtailed output for all of Sweden
  [in 2023](https://aegis.acer.europa.eu/chest/dataitems/567/view), and does not say what it counts.
- **Prices:** ENTSO-E's day-ahead prices by area (document type A44, contract type A01, which leaves out intraday prices). They are set by the
  quarter-hour since October 2025, and an hour has the mean of its four, as in the study. The output beside the loss is from ENTSO-E too, and does not enter the loss.
- **Not seen yet:** a real answer with prices. There is no key for ENTSO-E where this was written or in previews, so the reader goes by the documented
  form, and the first production build is its first test. Until then, and after a failed fetch, the rows keep an earlier copy.
- **The first copy** has the 30 days to 25 December 2026, with the prices of [elprisetjustnu.se](https://www.elprisetjustnu.se/elpris-api), which takes them from
  ENTSO-E. SE2 had 41 hours under 3 EUR/MWh and SE1 five, all from 4 to 7 December, and SE3 and SE4 had none.
- **A year:** `annualWasteTWh` has the volume of 2025.
- **To renew,** when a newer count is published: put its volumes and hours into `AREAS` in the loader.

**Changed on 2026-12-26.** Until then SE3 counted 1% of its wind as lost, and SE4 2% of its wind and 7% of its solar, 0.24 TWh a year, without a
source. SE1 and SE2 had no figure. SE4's solar shows its output only now: two searches found no volume for the solar that Sweden loses.

---

## Europe — ACER's yearly shares of curtailed output (used)

**Used for:** wind and solar in Finland, Romania, Croatia and Austria (`src/data/entsoe.json.ts`) and the wind of Norway's zones
NO1 to NO4 (`src/data/norway.json.ts`).

ACER, the agency of the EU's energy regulators, publishes for each country the share of renewable output that was curtailed in a
year, worked out from the national regulators' and ENTSO-E's data. The rows are ENTSO-E's output of the last 30 days × the share
for 2024, for wind and solar alike.

| | [2022](https://aegis.acer.europa.eu/chest/dataitems/409/view) | [2023](https://aegis.acer.europa.eu/chest/dataitems/567/view) | [2024](https://aegis.acer.europa.eu/chest/dataitems/823/view), used | Rate until 2026-12-25, wind / solar |
|---|---:|---:|---:|---|
| Finland | – | 0.46% (93 GWh) | 0.87% | 5% / 1% |
| Croatia | 0.02% | 1.27% (45 GWh) | 0.33% | 2.5% / 2% |
| Norway | – | 0.21% (30 GWh) | 0.12% | 1.5% in NO1, 8% in NO2, 4% in NO3, 6% in NO4 (wind) |
| Austria | – | 0 | 0.02% | none: output only |
| Romania | 0.01% | 0 | 0.01% | 2% / 1.5% |

- **What is counted.** The tables have no definition. They belong to ACER's reports on congestion, and its
  [page on the first of them](https://acer.europa.eu/monitoring/MMR/crosszonal_electricity_trade_capacities_2024) puts the 12 TWh of 2023 down to
  congestion. So this is output that was turned down for the grid. Finland fits: Fingrid
  [limited plants on the west coast](https://www.fingrid.fi/contentassets/abc55e11878044a98ee3c67cab3140d4/siirtojenhallinta-2024.pdf) during outages from May to
  October 2024. France does not: 1.11% is about the 1.7 TWh that plants gave up at negative prices, and RTE turned down only 18
  GWh. So the regulators may not all report the same thing. If Finland's share has such stops in it, they are also in
  `finland-low-prices-wind`, which is small.
- **What 100% is.** The table for 2023 also has the output, and there it is without hydro. The one for 2024 says renewable output
  in its title and electricity demand in a column. France's share fits only with hydro, Spain's better without. If hydro is
  in it, Norway's 0.12% stands for some 180 GWh, not the 17 that the rows come to in a year. That would be 1.3% of Norway's
  wind, where the site had 1.5% to 8%. Croatia's rows could be up to three times too low, and the others' less, in GWh.
- **The share jumps** from one year to the next, as in Croatia. The rows have the ±50% band of their tier.
- **Stops because of the price** are missing, except for Finland and Austria, which have rows of their own for them. In 2025 the day-ahead
  price was zero or below in 318 hours in Croatia and in 295 in Romania.
- **To renew,** when ACER has 2025: put the new shares into `entsoe.json.ts` and `norway.json.ts`.

### Portugal, by an association's counts

**Used for:** `portugal-wind` and `portugal-solar` (`src/data/entsoe.json.ts`), ENTSO-E's output × 0.5%.

APREN, the renewables association, gives the wind and solar that was cut in its monthly bulletins, without a split and without saying
who ordered it:

| 2026 | Hours with cuts | Cut, GWh | Wind and solar output, GWh |
|---|---:|---:|---:|
| [January](https://www.apren.pt/wp-content/uploads/2026/02/Jan2026_Boletim_pt.pdf) | 3 | 1.2 | – |
| [April](https://www.apren.pt/wp-content/uploads/2026/05/Abr2026_Boletim.pdf) | 18 | 9.0 | 1,362 |
| [May](https://www.apren.pt/wp-content/uploads/2026/06/Mai2026_Boletim.pdf) | 46 | 19.0 | 1,556 |
| [June](https://www.apren.pt/wp-content/uploads/2026/07/Jun2026_Boletim.pdf) | 40 | 17.1 | 1,693 |
| [July](https://www.apren.pt/wp-content/uploads/2026/08/Jul2026_Boletim-PT.pdf) | 31 | 16.8 | 1,572 |
| [August](https://www.apren.pt/wp-content/uploads/2026/09/Ago2026_Boletim.pdf) | 72 | 30.4 | 1,561 |
| [September](https://www.apren.pt/wp-content/uploads/2026/10/Set2026_Boletim.pdf) | 21 | 15.4 | 1,395 |

April to September come to 108 GWh, 1.2% of 9,139 GWh. In winter there is little: one hour with 250 MW less in
[December 2025](https://www.apren.pt/wp-content/uploads/2026/01/Dez2025_Boletim_pt.pdf), three hours in January, and no volume in the bulletins for February and
March. So a year comes to about 0.5%. That is also the placeholder that the rows had before. A flat rate is too low in summer and
too high in winter, so the rows are T2 with a band of ±50%.

Two other figures are not used. A [column in the press](https://executivedigest.sapo.pt/em-2024-portugal-desperdicou-eletricidade-suficiente-para-abastecer-60-mil-casas-como-inverter-este-caminho/) has over 200 GWh for
2024 and gives no source. [Synertics](https://www.synertics.io/blog/100/curtailments-in-spain-and-portugal) has 213 GWh for 2023, but for all technical restrictions, and calls the
cuts of wind and solar practically zero.

### Rows without a published figure

For 18 rows no volume and no share was found: wind and solar in Bulgaria, Czechia, Estonia, Luxembourg, Moldova, Slovakia and
Slovenia, wind in Hungary, North Macedonia and Serbia, and solar in the south of Sweden (SE4). They keep their output from ENTSO-E, and their waste
is unpublished. Sweden's solar had a rate of 7% without a source until 2026-12-26, 0.3 GWh in the 30 days to the day before. The others had
1% to 3% until 2026-12-25, without a source too, 26 GWh in the 30 days to 24 December 2026. For Moldova
[a study of July 2026](https://watchdog.md/wp-content/uploads/2026/07/Studiu-energia-regenerabila.pdf) (section 6.3) says that no statistics exist.

**The Baltic countries' wind,** looked for again on 26 December 2026, has the count of one producer. Enefit Green, with wind farms in Estonia, Lithuania and Finland, kept 86 GWh of 2024 off the
market because the price was too low, beside 1,681 GWh of wind output ([report for the fourth quarter of 2024](https://public-docs.enefitgreen.ee/investorile/2024/Q4/vahearuanne-ENG.pdf), pp. 8 and 26). It does not divide them by country.
Its farms were limited for 960 hours in Finland, 349 in Estonia and 339 in Lithuania. No monthly figure of the company after May 2025 was found. The monthly
[overview by Lithuania's energy agency](https://www.ena.lt/uploads/NEL-generacija/2026/NEL-2026-05-generacija-20260603.pdf), the market report for 2025 by Lithuania's regulator (VERT) and the
[review of 2025 by Estonia's grid operator](https://elering.ee/sites/default/files/2026-02/2025%20turu%20kokkuv%C3%B5te.pdf) have no count. So the three countries' wind stays unpublished.

---

## Greece — the grid operator's plans for each day (used)

**Used for:** `greece-wind` and `greece-solar`, in `src/data/greece.json.ts`.

**Source:** every day the grid operator IPTO (ADMIE) puts two plans on [its website](https://www.admie.gr/en/market/market-statistics/detail-data), as workbooks: ISP2 late the evening before
and ISP3 around noon. The list of files is `https://www.admie.gr/getOperationMarketFilewRange?dateStart=…&dateEnd=…&FileCategory=ISP2ISPResults` (or `ISP3ISPResults`). It needs no key.
The first sheet has a row "Energy Surplus", in MW by the quarter-hour: below zero, it is what wind and solar plants have to leave out. ISP2 counts for the first twelve hours of the day and
ISP3 for the last twelve. The files go by Central European time, with 100 quarter-hours on the day in October when the clocks change, and their last column is the day's total in MWh.

**Checked** against the Green Tank, a think tank in Athens, which adds up the same files. It publishes a [bulletin on Greek electricity](https://thegreentank.gr/en/trends_electricity_en/) every month, about a month after its end. It adds up
the wind and solar output that plants were told to cut, from the schedules of the grid operator IPTO (ADMIE), in the way that the regulator does
([its method](https://thegreentank.gr/wp-content/uploads/2026/11/Methodology_Jan2026update_EN.pdf)). In GWh:

| Month | Cut | Month | Cut |
|---|---|---|---|
| November 2025 | [25.5](https://thegreentank.gr/en/2026/01/08/admie-nov25-en/) | May 2026 | [418.3](https://thegreentank.gr/en/2026/08/03/admie-june26-en/) |
| December 2025 | [4.2](https://thegreentank.gr/en/2026/02/02/admie-dec25-en/) | June 2026 | [298.3](https://thegreentank.gr/en/2026/08/03/admie-june26-en/) |
| January 2026 | [5.9](https://thegreentank.gr/en/2026/03/03/admie-jan26-en/) | July 2026 | [144.9](https://thegreentank.gr/en/2026/08/31/admie-july26-en/) |
| February 2026 | [208](https://thegreentank.gr/en/2026/03/31/admie-feb26-en/) | August 2026 | [158.6](https://thegreentank.gr/en/2026/09/30/admie-aug26-en/) |
| March 2026 | [195.8](https://thegreentank.gr/en/2026/04/29/admie-mar26-en/) | September 2026 | [158.2](https://thegreentank.gr/en/2026/11/02/admie-sep26-en/) |
| April 2026 | [475](https://thegreentank.gr/en/2026/06/03/admie-april26-en/) | October 2026 | [250.4](https://thegreentank.gr/en/2026/11/30/admie-oct26-en/) |

The loader's sum of the files gives each of the eleven months from December 2025 on to within 0.4 GWh, and 76.9 GWh for November 2026. (November 2025 was not tried.) Those twelve months come to 2,343 GWh. It was 899 in 2024 and 1,867 in 2025.

- **A plan, not a meter.** Both plans are made hours ahead, and what plants left out in the end can differ. The regulator counts the same way, the Green Tank writes.
- **The last 30 days** are the newest 30 with both plans, so today is in once ISP3 is out.
- **Wind or solar.** The bulletins do not say. The consultancy [Ricardo](https://www.ricardo.com/en/news-and-insights/industry-insights/renewable-curtailments-at-7-in-2025-mounting-pressure-on-greek-renewables-and-the-case-for-storage)
  puts the loss of 2025 at about 4% of what an average wind farm could have made, and 10% for a solar plant. On Ember's output for that year, 10.5 TWh
  of wind and 11.5 of solar, that is 0.44 and 1.28 TWh. So a quarter of the year's volume goes to wind and three quarters to solar. In the dark all of it is
  wind: 43.6 of the 2,394.5 GWh in the year to November 2026. That leaves 24% for wind by day. A month can be split differently.
- **Output** is ENTSO-E's (B19 and B16), and the volume does not depend on it. ENTSO-E leaves some builds without an answer. The rows then keep the output of an
  earlier build, and the note says up to which day.
- **To renew,** every month, for the yearly figure (`annualWasteTWh`) only: `npx tsx scripts/research/greece-lost-by-month.ts 2026-12` prints the month. Put it into `LOST_GWH`, take out
  the same month a year older, and set `DARK_GWH` to the sum of the parts in the dark.

**Changed on 2026-12-29:** T3 → T1b. Since 2026-12-25 the rows spread the Green Tank's monthly volumes evenly over the days, and took last year's month until the new one was out: 6.9 GWh for
the 30 days to 27 December 2026, where the plans have about 57 for the 30 days to the 28th. Until 2026-12-25 the rows were 3% of the wind and 2% of the solar output, rates without a source. They came to 0.64 TWh in the twelve months to
November 2026, about a quarter of the volume, and spread it over the whole year: 57 GWh in 30 days of December, a month in which 4.2 GWh was cut the year before.

---

## Italy's wind and solar — the regulator's yearly volumes (used)

**Used for:** the 14 rows `italy-*-wind` and `italy-*-solar`, in `src/data/entsoe.json.ts`.

ARERA's [report 301/2026](https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf), pp. 17 to 19, has the output that the grid operator Terna cut in 2025 on the high-voltage grids. It names two price zones for wind and one for
solar. The other zones share the rest in line with their output, which is our assumption.

| Price zones | Cut in 2025, GWh | Output in 2025, GWh | Share |
|---|---|---|---|
| Wind, Centre-South | 272 | 4,317 | 6.3% |
| Wind, South | 257 | 9,464 | 2.7% |
| Wind, the other five | 111 | 7,582 | 1.5% |
| Solar, Centre-South | 101 | 6,989 | 1.4% |
| Solar, the other six | 61 | 23,897 | 0.26% |

- **Output of wind:** [Terna's figures by region for 2023](https://www.regione.vda.it/statistica/pubblicazioni/annuari/annuario2025/SITE/12/13.PDF), scaled to the 21.4 TWh of 2025
  ([Terna's monthly report](https://anie.it/wp-content/uploads/2026/09/Terna-Rapporto_mensile_giugno-2026.pdf)). The Centre-South is Abruzzo, Campania, Lazio and Umbria, and the South is Basilicata,
  Molise and Apulia. ENTSO-E has nearly all of the wind. **Check:** the [sales on the day-ahead market in 2025](https://www.mercatoelettrico.org/Portals/0/Documents/Newsletter/20260116Newsletter.pdf)
  give the Centre-South 19% of the wind and the South 43%, and the table 20% and 44%.
- **Output of solar:** the same, scaled to 44.3 TWh, and then to the part that ENTSO-E has. That is 96% in the Centre-South and 65% in the other zones (August to November 2026), because
  many small plants are missing. The share multiplies ENTSO-E's output, so that is what it has to be a share of.
- **Causes.** Of the wind, 223 GWh was cut for congestion, 188 because there was more power than the country could take up, and 148 for planned works. Of the solar it was 58, 64 and 38.
- **No months.** The report has the year only, so the share is the same all year. For the spring of 2026 it has 224 GWh of wind and 182 of solar that was cut on holidays and weekends because there
  was too much power, more than in all of 2025. So 2026 will be higher, above all for solar.
- **Not in the rows:** small plants on the medium-voltage grids lost 52 GWh in 2025 and about 107 in the spring of 2026. The report gives neither their fuel nor their zone.
- **Earlier years:** 347.5 GWh of wind and 7.5 of solar in 2024, and 300.7 of wind in 2023 ([report 344/2025](https://www.arera.it/fileadmin/allegati/docs/25/344-2025-I-efr.pdf)).
- **To renew:** a new report each summer.

**Changed on 2026-12-25.** The rates before, 0.3% to 4.7%, split a national volume between the zones and the fuels by guesswork. On the output of 2025 they give 346 GWh of wind and 793 of
solar, where the regulator has 640 and 162.

---

## Kenya — the energy regulator's yearly statistics (used)

**Used for:** `kenya` (geothermal), from `PUBLISHED` in `src/data/published-volumes.json.ts`, and `kenya-wind`, in `src/data/statics.json.ts`.

EPRA's [Energy and Petroleum Statistics Report](https://www.epra.go.ke/sites/default/files/2026-09/Energy%20&%20Petroleum%20Statistics%20Report%202026.pdf) for the year to June 2026, pp. 18 and 19,
has 403.94 GWh of curtailed output, 39.6% less than the 668.70 GWh of the year before: 392.36 GWh of geothermal and 11.58 GWh of wind.

| Jul | Aug | Sep | Oct | Nov | Dec | Jan | Feb | Mar | Apr | May | Jun |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 63.7 | 48.8 | 38.2 | 41.9 | 37.3 | 15.3 | 23.9 | 9.1 | 11.6 | 28.7 | 36.8 | 48.6 |

- The chart labels the months MWh. They add up to the yearly total in GWh, so they are GWh. They are for geothermal and wind together, and the row
  takes geothermal's 97%.
- Geothermal plants let the steam off, mostly between midnight and 5 am. Wind farms are cut back when they reach the yearly energy in their contracts.
- **To update:** the report for the year to June 2027 is due about September 2027.

---

## Ontario's hydro — Ontario Power Generation's filings (used)

**Used for:** `ontario-hydro`, from `PUBLISHED` in `src/data/published-volumes.json.ts`.

The company books the water that it spills at its regulated stations because Ontario has more baseload supply than demand, and reports it to the
Ontario Energy Board.

- **Months of 2025, GWh:** January 5, February 0, March 48, April 131, May 398, June 84, July 33, August 12, September 20
  ([rate case EB-2025-0297, Ex. E1-2-1, p. 8, chart 2](https://www.rds.oeb.ca/CMWebDrawer/Record/945862/File/document)). The chart's label says MWh, but the months of
  2021 add up to the 1,882 GWh in the text.
- **Years, GWh:** 2016 4,269; 2017 5,225; 2018 3,224; 2019 3,304; 2020 4,315; 2021 1,882; 2022 1,592; 2023 977; 2024 350; 2025 751; forecast for 2026 1,099
  ([Ex. L-E1-ED-011, chart 1](https://www.rds.oeb.ca/CMWebDrawer/Record/939521/File/document)). So the last quarter of 2025 had 20.
- **First quarter of 2026:** none ([report for the quarter, p. 9](https://oeb.ca/sites/default/files/2026-Q1-OPG-PR-MDA-FS-FINAL.pdf)).
- **Not in it:** R.H. Saunders, the company's stations outside regulation, and other owners' stations.
- **To update:** the quarterly reports give the spill in TWh to one decimal place. Months come with the next filing.

---

## Dominican Republic — OC's monthly reports, through the press (used)

**Used for:** `dominican-republic`, by `src/data/dominican-republic.json.ts`.

The system's coordinator (OC) counts the wind and solar output that the grid did not take. Its reports could not be read from here, so the figures
are the ones that the press quotes.

| Period | GWh | Quoted by |
|---|---:|---|
| 2025 | 197.96 | [El Dinero](https://eldinero.com.do/369489/de-renovables-a-desechables-el-terrible-costo-de-tirar-energias-limpias-al-zafacon/) |
| January to May 2026 | 319.51 | El Dinero, the same article; [Diario Libre](https://www.diariolibre.com/opinion/agora/2026/06/30/la-integracion-renovable-y-el-sistema-electrico-dominicano/3585022) has 317.94 |
| March and April 2026, in the row above | 107.8 and 59.9 | [Diario Libre](https://www.diariolibre.com/economia/energia/2026/06/11/el-14--de-la-capacidad-de-generar-energia-renovable-se-desperdicia/3562779) |
| June and July 2026 | 58.42 and about 85 | [Energía Estratégica](https://www.energiaestrategica.com/es/notes/el-mapa-del-curtailment-en-latam-brasil-22-dominicana-14-y-chile-preve-77-menos-en-diciembre) |
| August 2026 | 60.58 | [Acento](https://acento.com.do/economia/republica-dominicana-necesita-ampliar-sus-redes-para-aprovechar-la-energia-renovable-9768632.html) |
| September 2026 | 22.52 | [Diario Libre](https://www.diariolibre.com/economia/energia/2026/10/27/el-aporte-de-energia-renovable-en-el-pais/3701650) |

- The row takes 546 GWh over the 273 days, in the shape of a typical solar day. The output is lost
  [at the hours of highest production](https://raizclimatica.com/el-desperdicio-de-energia-renovable-le-sale-caro-a-republica-dominicana/).
- No figure was found for October 2026 or later, and none for wind and solar apart. The row divides the energy by capacity: 1,700 MW of solar and
  482 MW of wind in June 2026 ([Diario Libre](https://www.diariolibre.com/economia/energia/2026/06/11/el-14--de-la-capacidad-de-generar-energia-renovable-se-desperdicia/3562779)).
- **Generation:** `GetGeneracionReprogramadaJSon` on `apps.oc.org.do`, hourly, for the whole system.

---

## India — Grid-India's daily counts and the published national totals (used)

**Used for:** India's 20 rows of wind and solar, by `src/data/india.json.ts`.

Grid-India tells wind and solar plants to hold back for three reasons. Its daily report on renewables counts the first two, in a table each:

1. the limits of the grid in real time;
2. emergencies, when there is too much supply ("TRAS Down");
3. a full line, where plants with only temporary access to the interstate grid (T-GNA) go first. These cuts are in neither table.

| GWh | Rajasthan | Gujarat | Karnataka | Madhya Pradesh | Andhra Pradesh | Tamil Nadu | Maharashtra | Telangana | Together |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| December 2025 | 0.7 | 0.4 | 0.1 | 0.1 | 0.1 | 0 | 0 | 0 | 1.3 |
| January 2026 | 12.0 | 24.9 | 1.5 | 1.2 | 1.0 | 0.6 | 0.3 | 0 | 41.5 |
| February | 4.8 | 20.0 | 1.4 | 1.4 | 0.8 | 0.8 | 0 | 0.2 | 29.4 |
| March | 105 | 160 | 32.1 | 29.0 | 22.9 | 7.7 | 0 | 0 | 357 |
| April | 343 | 297 | 35.6 | 39.6 | 28.0 | 10.0 | 1.0 | 0 | 754 |
| May | 431 | 313 | 48.9 | 53.1 | 34.8 | 15.0 | 3.7 | 0 | 900 |
| June | 196 | 204 | 34.5 | 24.3 | 21.9 | 28.0 | 2.0 | 0 | 511 |
| July | 229 | 361 | 72.6 | 37.9 | 34.7 | 54.6 | 48.4 | 0 | 838 |
| August | 295 | 257 | 61.3 | 28.8 | 30.9 | 38.8 | 22.2 | 0 | 734 |
| September | 92.7 | 268 | 31.6 | 21.1 | 16.8 | 22.0 | 6.4 | 0 | 458 |
| October | 124 | 114 | 14.9 | 11.0 | 9.9 | 3.2 | 0 | 0.1 | 277 |
| November | 483 | 256 | 68.4 | 43.7 | 60.9 | 12.3 | 77.1 | 1.5 | 1,003 |
| **Twelve months** | **2,318** | **2,275** | **403** | **291** | **263** | **193** | **161** | **1.7** | **5,906** |

**The eight states** have both tables, from 1 December 2025 to 30 November 2026 as above: 1,630 GWh in the first and 4,277 in the second.

- **The first table** has a row for each state, for plants on the state's own grid. The relay ([`docs/ops/bangalore-nldc-relay.md`](ops/bangalore-nldc-relay.md)) reads them into `data/historical/india-nldc-remc-vre-daily.csv`.
- **The second table** has the pooling stations of the interstate grid, since 25 May 2025. `scripts/relay/parse_tras_down.py` reads them from the texts of the reports into `data/historical/india-nldc-tras-down-daily.csv`,
  and has the list of the stations and their states. The report does not name the states: each station is placed where it stands, and a plant over the border can be connected to it.
- **Days without a figure** are taken to be like the others: those of the same month in the table above, and those of the same 30 days on the rows. Each state has a count for 333 to 352 of the 365 days in either table.
- **Checks.** For April to June 2026 the first table has 473.0 GWh of solar and 111.8 of wind here, and CREA counted 473 and 112. The second has 1,284 and 212 as printed, and CREA counted
  [1,286 and 211](https://energyandcleanair.org/wp/wp-content/uploads/2026/07/Q1-2026-27-India-Energy-Snapshot.pdf). Of 559 days in the second table, all but three add up to the report's own sums within 1 GWh or 5%, with what rounding took from the lines shared out by power. With the errors below left out or put right, the quarter has 1,269 and 190.
- **Repeated figures.** Some reports repeat an earlier day's cuts to the last digit. In the first table the loader does not count such a line, nor a whole table that was printed before. The three regional grids (north, west and south) fill in
  their parts of the second table apart, and a part with the same power at every station as on an earlier day has no count. Those are 20 parts, 99 GWh, among them the west from 5 to 9 June 2026 and the north on 26 September.
- **An error of the report.** On 8 July 2026 it has 463.82 GWh at Neemuch, where the cut was 128 MW at most, and its sum has them too. Energy that the power could not have made in 24 hours is left out: 30 figures on 12 days, 43 GWh apart from this one.
  When what is left out of a state is more than a fifth of the rest, the state has no count for that day, and nor has one with a station whose figures cannot be read, when the other lines do not make the sum. That is so on 13 days, for one to four states.
- **Lines the wrong way round.** On 21 June 2026 and on nine days from 29 October to 8 November the report has the figures of Khavda, India's largest solar park, on the line of Khandwa, its neighbour in the table: 5,065 MW at Khandwa on 8 November, which never had more than 513 MW
  on other days. Khandwa is in Madhya Pradesh and has solar plants only, so wind on its line gives the mix-up away, and the parser puts the two back. That moves 51 GWh to Gujarat. On 21 March and 30 June 2026 Khavda's wind and solar are exchanged, which the parser puts back too.
- **Others count a little less.** [JMK Research](https://jmkresearch.com/monthly-renewable-sector-update-utility-scale-solar-wind/monthly-re-update-august-2026/) has 1,166.52 GWh for July 2026, which can only be with the 463.82. That was on this site from 25 to
  30 December 2026. It has 667.76 for August, where the reports add up to 709, and 21.07 for Karnataka in
  [September](https://jmkresearch.com/96-9-gw-of-solar-and-21-7-gw-of-wind-capacity-affected-by-curtailment-in-september-2026/), which is the sum here without the 25th. Its [November](https://jmkresearch.com/monthly-renewable-sector-update-utility-scale-solar-wind/monthly-re-update-november-2026/), 824.74,
  fits the 25 reports of that month (829). The table above has 1,003, with the five missing days taken like the others.
- **The states' own reports.** Maharashtra's (MSLDC, `india-maharashtra-sldc-curtailed-daily.csv`) have 33.3 GWh in 15 months between January 2025 and June 2026. The first table has 36.7 for the same months, and 12 of the 15 are
  within 0.1 GWh. Rajasthan's event reports (RRVPNL, `india-rajasthan-rrvpnl-curtailed-events.csv`) have 52.3 GWh for January to May 2026, and the first table has 168.3. The site showed these two until December 2026.

**`india-grid-india`, "India, other cuts",** has what is published beyond the two tables, 6.5 TWh a year:

| | Published, GWh | In the two tables | On this row |
|---|---:|---:|---:|
| April 2026, solar | 2,417 | 690 | 1,727 |
| May, solar | 3,235 | 759 | 2,476 |
| June, solar | 2,481 | 390 | 2,091 |
| January to March, interstate plants | 470 | 299 | 171 |

- April to June is the [government's answer](https://www.energetica-india.net/news/india-curtails-8133-gwh-of-solar-power-in-april-june-amid-grid-constraints) to the Rajya Sabha of 28 July 2026, with all three kinds of cut. It has no wind: CREA's 323 GWh of wind in the quarter are from the two tables.
- January to March is from [Ember](https://ember-energy.org/latest-insights/transmission-gaps-are-beginning-to-constrain-indias-rapid-renewables-integration/), which leaves out the plants on the states' grids. So only the second table is taken from it.
- **Nothing is published for July to December.** The year is the sum of the other months, a lower bound, and the 30 days are unpublished when more than half of them are in these six. The same answer to parliament has
  [about 6,900 GWh of solar](https://www.opis.com/resources/energy-market-news-from-opis/india-approves-floating-solar-scheme-with-mandatory-storage-amid-rising-curtailment/) for the year to March 2026, without the months, so the winter is probably far too low. Prayas (Energy Group) estimates
  [16,038 GWh of solar and wind for January to August 2026](https://www.businesstoday.in/industry/story/bt-big-story-wasted-green-power-and-rising-coal-define-indias-energy-paradox-573137-2026-12-15), where the rows here have 10,632.
- Another answer to parliament, of 22 December 2026, has [686.10 GWh for the year to March 2026](https://currentaffairs.decodecivils.com/current-affairs/2026-12-24/grid-curtailed-686-million-units-of-solar-wind-power-in-2025-26-VuU8olqieVjY0W6RAyoKZQBX/),
  462.65 of solar and 223.45 of wind. That is near the first table alone, which has 514 GWh for Gujarat, Maharashtra and Rajasthan.

**The other 11 rows** show their output and no waste. The first table has next to no cuts there. The second has no station there but Raipur in Chhattisgarh, with 2.2 GWh in June 2026. That is not taken as a zero, because plants with temporary
access are in neither table. Until December 2026 the rows without a count took 1% to 5% of the output, credited to "Ember India 2024". No document with such rates was found.

**Output** is from the daily sheets of the Central Electricity Authority (CEA), `india-*-gen-daily.csv`. They stand still at 15 October 2026, because
`scripts/relay/accept_india_gen_daily.py` refuses the relay's copies: those end earlier, and have a date's Excel number in place of an energy. So the 11 rows and the national one read as stale. The eight states with a count show the output of a
year instead.

**To update:** the relay brings both tables every day. A new answer to parliament, or a new figure from Ember for the interstate plants, goes in `ALL_SOLAR_CUTS_GWH` or `INTERSTATE_GWH`. The log of `colombia-relay-pull.yml` names
a station that the parser does not know: add it to `STATIONS`.

---

## Lake Kariba — the Zambezi River Authority's daily table (read by hand)

**Used for:** `zimbabwe` (zero, in `src/data/statics.json.ts`) and the note of `zambia` (unpublished).

The authority's [table](https://www.zambezira.org/hydrology/kariba-reservoir-data) has the water spilled at the dam every day of the current month. It was zero from 1 to 6 December 2026, when
live storage fell from 27.5 to 26.7%. The lake was 6.7 to 5.3% full on the same days of 2025 and 3.4 to 1.9% in 2024. It
[last spilled around 2014](https://financialinsight.africa/fiz/articles/184/energy/zambia%27s-power-crisis-exposes-fatal-flaw-in-water-management). Kariba South is Zimbabwe's only large hydro station. Zambia
also has dams on the Kafue and at Victoria Falls, for which no spill figure was found.

The site resets connections from this project's cloud environment, so nothing reads it on a schedule.

---

## Hawaii — Hawaiian Electric's curtailment workbook (used)

**Used for:** `hawaii-oahu`, `hawaii-maui` and `hawaii-island`, in `src/data/statics.json.ts`.

The [workbook](https://www.hawaiianelectric.com/documents/about_us/key_performance_metrics/historical/historical_03_curtailment.xlsx) has the output that plants could have given and the grid did not take, by the quarter. The company's
[page](https://www.hawaiianelectric.com/about-us/performance-scorecards-and-metrics/renewable-energy) says that it is an estimate, what the plants could have produced less what the grid took. Read on 2026-12-29, sheets 3D, 3E and 3G:

| GWh | 2023 | 2024 | 2025 (used) | January to September 2026 |
|---|---:|---:|---:|---:|
| Oahu | 21.9 | 28.8 | 15.8 | 11.3 |
| Maui | 45.0 | 36.4 | 10.7 | 10.9 |
| Hawaii Island | 1.6 | 1.9 | 3.1 | 1.4 |

- **Maui's 2026 is uncertain:** the second and the third quarter have the same figure, 3,358.2 MWh. One of them may be a copy, so the rows stay on the calendar year 2025.
- **Until 2026-12-29** the rows had the figures for 2024, with 25.2 GWh for Oahu, as the workbook was read on 2026-05-09. It has 28.8 for that year now.
- **Wind or solar:** the workbook has no split. By the company's [report on the renewable portfolio standard for 2025](https://www.hawaiianelectric.com/documents/clean_energy_hawaii/rps_report_2025.pdf) wind farms made 241 GWh on Oahu, 191 in Maui County and 145 on Hawaii Island, and large solar plants
  664, 114 and 131. So 27%, 63% and 53% of the loss count as wind. That part is spread evenly over the day, because no hours are given, and the rest follows a typical solar day.

---

## Spain's islands — the grid operator's monthly figures of what their grids could not take (used)

**Used for:** `canary-islands-wind`, `canary-islands-solar` and `balearic-islands-solar`, by `src/data/spain-island-losses.json.ts`.

Red Eléctrica (REE) runs the islands' grids. It publishes how much renewable output they could not take (*energía renovable no integrable*, ERNI): by its
[definition](https://api.esios.ree.es/documents/3916/download?locale=es) (p. 3) the available output less the real output, over the periods for which it told a plant to
produce less. The available output is its own best estimate for now. Wind, solar, biogas and renewable waste count. There are two kinds of document:

- **By grid node, in MWh, each month.** Only what was lost to the limits of the grid. [The newest month](https://api.esios.ree.es/documents/3387/download?locale=es) was November 2026 on 26 December. The older ones have addresses of their own:
  [June](https://api.esios.ree.es/documents/3551/download?locale=es), [July](https://api.esios.ree.es/documents/3587/download?locale=es), [August](https://api.esios.ree.es/documents/3585/download?locale=es) and [December 2025](https://api.esios.ree.es/documents/3753/download?locale=es), [January](https://api.esios.ree.es/documents/3849/download?locale=es), [February](https://api.esios.ree.es/documents/3915/download?locale=es), [June](https://api.esios.ree.es/documents/4244/download?locale=es) and [October 2026](https://api.esios.ree.es/documents/4477/download?locale=es).
  [March](https://api.esios.ree.es/documents/4014/download?locale=es), [April](https://api.esios.ree.es/documents/4079/download?locale=es), [May](https://api.esios.ree.es/documents/4212/download?locale=es), [July](https://api.esios.ree.es/documents/4279/download?locale=es),
  [August](https://api.esios.ree.es/documents/4315/download?locale=es) and [September 2026](https://api.esios.ree.es/documents/4348/download?locale=es) were found by their numbers later that day. September to November 2025 are still missing.
- **As a share of what could have been produced, by island system.** What was lost to the grid's limits and to the balance of supply and demand, as charts without figures. Three editions were
  found, each with 13 months: [May 2024 to May 2025](https://api.esios.ree.es/documents/3254/download?locale=es), [January 2025 to January 2026](https://api.esios.ree.es/documents/3850/download?locale=es) and [February 2025 to February 2026](https://api.esios.ree.es/documents/3916/download?locale=es).
  `scripts/calibration/ree-island-shares.py` measures the bars. The months that are in more than one edition agree to 0.03 points.

**Balearic Islands: the count.** The charts show no loss for balance there, so the count has all of it. In every month read it was all on Menorca. The loader reads the newest month at every
build and holds its daily average for the last 30 days. The page [`balearic-islands-solar`](validation/balearic-islands-solar.md) has the months: 0.01 to 0.2 GWh in those of 2025 and 0.4 to 5.4 in
those of 2026. In November 2026 it was 4.5 GWh, four fifths of the renewable output that was scheduled on Menorca. For a year the row states 27.7 GWh, the sum of the twelve
months from December 2025 to November 2026. (It said 31 for a few hours, twice the 15.5 of the six months that had been found.)

**Canary Islands: the share.** Nearly all of the loss there is for balance, which the count leaves out. Per cent of what could have been produced:

| | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2024 | | | | | 10.0 | 10.3 | 7.4 | 6.7 | 8.1 | 6.4 | 2.6 | 5.7 |
| 2025 | 10.9 | 10.6 | 13.3 | 19.4 | 18.3 | 19.0 | 17.7 | 13.7 | 15.8 | 14.3 | 11.3 | 9.8 |
| 2026 | 13.1 | 17.9 | | | | | | | | | | |

- **Use:** each day of REE's output (REData) takes the share of its month in the latest year with a figure, for wind and solar alike. The loss is output × share / (100 − share).
- **Check:** a study for Gran Canaria's island council has [215 GWh in 2025](https://www.energias-renovables.com/almacenamiento/gran-canaria-no-podr--aprovechar-la-20260918),
  19.2% of what that island could have produced. The average of REE's twelve months for Gran Canaria is 19.2% too.
- **A year:** with [REData's](https://apidatos.ree.es/en/datos/generacion/estructura-generacion) output of each month (1,373 GWh of wind and 462 of solar), the shares of 2025 come to 325 GWh, 244 of
  wind and 81 of solar. The rows state these for the year, since their 30 days have the share of one or two months.
- **Used until 2026-12-26:** 15% on every day, after the islands' government said in October 2026 that [more than 15%](https://www3.gobiernodecanarias.org/noticias/?p=201627)
  is lost, without a method or a period. The twelve shares in use come to 15.3% on average.
- **To renew:** measure the next edition of the charts. REE's API may have newer shares, but it needs a [token](https://www.esios.ree.es/en/token), which is free.

---

## Italy's run-of-river hydro — the regulator's report (used)

**Used for:** `italy-hydro`, in `src/data/statics.json.ts`.

ARERA's [report 301/2026](https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf), p. 18, has the run-of-river output that the grid operator (Terna) turned down: 52 GWh in 2025 and 33 in 2024. Of
the 52, 48 were for more generation than the grid could absorb, and 50 were in the North zone. It gives no months. Its wind and solar are in "Italy's wind
and solar" above.

---

## Salto Grande — the dam commission's yearly reports (used)

**Used for:** `uruguay-hydro` and `argentina-hydro`, in `src/data/statics.json.ts`.

The dam on the Uruguay river belongs to Argentina and Uruguay in equal parts. The commission that runs it (Comisión Técnica Mixta, CTM) reports the
energy that its turbines could have made from the water that it spilled (*energía turbinable vertida*), which leaves out the water that they could not
have taken.

| Year | GWh | Report |
|---|---:|---|
| 2017 | 437 | [2017](https://saltogrande.org/pdf/Memoria%20Gestion%20Anual%202017%20SG.PDF): 437,167 MWh, most of it from March to May |
| 2019 | 132 | [2019](https://saltogrande.org/pdf/Memoria_Gestion_2019.pdf) |
| 2020 | 7 | [2020](https://saltogrande.org/pdf/Memoria_Gestion_2020.pdf) |
| 2022 | about 230 | [2022](https://www.saltogrande.org/pdf/Memoria_Gestion_2022.pdf), p. 36 |
| 2024 | about 1,200 | [2024](https://saltogrande.org/memoria_gestion/2024/Memoria_Gestion_2024.pdf), p. 38 |

- **Mean:** 401 GWh, so 200.6 GWh a year for each country. It is spread evenly over the year, because only the report of 2017 has months.
- **Missing:** the reports of 2018 and 2023 did not load on 2026-12-25, and none was found for 2021 and 2025.
- **To update:** add the new report's year to the mean. They come out in the year after.
- **Not used:** the hydro energy that Uruguay's [energy balance](https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/anuario-estadistico-nacional-2025-vol-102/45-energia/4513-balance)
  counts as "not used", 380 ktoe in 2024 (4.4 TWh). It does not say how that is counted, and it probably includes water that no turbine could have
  taken. The Latin American energy organisation's [report of June 2025](https://www.olacde.org/wp-content/uploads/2025/06/Vertimientos-de-energia-renovable-OLADE_Jun20.pdf)
  repeats the balance's total for the country, 4,906 GWh with wind and solar.

---

## Yearly output of whole fleets (used)

**Used for:** the markers in `src/lib/tso-grid-markers.ts`, which show a country's yearly output next to "waste unpublished".

- **Table:** `data/national-generation.json`, from Ember's [yearly electricity data](https://ember-energy.org/data/yearly-electricity-data/) (CC BY 4.0) of 1 December 2026, with 209 countries and territories. For most of the
  large ones the latest year is 2025. `scripts/research/national-generation.ts` reads Ember's file and writes the table. There is no geothermal column, so those fleets take
  "other renewables", which for these countries is geothermal.
- **One figure is left out:** Kuwait's wind since 2022. It is more than the 10 MW in the same file can make.
- **Repeated figures:** for some countries the file has the same figure for two years or more, such as Laos's hydro (40 TWh in 2023 and 2024) and Italy's
  geothermal (5.67 TWh in 2024 and 2025). The year shown is the latest of them, though the count may be older.
- **Until 2026-12-26 the table came from Our World in Data,** which takes most of it from Ember, up to 2024. It had 2.51 TWh of solar for the Democratic Republic of the Congo, where Ember has 0.16.
- **Japan's geothermal, 3.9 TWh:** the table has none. The figure is the [ministry's](https://www.meti.go.jp/press/2026/04/20260414001/20260414001-1.pdf) for the year to March 2025.
- **Mexico's geothermal, 3.5 TWh in 2024:** from [IEA Geothermal](https://www.iea-gia.org/our-members/mexico), for the same reason.
- **Which fleets have a marker:** every solar, wind, hydro or geothermal fleet of 1 TWh a year or more, with a figure from 2020 or later, in a
  country that has no other row of that kind. `tests/data/national-fleets.test.ts` checks it. It also checks that every country and territory in the
  table has a row. Until 2026-12-26 it looked only at countries that had one, so that nobody saw that 14 had none.

---

## Yearly output beside a loss (used)

**Used for:** the 50 rows of `FLEETS_WITH_LOSS` in `src/lib/yearly-output.ts` (since 2026-12-27). They have a loss, and no series of the output behind it. A year's output gives a measure of the loss.
It is of another period, so it makes no share. A share lost is the loss over loss and output together, the way that [NREL](https://nrel.gov/docs/fy21osti/74176.pdf) defines a rate of curtailment.

- **The whole country, 33 rows:** the table of the section above. Honduras takes wind and solar together, because its loss is of both.
  Some losses are of fewer plants than the output: Argentina's and Uruguay's hydro rows count one dam, Italy's run-of-river plants, Nepal's 18 private
  plants, and Cyprus's the plants on the distribution grid. So the site calls the figure the country's output, not the output of these plants.
- **A part of a country, 17 rows:** its own figure, with `partOfCountry` set. They follow below.
- **Cabo Verde, 2025:** the 89.2 GWh of Cabeólica's four wind farms, whose loss the row has (see "Small grids and missing territories").
- **Great Britain, 2025:** 25.16 TWh from the wind farms on Scotland's main grid and 43.53 TWh in England and Wales, all 17,520 half hours of NESO's
  [metered wind output](https://api.neso.energy/api/3/action/package_show?id=monthly-operational-metered-wind-output) (NESO Open Data Licence). The file for this year cannot stand
  beside the loss of the last 30 days: on 26 December 2026 it ended on the 14th.
- **Northern Ireland, 2025:** 4,073 GWh of renewable output, 72% of it wind and 6% solar
  ([Department for the Economy](https://www.economy-ni.gov.uk/news/electricity-consumption-and-renewable-generation-northern-ireland-year-ending-december-2025)).
- **Alberta, 2025:** 14,393 GWh of wind and 3,464 of solar (AESO, [Annual Market Statistics](https://www.aeso.ca/assets/Annual-Market-Stats-2025.pdf), tables 6 and 8).
- **Ontario's hydro, 2025:** 38.1 TWh (Ontario Energy Board, [supply mix](https://www.oeb.ca/sites/default/files/2025-supply-mix-data-update.pdf)).
- **Sichuan's hydro, 2025:** 382.8 TWh, from Ember's [monthly file by province](https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_chn_subnational_generation_monthly.csv).
- **Eight Indian states, 2025:** wind and solar, 61.5 TWh in Gujarat, 18.1 in Maharashtra, 64.3 in Rajasthan, 17.1 in Andhra Pradesh, 35.1 in Karnataka, 13.1 in Madhya Pradesh, 42.7 in Tamil Nadu and 7.3 in Telangana, from Ember's
  [monthly file by state](https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_ind_subnational_generation_monthly.csv).
- **Hawaii, 2025:** wind farms and large solar plants, 905 GWh on Oahu, 306 in Maui County and 276 on Hawaii Island (Hawaiian Electric,
  [report on the renewable portfolio standard](https://www.hawaiianelectric.com/documents/clean_energy_hawaii/rps_report_2025.pdf), p. 4).
- **Murmansk's wind, 2025:** 442.7 GWh (see "Russia: the wind farm near Murmansk").
- **Orkney's wind, 2019:** 68 GWh, from the 23 turbines that the loss is of, in the same year (see "Small grids and missing territories").
- **To update:** once a year, when the reports for the last year are out.

---

## Yearly output without a loss (used)

**Used for:** the rows that have neither a loss nor a series of the output. A year's output is all there is to show, and until 2026-12-27 they showed nothing.

**From Ember's table** (see "Yearly output of whole fleets"), in `FLEETS_WITHOUT_FEED` of `src/lib/yearly-output.ts`: solar in Vietnam (33.8 TWh in 2025), Israel (13.3 in 2025) and Jordan (6.1 in 2024), and the Dominican Republic's
wind (1.4 in 2025). Malta, Kosovo, Montenegro's solar and Nicaragua take it only until their feeds have hours: ENTSO-E had none for the first three in December 2026, and Nicaragua's needs seven whole days.

**From other sources,** mostly in `src/lib/tso-grid-markers.ts`:

| Row | Output | Source |
|---|---|---|
| British Columbia, hydro | 58.2 TWh in 2025 | Worked out from [Statistics Canada, 16 October 2026](https://www150.statcan.gc.ca/daily-quotidien/261016/dq261016b-eng.htm): 6.1 TWh more than in 2024, or 11.7%. With the rounding of both numbers it is 57.5 to 58.9 |
| Newfoundland and Labrador, hydro | 39.6 TWh in 2022 | 98% of 40.4 TWh ([federal overview](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-newfoundland-labrador.html)) |
| Manitoba, hydro | 31.0 TWh in the year to March 2025 | [Manitoba Hydro](https://www.hydro.mb.ca/docs/corporate/annual_report_2024_25.pdf), pp. 26 and 42. No figure for wind |
| Sarawak, hydro | 25.06 TWh in 2023 | [Sarawak Energy](https://sustainability.sarawakenergy.com/wp-content/uploads/2025/04/SEB-ASR23-SR23-FINAL.pdf) |
| Russia's wind farms without Murmansk's | 5.198 TWh in 2025 | The system operator: see "Russia: the wind farm near Murmansk" |
| Saskatchewan, wind | 2.738 TWh in the year to March 2026 | [SaskPower](https://wcms.saskpower.com/-/media/saskpower/about-us/reports/report-annualreport-2025-26.pdf), pp. 4 and 30 |
| New Brunswick, hydro | 2.175 TWh in the year to March 2026 | [NB Power](https://nbpower.com/media/1494210/2025-26-nb-power-annual-report-en-final.pdf), p. 56. No figure for wind |
| Nova Scotia, wind with a little tide and sun | 1.14 TWh in 2022 | 13% of 8.8 TWh ([federal overview](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-nova-scotia.html)) |
| Prince Edward Island, wind with a little sun | 0.49 TWh in 2022 | [Federal overview](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-prince-edward-island.html) |
| Hong Kong, solar on CLP's grid | 0.375 TWh in 2024 | Ember's 0.391 for Hong Kong, less about 0.016 on HK Electric's grid |
| Northwest Territories, hydro | 0.24 TWh in 2022 | 75% of 0.32 TWh ([federal overview](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-northwest-territories.html)) |
| El Paso Electric, wind | 115 GWh in 2025 | [Form EIA-923](https://www.eia.gov/electricity/data/eia923/): Macho Springs, its only wind farm of 1 MW or more |
| Andorra, hydro | 88 GWh in 2024 | [IRENA](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf), p. 14 |
| Liechtenstein, hydro | 63.2 GWh in 2025 | [Statistikportal](https://www.statistikportal.li/de/publikation/energie-2025/2025/01/v-1/p47682/pdf) |
| Palau, Micronesia, Marshall Islands, Tuvalu: all renewables | 29, 12, 4 and 2 GWh in 2024 | [IRENA](https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jul/IRENA_DAT_RE_Statistics_2026.pdf), p. 9. Of Micronesia's, 1 GWh is hydro |
| San Marino, solar | 16.8 GWh in 2022 | [Great and General Council](https://www.consigliograndeegenerale.sm/on-line/home/documento17152531.html) |
| Hong Kong Electric, wind and solar | 15.9 GWh in 2025 | [Sustainability report](https://www.hkelectric.com/documents/en/CorporateSocialResponsibility/CorporateSocialResponsibility_CDD/Documents/SR2025E.pdf) |
| Wallis and Futuna, solar and a little hydro | 3.6 GWh in 2024 | 12.9% of 27.6 GWh ([IEOM](https://www.ieom.fr/IMG/pdf/rapport-annuel-wf-2024-2.pdf), p. 11) |
| Associated Electric Cooperative, solar | 3 GWh in 2025 | [Form EIA-923](https://www.eia.gov/electricity/data/eia923/): Maple City, its only solar farm of 1 MW or more |
| Monaco, solar | 2.2 GWh in 2022 | [Transparency report](https://unfccc.int/sites/default/files/resource/BTR%201_Monaco.pdf), p. 36 |

- **Years that begin in April** are stored under the year in which they begin: Saskatchewan's and New Brunswick's as 2025, Manitoba's as 2024.
- **Timor-Leste and the Northern Mariana Islands** are in the table of "Small grids and missing territories".
- **No output found, six markers:** Nunavut runs on diesel. The line between Central America's grids (`guatemala-siepac`) has no plants of its own. Sabah has no published figure. The Northern
  Territory and the Pilbara share a row, and no figure for both was found. Iraq's 0.61 TWh of solar are not divided between the federal grid and Kurdistan's.
- **No wind farm to show, twelve rows:** see "US grids without a published volume".
- **To update:** once a year. The federal overviews of Canada's provinces stop at 2022. Statistics Canada's monthly tables have newer figures, but not from a page that could be read here.

---

## Hydro fleets: where a spill figure was looked for

Looked for in December 2026, for countries whose hydro has a marker without a waste figure. Nothing below has a volume or a rate of usable water
spilled. The pages of these countries in `docs/validation/` point here.

**Reports read**

- **United States:** the Bonneville Power Administration's 2026 White Book, and the Northwest Power Council's report 2026-2. The spill for fish on the Columbia
  and the Snake is a legal duty, so it would not count as waste.
- **India:** the Central Electricity Authority's Review Book for 2024-25, its first 100,000 characters.
- **France:** the grid operator's (RTE) report on the first half of 2026.
- **Sweden:** Svenska kraftnät's hydro report for 2026, and the industry's weekly report (Energiföretagen) for week 48 of 2026.
- **Vietnam:** the industry ministry [wrote](https://moit.gov.vn/tin-tuc/phat-trien-nang-luong/nsmo-lam-viec-voi-cac-don-vi-phat-dien-ve-huy-dong-cong-suat.html) that 82 to 91 of
  122 reservoirs were spilling in early November 2025. It gives no volume.
- **Bhutan:** the corporate profile for 2024 of Druk Green, which runs the big stations.
- **Panama:** the regulator's [statistics for 2025](https://asep.gob.pa/wp-content/uploads/electricidad/estadisticas/2025/segundo_semestre/oferta.pdf).
- **Albania:** the regulator's [report for 2025](https://mail.ere.gov.al/images/files/2026/07/14/RAPORTI_VJETOR_2025.pdf), its first 100,000 characters of about 120,000.
- **Costa Rica:** the operator's [report for 2025](https://apps.grupoice.com/CenceWeb/documentos/3/3008/28/Informe%20Anual%202025.pdf).
- **Romania:** Hidroelectrica's [report for 2023](https://bvb.ro/infocont/infocont24/H2O_20240430120503_H2O-RO-Raport-anual-2023.pdf), its first 100,000 characters of more than 120,000.
- **Portugal:** EDP's [statement for 2025](https://edp.com/sites/default/files/document/2026-07/Declaracao_Ambiental_2025_C%C3%A1vado-Lima.pdf.pdf) on its dams on the Cávado and the Lima, likewise.
- **Uganda** has the most to go on, and still no volume. In the year to June 2025 the dam at Isimba declared 165 MW on average and was called for 121, and Karuma declared 500 and later 300 MW and was called for
  69 to 294 ([the utility's report](https://uegcl.com/wp-content/uploads/2026/01/UEGCL-Annual-Report-2025-Print-web.pdf), pp. 31-32), which its head puts down to low demand. The Auditor General has
  [30% and 72%](https://uegcl.com/uegcl-in-press/auditor-general-raises-red-flags-over-power-stations/) of what Karuma and Isimba declared. But [floating weeds, faults and repairs](https://www.monitor.co.ug/uganda/business/markets/electricity-sector-takes-two-steps-back-for-one-in-front-5445124)
  held both dams back too, and nobody says how much each of these did. In 2026 there was no surplus left: in November the country's firm capacity was
  [9.5 MW above its peak](https://nilepost.co.ug/news/384715/parliament-raises-alarm-over-180mw-karuma-capacity-offline). In the year to June 2026 the utility sold
  [4.83 TWh](https://businesstimesug.com/uegcl-profit-jumps-274-to-shs93-billion-as-electricity-sales-surge/), a third more than the year before. Look at its next report.
- **Venezuela:** Guri's spillways opened in July 2026, because turbines were out of service ([a column](https://lapatilla.com/2026/07/12/nelson-hernandez-que-nos-dice-la-cota-del-embalse-guri-en-2026/)). It gives no volume, and water that no working turbine could
  have used does not count here.

**Web searches without a usable result:** Angola, Australia (Tasmania), Austria, Bolivia, Bosnia and Herzegovina, Bulgaria, Croatia, Finland, Ghana, Guatemala, Honduras,
India's NHPC, Japan, Kazakhstan, Latvia, Mexico, Pakistan, Portugal, South Korea, Spain, Sudan, Switzerland, Türkiye, Ukraine and Vietnam. Nor for the geothermal plants of Indonesia.

**Not looked for yet:** all the others, among them Iran. More countries with hydro are in the next sections.

---

## Japan's areas — when each one fills its file in (used)

All ten grid operators publish the same columns by the half hour: demand, output by source, and the wind and solar that they turned down. Seen in
their files and pages on 26 December 2026, and in the site's archive since June:

- **Hokkaido** writes the rows of the whole month in advance, with empty cells. On 26 December the [December file](https://www.hepco.co.jp/network/con_service/public_document/supply_demand_results/index.html)
- **Kansai** ended the lines of its [November 2026 file](https://www.kansai-td.co.jp/interchange/denkiyoho/area-performance/eria_jukyu_202611_06.csv) with a bare carriage return, while the December file has usual line ends (read on 27 December 2026). The site read November as empty.
  had numbers to 23:30 on Sunday the 20th. The page gives no schedule. In the archive, `japan-hokkaido-solar` and `-wind` rise only on Mondays and Tuesdays, so the file seems to be
  filled in once a week, up to Sunday. The file of a new month comes with the first update of that month: on 7 September, 5 October, 2 November and 7 December, all Mondays.
- **Hokuriku** also writes the rows in advance, and [fills them in within an hour](https://www.rikuden.co.jp/nw/denki-yoho/results_jyukyu.html).
- **Tohoku** has a file for each day, with empty rows for the half hours to come. It [puts a month into one file](https://setsuden.nw.tohoku-epco.co.jp/download.html) late in the next
  one, and the daily files of that month go: August's were gone by 28 September and November's by 25 December.
- **The other areas'** files end with the newest half hour, one or two hours old. Okinawa's server has refused the site's requests since 9 October.

Until 27 December 2026 the site read the empty rows as half hours without a loss. On 18 October `japan-hokkaido-solar` had 0.7 GWh for 30 days, and 1.6 GWh a day later, when a
week had been filled in.

---

## South Korea — the power exchange's counts, through the National Assembly (used)

**Used for:** `south-korea-solar`, `south-korea-wind` and `jeju`, in `src/data/published-volumes.json.ts`.

The Korea Power Exchange (KPX) runs the grid and counts the output that it tells plants to stop (*chullyeok jeeo*, output control). It has no page with the
mainland's counts. They become public when members of the National Assembly ask for them.

| Period | Mainland solar, MWh | Mainland wind, MWh | Jeju wind, MWh | Jeju solar, MWh | Source |
|---|---:|---:|---:|---:|---|
| 2023 | not read | not read | 26,201 | 9,357 | [Solutions for Our Climate, October 2025](https://content.forourclimate.org/files/research/aunioBf.pdf), table 1, p. 4 |
| 2024 | 7,899 | 157 | 9,370 | 2,570 | the same table |
| January to June 2025 | 64,057 | 8,249 | 0 | 0 | the same table |
| 2025 | about 65,000 | not named | 0 | 0 | the energy ministry to a member, released on 22 April 2026: [Herald Business](https://biz.heraldcorp.com/article/10723255), [E2 News](http://www.e2news.com/news/articleView.html?idxno=330084) |
| January to June 2026 | 77,664 | not named | 0 | 0 | KPX to a member's office: [Segye Ilbo, 16 August 2026](https://segye.com/newsView/20260816511120) |

- **Jeju:** KPX keeps an [open list](https://www.data.go.kr/data/15132422/fileData.do) of every output cut on the island, renewed each quarter, next on 20 January 2027. The one that was
  read goes to 30 September 2026 and has no cut after June 2024. The number of cuts was 65 in 2021, 132 in 2022, 181 in 2023 and 83 in 2024
  ([Korea Energy Economics Institute](https://www.keei.re.kr/board.es?mid=a10202010000&bid=0007&list_no=125079&act=view)).
- **Spread:** each half-year's volume is spread evenly over its days. The second half of 2025 has 1 GWh of solar, the year less its first half. For wind no count
  after June 2025 was found, so the second half of the year is held at the whole of 2024. Most cuts fall
  [from March to May](https://blog.haezoom.com/insight_vpp_48/), which the even spread does not show.
- **Until 2026-12-25:** Ember's output of 2025 times 3.2% (solar) and 4.1% (wind), 1.21 and 0.149 TWh a year. The counts are about a nineteenth of the solar figure. The shares
  are from a paper of 2024 that credits the IEA.
- **Cross-check:** for all kinds of plant together the counts are 169,812 MWh for 2025 and 161,805 MWh for January to May 2026
  ([Kyunghyang Shinmun](https://www.khan.co.kr/article/202608111621001)).
- **Output:** KPX's hourly solar feed (`https://apis.data.go.kr/B552115/PvAmountByLocHr/getPvAmountByLocHr`) needs a key that is tied to a Korean identity. It was never used.

---

## Pakistan — the regulator's counts for wind and solar (used)

**Used for:** `pakistan-wind`, in `src/data/published-volumes.json.ts`, and `pakistan-solar`, in `src/data/statics.json.ts`.

- **Wind:** the regulator (NEPRA) publishes the output that wind farms could have made and the grid did not take, the "non-project missed volume". Its
  [Performance Evaluation Report](https://nepra.org.pk/M&E/PER/Generation/2026/PER%20GENERATION%20FY%202024-25.pdf) for the year to June 2025 has 184, 89, 84 and 162 GWh by quarter (p. 9), 519 GWh in all, next to an
  output of 3,843 GWh from 36 plants. The plants were paid 13,197 million rupees for it (p. 13).
- **The year before:** 1,337 GWh for the year to June 2024 (State of Industry Report 2024). Until 2026-12-25 the row served nine tenths of that figure.
- **Cross-check:** the State of Industry Report 2025 has 491.89 GWh for wind and solar together ([Minute Mirror](https://minutemirror.com.pk/curtailing-clean-power-645668/)), which [Renewables First](https://uploads.renewablesfirst.org/Pakistan%20Electricity%20Review%202026.pdf) charts as 488 GWh of wind and 3.9 of solar (slide 47). The report could not be opened.
- **Solar:** 3.9 GWh in the year to June 2025, from that chart, after 2.1 the year before. The first of the two reports names ten solar farms (Annex I: 680 MW, 1,186 GWh delivered) and prints 18.4 GWh for them. One farm of 18 MW has 15.2 of it, at a fiftieth of the others' price per MWh. That is taken for a misprint: the other nine have 3.2 GWh.
- **Before:** until 2026-12-25 `pakistan-solar` served the other tenth, 0.134 TWh a year. After that it was unpublished, until this figure was found.
- **Rooftops:** nearly all of the country's solar output, 36.2 TWh in 2025 by Ember. No figure was found for what they lose.

---

## Georgia: hydro — a bank's estimate for May to July 2026 (estimated)

**Used for:** `georgia`, in `src/data/statics.json.ts`.

The investment bank Galt & Taggart put the hydro output that was not made from May to July 2026, for lack of demand, at about 0.5 TWh, 6.1% of the renewable output of the
first eight months ([BM.ge](https://bm.ge/en/news/power-generation-cuts-cause-major-losses-in-georgia), [Madloba](https://madloba.info/business-news/energy/galt-taggart-electricity-curtailment-estimate/), October 2026). A third of it goes to each of the three months, and the rest of the year reads
zero. Until 2026-12-25 the row served an assumed 2% of what the plants in IRENA's capacity statistics could make, 0.2 TWh a year. No count by the grid operator (GSE) was found.

---

## Russia: the wind farm near Murmansk — a study's share of the operator's output (estimated)

**Used for:** `russia-murmansk-wind`, in `src/data/statics.json.ts`: 77.9 GWh a year, spread evenly. And for `russia-wind`, a marker with the output of the other wind farms.

- **Output:** the system operator (SO UPS) counts 442.7 GWh for 2025, in its monthly report on the plants with capacity contracts on the wholesale market
  ([December 2025](https://www.so-ups.ru/fileadmin/files/company/markets/2025/res/res_dec_25.pdf)). It was 496.7 in 2023 and 538.7 in 2024 ([development plan of the region](https://www.so-ups.ru/fileadmin/files/company/future_plan/public_discussion/2025/support_mat/29_Murmanskaja.pdf), p. 10).
- **Share lost:** V. V. Elistratov and V. A. Antonov of the Polytechnic University in St Petersburg write that the output would have been 17.6% larger without the limits, which come from the power lines to Karelia
  ([SOK, September 2025](https://www.c-o-k.ru/articles/energoekonomicheskiy-analiz-raboty-arkticheskoy-vetroelektrostancii-v-kolskoy-energosisteme), pp. 76-79). They also put the output since January 2023 at 17.6% below plan. That would make
  about 95 GWh, so the row has the lower of the two readings.
- **The operator gives hours and power, no energy.** In 2025 its central control system held the wind farm back in 2,248 hours, by up to 165.9 MW, and dispatchers did in 57 more, by up to 184.0. Over these hours, 77.9 GWh are 34 MW on average. From
  January to October 2026 it was 2,743 and 94 hours, with 416.1 GWh of output ([October 2026](https://www.so-ups.ru/fileadmin/files/company/markets/2026/res/res_oct_26.pdf)).
- **The other wind farms:** the same report has 5,641.1 GWh of wind for 2025, among them Stavropol 1,726.5, Rostov 1,469.1, Astrakhan 828.9, Kalmykia 441.0, Adygea 267.2, Volgograd 227.4 and Ulyanovsk 173.6. Ember has 3.89 TWh for all of Russia. The report
  also has 2,630 GWh of solar output, where Ember has 2.94 TWh.
- **Until 2026-12-25** the row served 0.07 TWh a year, an estimate from two monthly limits of 2024 whose length was not known.

---

## Chile: hydro — the operator's monthly workbook (measured)

**Used for:** `atacama-hydro`, in `src/data/chile-hydro.json.ts`.

The grid operator CEN counts by plant and hour what it told plants to leave out. Its [monthly workbooks](https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/) have
a sheet for river plants (`Resumen-DiarioHorario-HP`) and one for reservoirs and the plants below them (`Resumen-DiarioHorario-HE`), laid out like the solar and wind sheets. In GWh:

| | River plants | Reservoirs | Together |
|---|---:|---:|---:|
| 2025 | 143.0 | 18.4 | 161.4 |
| January to November 2026 | 185.1 | 538.0 | 723.1 |
| October 2026 | 47.1 | 190.4 | 237.5 |
| November 2026 | 41.5 | 115.3 | 156.8 |

- **It is water that turbines had room for.** CEN shares out a cut among plants whose variable cost is zero. Its [rule](https://www.coordinador.cl/wp-content/uploads/2023/07/Procedimiento_Interno_Prorrata_generacion_Igual_CV_2023.pdf)
  names river plants, and reservoirs only while they spill ("centrales hidráulicas de embalses en condición de vertimiento"). So water that stays in the lake is not in it. The volume is what a plant was
  forecast to make, less what it made, up to its capacity ([method, November 2026](https://www.coordinador.cl/wp-content/uploads/2026/11/Procedimiento_Recortes_ERV.pdf)).
- **Not in it:** water spilled when the turbines were full, or without an order.
- **The latest month only.** The daily summaries behind Chile's wind and solar leave hydro out. A workbook comes out up to two months after its month, so the row's 30 days can be up to three months old.
  They change a lot with the snowmelt: 0.6 GWh in June 2026 and 238 in October. The twelve months to November 2026 had 743.6 GWh.
- **To renew:** nothing. The loader finds the newest workbook.
- **Not used yet:** 2025's 161 GWh is not in the counted total for that year, which has Chile's wind and solar alone.
- **Until 2026-12-29:** 180 GWh a year, spread evenly, which was a broker's 6,205 GWh for all of 2025 less the operator's solar and wind. The operator's own total for 2025 is the same 6,205. The rest is 161 and not 180
  because its workbook for December has 4,424 of solar, not the 4,405 that [our sum](research/2026-05-08-chile-cen-annual-floor-2025.md) of the monthly ones gave. **Until 2026-12-25:** 0.8 TWh a year, for which no document was found.

---

## Nepal: hydro — the Auditor General's count for 2018-19 (used)

**Used for:** `nepal`, in `src/data/statics.json.ts`.

- **Count:** 95.61 GWh that 18 private hydro companies could not deliver in the fiscal year 2018-19 for want of power lines, from the Auditor General's report
  ([Kathmandu Post, 22 July 2020](https://kathmandupost.com/money/2020/07/22/electricity-going-to-waste-for-lack-of-power-lines-auditor-general-says)). It is spread over a typical monsoon season.
- **Low for today:** hydro capacity has more than tripled since, to [about 4,300 MW](https://transparentgov.ai/wiki/seasonal-mismatch/). In the monsoon of 2026 the producers' association spoke of
  [about 900 MW](https://kathmandupost.com/national/2026/07/01/nea-directs-hydropower-projects-to-cut-output-amid-monsoon-surplus-and-transmission-constraints) that could not be used at times. The utility publishes no volume. In the monsoon of 2023, 20 plants with 170 MW stood idle
  ([HRM Nepal](https://thehrmnepal.com/report/private-power-producers-face-mounting-challenges/)). Over four months that alone would make about 0.5 TWh.
- **Until 2026-12-25:** 0.5 TWh a year, credited to the World Bank's Nepal Development Update of 2024. Neither of the two editions of that year has it
  ([first](https://documents1.worldbank.org/curated/en/099040124010511219/pdf/P500910-408e8a6c-9fda-439d-aa2d-d52cd32db742.pdf), [second](https://documents1.worldbank.org/curated/en/099439009302442870/pdf/IDU1bade747310f41144991a576183a9a3eb57d4.pdf)).

---

## Honduras — the grid operator's figure for 2023 (used, unchecked)

**Used for:** `honduras`, in `src/data/statics.json.ts`.

- **Figure:** 201.87 GWh of wind and solar output limited in 2023, credited to quarterly tables of the grid operator (ODS). The tables were not found again on 2026-12-25, so the figure is unchecked.
- **Wind or solar:** the figure has no split. Wind made 0.69 TWh in 2023 and solar 1.09 (Ember), so 39% of it count as wind, spread evenly over the day, and the rest follows a typical solar day. Until 2026-12-27 all of it did.
- **Read without finding a yearly volume:** OLACDE's report of June 2025, the energy secretariat's statistics for 2024 and [2025](https://sen.hn/wp-content/uploads/2026/09/IEASEN_2025.pdf), and the expansion plans.
- **A daily count exists:** the operator's [guide](https://cnd.enee.hn/wp-content/uploads/2024/05/Guia-Para-Limitacion-de-Generacion-Renovable-Variable-240524.pdf) (section 4.1) says that the control room writes every limit into a database, with its power and
  hours. The [report for 1 May 2023](https://cnd.enee.hn/wp-content/uploads/informes/RLGRV_01052023.pdf) has 103.17 MWh from nine plants. The [operator's page](https://cnd.enee.hn/limitaciones-renovables/) links to the reports, on a server that this project cannot reach yet.

---

## Argentina: wind and solar — the grid operator's count, as others print it (used)

**Used for:** `argentina`, in `src/data/argentina.json.ts`. Read on 26 December 2026.

The grid operator, CAMMESA, counts what wind and solar plants could not deliver because the grid was full. Its page on variable renewables has [a report and a database for each month](https://cammesaweb.cammesa.com/2020/09/15/informe-mensual-generacion-renovable-variable/) that anyone can download, up to August 2026 on that day ([2025](https://cammesaweb.cammesa.com/informe-generacion-renovable-variable-2025/)).
The files are on `microfe.cammesa.com`, a server that this work could not reach. So the figures come from others who print them.

- **The year 2023: 403 GWh.** Argentina's atomic energy commission (CNEA) has it from the operator's daily reports ([Boletín Energético 56](https://nuclea.cnea.gob.ar/server/api/core/bitstreams/1233a1d6-c96c-4b09-9a3f-933a5ece6a0d/content), January 2026, p. 25). A box in the same article (p. 21) has 445 GWh, 415 of it wind, and does not say why the two differ.
  The row uses the lower one. Patagonia had most of it. Since 2024 the solar plants of Cuyo, in the west, have been cut more and more. The text calls 2023 the highest year of 2022 to 2024. The table with the three years is a picture, which could not be read.
- **Months,** as [EconoJournal](https://econojournal.com.ar/renovables-te/cuales-son-los-parques-eolicos-y-solares-que-redujeron-despacho-de-energia-por-falta-de-transporte-electrico/) quoted the operator in June 2026, and as [GAPP](https://gapp-oil.com.ar/2026/06/17/curtailment-se-agudiza-la-reduccion-de-despacho-desde-parques-eolicos-y-solares-por-falta-de-transporte-electrico/), [El Semiárido](https://www.elsemiarido.com/cuyo-la-region-mas-afectada-por-las-restricciones-para-transportar-energia-solar-y-eolica/) and [Dinamicarg](https://dinamicarg.com/curtailment-energias-renovables-argentina/) copied it:

| Month | GWh lost | In Cuyo |
|---|---:|---:|
| November 2023 | 80.7 | |
| November 2024 | 68.3 | |
| March 2025 | 32.7 | |
| September 2025 | 22.0 | 12.2 |
| October 2025 | 64.1 | |
| November 2025 | 40.8 | 17.5 |
| December 2025 | 54.6 | 21.1 |
| February 2026 | 35.1 | 21.4 |
| March 2026 | 91.6 | 60.2 |

  For September and November 2025 and February 2026 they print Cuyo's volume and its share, and the total is worked out from the two. May and June 2025 had the least of the year. No volume is printed for the other months. [An overview of 25 December 2026](https://www.shale24.com/renovables/las-renovables-sumaron-1200-mw-2026-genneia-ypf-luz-aluar-pcr-aes-coral-energia-estrenaron-parques-o-ampliaciones-industria-argentina-n2397) still has March as the latest.
- **What they show.** The six known months from September 2025 to March 2026 add up to 308 GWh, so the loss is no lower than in 2023. Cuyo had 132.4 of the 244.1 GWh in the five months with a figure for it. The plants there are solar, so solar has at least 54%.
- **Next:** with the operator's own files the row can have each month's volume, by region and fuel.

**Searched on the same day, without finding a volume:** the wind and solar of Mexico, and the solar of Colombia.

---

## US grids without a published volume

**Used for:** the output of PJM, BPA, PacifiCorp East and West, Public Service Colorado, Arizona Public Service, Salt River Project, Idaho Power, Tucson Electric Power and Southern
Company, in `src/data/eia-vre-bas.json.ts`. Their waste is unpublished since 2026-12-25. Twelve more grids, which had no row, joined them on 2026-12-27: see the end of this section.

Until then their output was multiplied by a rate without a source:

| Grid | Wind | Solar | GWh in the last 30 days before the change |
|---|---:|---:|---:|
| PJM | 2% | 2.5% | 105 |
| Bonneville (BPA) | 6% | 2% | 37 |
| PacifiCorp East | 2.5% | 1.5% | 51 |
| PacifiCorp West | 2% | 1.5% | 5 |
| Public Service Colorado | 3% | 2% | 45 |
| Arizona Public Service | 1% | 2% | 10 |
| Salt River Project | 0.5% | 1.5% | 4 |
| Idaho Power | 1.5% | 2% | 4 |
| Tucson Electric Power | 0.5% | 1.5% | 2 |
| Southern Company | 0.2% | 1% | 5 |

What was looked for in December 2026:

- **PJM:** its market monitor's report for 2025 and FERC's of 2026 have no volume. Berkeley Lab's [wind market report of 2024](https://escholarship.org/content/qt5697p8s6/qt5697p8s6.pdf) says that at least 0.1% of the wind output was curtailed in 2023
  (p. 38). The edition of 2026 has a rate for SPP only. [Amperon](https://www.amperon.co/blog/us-solar-and-wind-curtailment-is-exploding) saw cuts rise about sixfold in 2024, without MWh.
- **BPA:** no oversupply event in 2024 ([presentation](https://www.bpa.gov/-/media/Aep/transmission/joint-operating-committee/omp-ppt-for-bpa-annual-joc-presentation2025.pdf), slide 2). Most of its reports on oversupply no longer load.
- **PacifiCorp:** a [rate case in Oregon](https://edocs.puc.state.or.us/efdocs/HAG/ue433hag334956056.pdf) (pp. 11-12) has 11.87% of Wyoming's wind output in December 2023 and 0.11% a year later, after a new line. The months of 2025 are blacked out.
- **Salt River Project:** the [grid report](https://www.srpnet.com/assets/srpnet/pdf/grid-water-management/grid-management/FY26_Grid_Performance_Report.pdf) for the year to April 2026 has no curtailment. **Tucson Electric Power:** nor have the
  [planning slides](https://docs.tep.com/wp-content/uploads/TEP-RPAC-Meeting-Dec-9-2025-Slides.pdf) of December 2025. **Idaho Power:** nor has the part that could be read of [appendix C](https://docs.idahopower.com/pdfs/AboutUs/PlanningForFuture/2025IRP/2025%20IRP%20Appendix%20C.pdf) to its plan of 2025.
- **Public Service Colorado, Arizona Public Service, Southern Company:** web searches without a usable result. A second search on 26 December 2026, also for Duke Energy and the rest of the Southeast, found none either.
- **The western grids together:** the market monitor of the California ISO has their loss by region. It is used since 2026-12-29, see "The western market outside California" below.

**Twelve grids added on 2026-12-27**, in 18 rows. Fifteen have their hourly output (Form EIA-930): Avangrid Renewables (`avrn`), NorthWestern Energy (`nwmt-*`), Gridforce (`gridforce-*`), Puget Sound Energy
(`psei-*`), Avista (`ava-*`), Black Hills Energy (`bhba-*`), Santee Cooper (`sc-solar`), the Florida Municipal Power Pool (`fmpp-solar`), Tallahassee (`tal-solar`) and JEA (`jea-solar`). Three show what their plants made
in 2025 ([Form EIA-923](https://www.eia.gov/electricity/data/eia923/)), because the feed has zeros or cannot be right: Portland General Electric (`pge-*`, 1.638 TWh of wind and 0.320 of solar) and NaturEner
(`gwa-wind`, 0.938). So do `kauai` (0.133) and `alaska-railbelt` (0.625 hydro, 0.100 wind, 0.007 solar), which had no output before.

- **Which plants a grid has** was checked month by month against the plants' reports. The EIA puts Gridforce in the Northwest, but its wind farms (Broadview and Grady) are in New Mexico and its solar farm (Sun Streams) is in Arizona.
  It files Avangrid's solar farms under wind.
- **Left out:** Chelan County (`CHPD`, 16 GWh of wind a year) and Seminole Electric (`SEC`, 2 GWh of solar in the feed).
- **Rows for wind without a wind farm:** for fourteen rows the feed never has output. In twelve of these grids the EIA's list of October 2026 ([Form EIA-860M](https://www.eia.gov/electricity/data/eia860m/)) has no wind farm of 1 MW or more: Southern Company,
  Florida Power & Light, Duke Energy's four grids (`fpc`, `duk`, `cple`, `cplw`), Tampa Electric, the Tennessee Valley Authority, LG&E and KU, the Imperial Irrigation District, BANC and Dominion Energy South Carolina. The Tennessee Valley's last one, Buffalo
  Mountain (27 MW), closed in December 2024. These rows say so. `epe-wind` and `aeci-solar` have one plant each, and show what it made in 2025. Both rows stand at their plants since 2026-12-27.
- **An open copy of the EIA's data:** the Public Utility Data Liberation project has the hourly feed, the plants' monthly reports and the monthly list of generators as Parquet files, without a key
  ([AWS Open Data](https://registry.opendata.aws/catalyst-cooperative-pudl/)). `scripts/research/us_output_against_plants.py` reads them.

---

## The western market outside California — the market monitor's loss by region (used)

**Used for:** 28 rows of 15 grids in `src/data/eia-vre-bas.json.ts` (`WESTERN_MARKET`), T3 → T1b on 2026-12-29. Until then their waste was unpublished.

The market monitor of the California ISO counts what the Western Energy Imbalance Market turns down, by the month and by region ([annual report for 2025](https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf), June 2026).
The loss of the whole market was 5.35 TWh in 2025. Figures 1.32 to 1.34 (pp. 63 and 64) have it for the three regions outside California, as bars without numbers. The bars are vector drawings, so their heights were measured from the file against the axis.

| GWh in 2025 | Turned down | of it, plants that had bid a price | Wind, used | Solar, used | Wind output | Solar output | Rate, wind | Rate, solar |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Desert Southwest | 680 | 322 | 272 | 383 | 11,084 | 25,458 | 2.5% | 1.5% |
| Intermountain West | 277 | 139 | 202 | 53 | 20,917 | 9,239 | 1.0% | 0.6% |
| Pacific Northwest | 26 | 25 | 23 | 0.3 | 14,939 | 1,533 | 0.2% | 0.02% |

- **Check of the measuring:** the four regions add up to 5.42 TWh, and the text of the report has 5.35 (p. 62). California's axis is so coarse that one step of the drawing is 11 GWh. The same steps on the figures of 2024 give 4.45 TWh against 4.37.
- **Regions:** Desert Southwest is Arizona Public Service, El Paso Electric, NV Energy, Public Service New Mexico, Salt River Project, Tucson Electric Power and WAPA Desert Southwest. Intermountain West is Avista, Idaho Power, NorthWestern Energy and
  PacifiCorp East. Pacific Northwest is Avangrid, Bonneville, PacifiCorp West, Portland General, Puget Sound Energy and four grids without a row for wind or solar (pp. 39 and 40).
- **Wind and solar:** figures 1.37 to 1.42 (pp. 66 to 69) split what plants with a bid lost, and say how much of the order they followed. Only the part that was followed counts: 90 to 93% in the Southwest and Intermountain West. The rest of the loss, which is that
  of plants without a bid, has no fuel, so it is divided by output. For the Northwest the two sets of figures do not agree (25 and 35 GWh for wind), and the smaller one is used.
- **Output:** Form EIA-930, 2025, the sum of the region's grids. Each grid gets its region's rate, so **no row is that grid's own count**. One grid may lose far more than its neighbours: PacifiCorp's Wyoming wind farms lost 11.9% in one month and 0.1% a year later.
- **By season:** in the Southwest most of the loss of plants with a bid fell in February to May, and that of plants without one in July to September. The rows have one rate for the year.
- **2024:** 224, 476 and 37 GWh. The Southwest lost three times as much in 2025, and the Intermountain West 40% less.
- **California's region is not used.** It is the ISO with Los Angeles, Sacramento and Turlock, about 4.4 TWh. The ISO's own count is 3.8, but it is made in another way, so the difference is not the loss of the other three. `ldwp-*` and `banc-solar` stay without a figure.
  So do `epe-wind` and `pge-*`, whose output is known by the year only.
- **An earlier note here** put the loss outside California at about 0.9 TWh in 2024 and 1.6 in 2025, as the market's total less the ISO's own count. By the figures it is 0.74 and 0.98.
- **Next report:** June 2027. The monitor's quarterly reports of 2026 do not have these figures.

---

## Rows whose figure had no source

In December 2026 the rows with a typical shape or an assumed rate were checked for the document behind their figure. For 85 rows, 17.4 TWh a year together, there is none that names a volume or a rate of lost output, so
their waste is unpublished since 2026-12-25. Most cited a country's capacity or output, chiefly from IRENA. The rest were typical shapes without any source for their level. Each row's description says what it served and
why that went. The largest were Ethiopia (5 TWh a year), British Columbia (1.5), European Russia (1) and Saudi Arabia (0.8). New Zealand's wind, solar and geothermal, Peru's 15 rows and Malaysia's solar keep their output
and lost a flat rate, 1.3%, 2% and 1%.

**Reports read, without a volume of lost output**

- **British Columbia:** BC Hydro's [report for 2025/26](https://www.bcbudget.gov.bc.ca/Annual_Reports/2025_2026/pdf/agency/bchydro.pdf). It bought more power than it sold in both years to March 2026 (p. 26).
- **Costa Rica:** the Latin American energy organisation's [report of June 2025](https://www.olacde.org/wp-content/uploads/2025/06/Vertimientos-de-energia-renovable-OLADE_Jun20.pdf) (p. 3) speaks of up to 800 GWh of spill in earlier years.
- **Ecuador:** the operator's [report for 2025](https://www.cenace.gob.ec/wp-content/uploads/downloads/2026/04/Informe-Anual-2025_Parte-1-1.pdf) (p. 67) counts the water, 1,645 million m³ at Mazar-Amaluza and 1,213 at Daule Peripa.
- **Fiji:** the utility's [report for 2025](https://www.parliament.gov.fj/wp-content/uploads/2026/07/Energy-Fiji-Limited-Annual-Report-2025.pdf), its first 100,000 characters of more than 120,000.
- **Guinea:** the World Bank's [account](https://www.worldbank.org/en/news/feature/2025/10/23/guinea-electricity-surge-powering-local-small-businesses-and-communities) of the Kaleta and Souapiti dams.
- **Jamaica:** the utility's [report for 2025](https://cdn.jamstockex.com/pd/2026/05/JPS-ar-2025-WEB-2.pdf), its first 100,000 characters of more than 120,000.
- **New Zealand:** the Electricity Authority's [weekly report on trading](https://www.ea.govt.nz/documents/10589/Trading_conduct_report_19-25_July_2026.pdf) for a week of July 2026, and Transpower's
  [report as system operator](https://www.ea.govt.nz/documents/9067/November_2025_-_System_operator_monthly_report.pdf) for November 2025. The second says that line outages held back up to 800 MW of geothermal plant for three weeks, but gives no energy.
- **North Macedonia:** the grid operator could disconnect solar plants over [the holidays of May 2025](https://serbia-energy.eu/north-macedonia-temporarily-disconnects-solar-power-plants-to-maintain-grid-stability-during-may-day-holidays/). No volume is given.
- **Serbia:** the regulator's [congestion report](https://www.aers.rs/media/FILES/Odluke/TrzisteEnergije/Eng/2026%20AERS%20Congestion%20Report.pdf), the utility's [yearbook](https://www.eps.rs/eng/Documents/technicalreports/TEH_Godisnjak2025_web_en_s_Fin%201.pdf) and the grid operator's
  [indicators](https://ems.rs/wp-content/uploads/2026/07/GTI-2025.pdf) for 2025, the last one up to page 63.
- **United Arab Emirates:** the [statistical report for 2025](https://ewec.ae/uploads/mediakit/0.20050600%201790682381/Statistical%20Report%202025.pdf) of EWEC, the state's power buyer.
- **Uzbekistan:** the Eurasian Development Bank [projected](https://www.uzdaily.uz/en/edb-uzbekistans-renewable-energy-growth-outpaces-grid/) 2.1 TWh of cuts for 2026 in 2024. It is a forecast, not a count.

**Web searches without a usable result:** Armenia, Azerbaijan, Bhutan, Cambodia, Cameroon, Cuba, DR Congo, Egypt, Ethiopia, Indonesia, Kazakhstan, Kyrgyzstan, Madagascar, Malawi, Malaysia, Manitoba, Morocco, Mozambique,
Namibia, the Northern Territory, Oman, Panama, Russia's hydro, Rwanda, Saudi Arabia, Singapore, Sri Lanka, Taiwan, Tajikistan ([nothing after 2017](https://akipress.com/news:602877:Tajikistan_plans_to_reduce_volume_of_water_discharge_by_increasing_electricity_export)), Tanzania, Thailand, Uganda and Ukraine.

**Looked for again on 26 December 2026, without a volume:** Taiwan, Manitoba and the Northern Territory, and for the first time Newfoundland and Labrador, Hong Kong's CLP and Sabah.

**Not looked for one by one:** Belarus, the Republic of Congo, Gabon, Iraq and its Kurdistan Region, Lebanon, Palestine, Papua New Guinea, Turkmenistan, Yemen, and the smallest countries and islands.

---

## Hydro-Québec — hourly spilled and turbined flows (kept, not used yet)

**Feed status:** open data, updated twice a day, about ten days in one JSON file and no archive. [Données Québec](https://www.donneesquebec.ca/recherche/fr/dataset/donnees-hydrometriques), CC BY-NC 4.0.

**Endpoint:** `https://www.hydroquebec.com/data/documents-donnees/donnees-ouvertes/json/Donnees_VUE_CENTRALES_ET_OUVRAGES.json`

**Implementation:** `scripts/capture/hydro-quebec.ts`, run every day by `hydro-quebec-capture.yml`, merges the hours into `data/historical/hydro-quebec/<YYYY-MM>.csv`. No region reads them yet: `quebec` shows its output, and its loss as unpublished.

**What it would take to use them:** each station's head and largest flow, and which spill passed by turbines that had room. See [the research note](research/2026-11-18-hydro-quebec-spill-flows.md).

**A yearly figure** was looked for on 26 December 2026. In November 2018 Hydro-Québec's head put the spill of that year at about 10 TWh, worth some 500 million Canadian dollars ([La Presse](https://www.lapresse.ca/affaires/economie/energie-et-ressources/201811/27/01-5205776-surplus-delectricite-hydro-laisse-filer-un-demi-milliard-de-revenus.php)). The reservoirs were full then, so it says nothing about the dry years since 2023. No volume is in:

- Hydro-Québec's sustainability reports for [2018](https://pannes.hydroquebec.com/data/documents-donnees/pdf/sustainability-report-2018.pdf) and [2025](https://pannes.hydroquebec.com/data/documents-donnees/pdf/sustainability-report-2025.pdf) and its [annual report for 2025](https://pannes.hydroquebec.com/data/documents-donnees/pdf/hq-rapport-annuel-2025-anglais.pdf), each read up to character 100,000 of some 120,000. The report for 2018 names the eight stations that spilled.
- Its [filing on reserves](https://www.regie-energie.qc.ca/storage/app/media/Suivis/Suivi%20D-2022-062/Annexe%20A%20-%20Hydro-Qu%C3%A9bec%20(Producteur)%20-%20%C3%89tat%20des%20r%C3%A9serves%20et%20de%20la%20fiabilit%C3%A9%20au%2031%20mai%202022%20-%20jg.pdf) with the energy regulator, May 2022.

---

## Islands and a few more fleets

Looked for on 26 December 2026.

**Found:** New Caledonia's solar and Cabo Verde's wind, which "Small grids and missing territories" below describes.

**Reports read, without a volume of lost output**

- **Corsica and France's overseas islands:** the energy regulator's [annex of July 2026](https://www.cre.fr/fileadmin/Documents/Deliberations/2026/260715_2026-149_CSPE_2026-2027_annexe_3.pdf) on the cost of the island grids, its decision on those of EDF for 2026 to 2029, and EDF's outlook for Corsica of 2024.
- **Greek islands:** the grid operator's (HEDNO) bulletin for December 2025, and the energy regulator's slides of June 2026.
- **Jordan:** the grid operator's (NEPCO) report for 2024, and the national energy strategy for 2025 to 2035. The report for 2025 was only found in Arabic and was not read.
- **Madeira and the Azores:** the report for 2024 of Madeira's utility (EEM), and slides of May 2025 by that of the Azores (EDA).
- **Newfoundland and Labrador:** the utility's reports for 2025 and for the first quarter of 2026.
- **Puerto Rico:** the grid operator's (LUMA) report on April to June 2026.
- **Tasmania:** the government's energy security review for 2024-25, and the web page of Hydro Tasmania's report for 2025.
- **Vietnam:** EnergyTag's report of October 2026 on certificates by the hour.

**Web searches without a usable result:** Kauai, Laos, Mongolia, the Philippines and Yacyretá.

---

## Small grids and missing territories (used)

**Used for:** `faroe-islands-wind`, `orkney-wind`, `cabo-verde-wind`, `cyprus-wind` and `new-caledonia` in `src/data/statics.json.ts`, and the output of 16 markers in
`src/lib/tso-grid-markers.ts`. Read on 26 and 27 December 2026. None of the five losses comes with months or hours.

- **Faroe Islands, wind: about 72 GWh in 2023.** The [Environment Agency](https://orkan.fo/orkuframleidsla-og-orkunytsla-i-foroyum-i-2023) says that so much wind power was not used, because the utility's new battery and
  condensers were not yet in full use ([notes](https://kvf.fo/sites/default/files/orkuframleidsla-og-orkunytsla-i-foroyum-i-2023-kunning-og-vidmerkingar.pdf), p. 3). The utility, SEV, used
  [68% of the wind energy in 2024](https://www.sev.fo/um-okkum/midlar-og-samskifti/tidindi/urslitid-hja-sev-fyri-2024-a-sama-stoedi-sum-undanfarna-ar), and 53% in 2022. With 153 GWh taken in, 2024 lost about 72 GWh too.
  Two private wind farms had delivered 225 of 357 GWh since 2022, and SEV pays 30.9 million kroner for the rest ([KVF, 17 January 2025](https://kvf.fo/netvarp/sv/2025/01/17/31-millionir-fyri-obruktan-streym)).
  The agency also has 11 GWh of hydro lost in 2023 to work at a power station, which is not spill as this site counts it.
- **Orkney, wind: about 19 GWh in 2019.** The islands' grid holds 23 wind turbines (24.3 MW) back by itself when its cables are full: 2.2 MW on average in that year, while they delivered 7.8, so 22% of what they could have made.
  From 2014 on it was 3.7, 2.6, 2.7, 1.7, 2.5 and 2.2 MW ([Heat Smart Orkney, final report](https://localenergy.scot/wp-content/uploads/2022/02/HSO-report-Final-Version-for-LECF-Nov-2020.pdf), November 2020, table 6.1, p. 46).
  NESO's file of cuts, behind `gb-scotland-wind`, has none of it, because the national operator does not order it. No later year was found.
- **Cabo Verde, wind: 27.1 GWh in 2025.** Cabeólica's four wind farms had 116,320 MWh available and made 89,181 ([report 2025](https://cabeolica.com/wp-content/uploads/2026/08/Relatorio_e_Contas_2025_PT.pdf), chart on p. 22).
  A table on p. 7 has 79% of the available energy used, which would make it about 24 GWh. 2024: 88,664 and 71,714. 2023: 88,329 and 71,755 ([report 2024](https://cabeolica.com/wp-content/uploads/2025/09/RC_2024_EN.pdf)).
  The reports name limits of the grid on Sal and São Vicente, and do not explain the difference. The turbines were ready 97 to 98.5% of the time. A [review of 2019](https://islandstudiesjournal.org/article/84532-options-for-achieving-cape-verde-s-100-renewable-electricity-goal-a-review/attachment/173531.pdf)
  (p. 46) has the utility taking 75% of what the wind farms could have made in 2017, and 54% on Sal.
- **Cyprus, wind farms on the transmission grid: 9.5 GWh in 2025.** Said by the founder of [CyprusGrid](https://www.energymag.gr/energeia/ape/116215_oi-perikopes-stis-kypriakes-ape-xeperasan-kai-tin-ellada-o-prokopioy-cyprusgrid), a private platform that analyses the market. The other
  24 MW of wind power are on the distribution grid, and in the row `cyprus`.
- **New Caledonia, solar: 16 GWh in the year to June 2025,** "produced and not consumed" ([Enercal, report 2024-2025](https://www.enercal.nc/wp-content/uploads/2026/01/Enercal-Rapport-dactivite-2024-2025.pdf), p. 7). The 53.5 GWh sold to the nickel smelter (p. 23) were used.

**Output that Ember's table does not have, or has only for an earlier year**

| Row | Output | Source |
|---|---|---|
| Faroe Islands, hydro | 102 GWh in 2025 | [SEV](https://www.sev.fo/um-okkum/midlar-og-samskifti/tidindi/elnytslan-oektist-god-5-i-2025) |
| Suriname, the Afobaka dam | 865.6 GWh in 2025 | [Staatsolie, annual report 2025](https://www.staatsolie.com/media/jyijfnix/staatsolie-annual-report-2025-web.pdf), p. 28 |
| Curaçao, wind and solar | 331 and 9 GWh in 2025 | [Aqualectra, annual report 2025](https://www.aqualectra.com/wp-content/uploads/2026/04/IUH-Annual-Report-2025_.pdf), pp. 26-27 |
| Bonaire, Sint Eustatius and Saba | 25.9 GWh of wind and 22.9 of solar in 2024 | [Statistics Netherlands](https://longreads.cbs.nl/the-caribbean-netherlands-in-numbers-2025/how-has-the-production-of-renewable-electricity-changed/) |
| Mayotte, solar | about 31 GWh in 2024 | [CRE, annex 2 of July 2026](https://www.cre.fr/fileadmin/Documents/Deliberations/2026/260715_2026-149_CSPE_2026-2027_annexe_2.pdf), p. 35: 30.9 GWh are expected for 2026. The annex of 2025 has 21.6 GWh for 2025, 30% less than in 2024 |
| Falkland Islands, wind | 5.5 GWh in the year to June 2018 | [Energy strategy](https://www.gov.fk/environment/wp-content/uploads/sites/6/2025/09/Energy-Strategy-and-Appendices.pdf) |
| Åland, wind and solar | 202 and 16 GWh in 2025 | [Statistics Åland (ÅSUB)](https://www.asub.ax/sites/default/files/media/document/ALSIFF26%20ENG.pdf), p. 3. The solar figure is worked out from the panels' capacity. Finland's statistics count both too |
| Bermuda, solar | 15 GWh in 2023 | United Nations, Energy Statistics Yearbook 2023, [table 33](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf), p. 474 |
| Jersey, solar | 9.7 GWh in the year to September 2026 | [Jersey Electricity, annual report 2026](https://www.jec.co.uk/media/wotpr4n4/je-annual-report-2026.pdf), p. 43: its own solar farms. It was 5.8 the year before |
| Northern Mariana Islands, solar | 5 GWh in 2023, an estimate | United Nations, [table 33](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf), p. 478 |
| Anguilla, solar | 4 GWh in 2023, an estimate | United Nations, [table 33](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf), p. 468 |
| Ross Island in Antarctica, wind | 6.8 GWh from January 2010 to February 2012, about 3.1 a year | [Roberts, NREL, 2012](https://sundowner.colorado.edu/seefeldt/ptc-2005_2016/2012_pdf/PTC_2012_Roberts.pdf) |
| Isle of Man, hydro | 3 GWh in 2023 | United Nations, [table 33](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf), p. 464. The Sulby station makes over 3 GWh in an average year ([Isle of Man Today](https://www.iomtoday.co.im/news/forty-years-of-hydro-electric-power-240349)) |
| Timor-Leste, hydro and solar | 2 and 1 GWh in 2023, both estimates | United Nations, [table 33](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf), p. 460 |
| Saint Martin, solar | 1.7 GWh in 2022 | [EDF, the utility](https://edf.gp/sites/sei_gp/files/2023-11/BP_23_Saint_Martin.pdf), p. 10 |
| Saint Helena, wind and solar | 1,423 MWh in the year to March 2024 | [Utilities Regulatory Authority](https://www.sainthelena.gov.sh/wp-content/uploads/2024/07/URA-Report-23-24-FINAL-1.pdf), p. 57. Divided by the output of 2021-22, 1,258 MWh of wind and 971 of solar ([Audit Saint Helena](https://audit.gov.sh/wp-content/uploads/2026/03/Audit-SH_Implementation-of-SHs-Energy-Strategy-Mar-2026.pdf), p. 19) |

The last ten are of 27 December. The yearbook is the only one of these sources with a figure for most small territories. Its latest year is 2023, and an asterisk marks its estimates.
**Left without a row:** Gibraltar, Sint Maarten and Tokelau, for which nothing was found; Guernsey, where the yearbook has no solar, though the island had [nearly 4 MW of panels](https://guernseypress.com/news/2025/10/28/island-looks-set-to-miss-2025-solar-energy-targets) in October 2025;
Saint Barthélemy, with [one plant of 24 MWh a year](https://edf.gp/sites/sei_gp/files/2023-11/BP_23_Saint_Barthelemy_0.pdf) (slide 10); Norfolk Island, which the yearbook does not have; and Niue, whose [plant of 2.8 MW](https://islandsbusiness.com/news-break/niue-solar-project-cuts-diesel-use-saves-millions-in-fuel-costs/)
was handed over in July 2026 and has no year's output yet. Western Sahara's wind farms are in Morocco's figures.

**Searched, without a national volume of lost output:** Moldova, Samoa, Tonga, Guam, Palau, Jamaica, El Salvador and Nigeria's hydro, and the territories
that have a row since that day. In Sri Lanka one company has a count: WindForce lost about 6.8 GWh of wind, 8.8 of solar and 5 of hydro in the year to
March 2026 ([report](https://cdn.cse.lk/cmt/upload_report_file/2173_1787564122433.pdf), pp. 18, 24 and 33). For Great Britain's local networks see [their own section](#great-britains-distribution-grids--searched-not-used).

---

## Where the markers stand (used)

**Used for:** `lat` and `lon` in `src/lib/regions.ts`, one point for each grid or fleet. The globe lights the land round it, and the table of all regions carries it as `latitude` and `longitude`.
It should be at or near one of the fleet's largest stations, or in the middle of its plants.

- **The check:** `scripts/research/markers_against_plants.py` compares the points with the [Global Power Plant Database](https://datasets.wri.org/dataset/globalpowerplantdatabase) of the World Resources Institute, version 1.3
  (34,900 plants, CC BY 4.0). On 27 December 2026, 200 of the 721 points had no listed plant of their kind within 60 km. After the moves below, and with nine new rows, it was 159 of 730. For another 145 rows the list has no plant of their kind at all.
- **What the list lacks:** plants built since about 2020, which is most of Africa's solar farms, and many wind farms in Italy, Germany and Austria. So a row that the check names is not wrong by that alone. The rows were gone through one by one,
  with the plant pages of the Global Energy Monitor's wiki for the newer plants ([an example](https://www.gem.wiki/Manah_solar_farm)).
- **The result:** 77 points moved, by 31 to 1,708 km. 42 of them go to a station in the first list, 35 to one in the second. [The table](research/2026-12-27-marker-positions.csv) has the old and the new point, the station, its size and the page.
  Some of the wiki's points are approximate, and its pages say so.
- **US rows** were checked before, against the EIA's list of plants: see [US grids without a published volume](#us-grids-without-a-published-volume).
- **What did not move:** small countries whose plants stand round the capital, provinces of China whose wind and solar farms are spread out, and rows whose plants no list has.

No figure changes with a point. The hours of a solar row are cut off at night by its longitude, and none of the committed copies has output in the hours that this touches.
