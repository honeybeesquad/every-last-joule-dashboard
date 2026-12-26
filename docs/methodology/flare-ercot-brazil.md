# Flare, ERCOT, and Brazil NE Methodology Notes

Retrieval date for all URLs in this note: 2026-04-24.

## Flare

### Before State

| Region id | Display region | Lat | Lon | Prior annual TWh_e | Prior steady GW |
|---|---:|---:|---:|---:|---:|
| `permian` | Permian Basin | 31.9 | -102.5 | 44.0 | 5.02 |
| `w-siberia` | West Siberia | 61.0 | 73.0 | 92.0 | 10.50 |
| `s-iraq` | South Iraq | 30.5 | 47.5 | 63.0 | 7.19 |
| `e-saudi` | East Saudi Arabia | 26.5 | 49.5 | 37.0 | 4.22 |

### After State

| Region id | 2024 flare volume used | Annual TWh_e | Steady GW | Code decision |
|---|---:|---:|---:|---|
| `permian` | 5.575 bcm | 20.6 | 2.35 | Changed; prior value exceeded the entire 2024 US GGFR country total. |
| `w-siberia` | 11.479 bcm | 42.4 | 4.84 | Changed; latest individual-site West Siberia bbox is >20% below prior value. |
| `s-iraq` | 14.233 bcm cross-check | 63.0 retained | 7.19 | Unchanged; latest bbox is within the 20% update threshold against the prior 17 bcm basis. |
| `e-saudi` | 2.203 bcm | 8.1 | 0.92 | Changed; Saudi Arabia's 2024 country total is only 2.459 bcm. |

Conversion: `bcm * 10.55 TWh_th/bcm * 35% = bcm * 3.6925 TWh_e/bcm`. The 10.55 TWh_th/bcm factor is equivalent to about 38 MJ/m3 HHV, inside the standard 35-40 MJ/m3 natural-gas range; 35% is a conservative reciprocating-engine electrical efficiency.

Uncertainty: use +/-20% for dashboard interpretation. GGFR/World Bank and Payne Institute estimates are VIIRS-derived, calibrated against reported country-level data, and the methodology paper reports a 0.85 calibration correlation. This is enough to justify a 20% update threshold, not enough to make basin values look more precise than one decimal TWh.

### Citation Chain

Primary volume source is the World Bank/GFMR 2025 Global Gas Flaring Tracker data page and its "2012-2024 Flare Volume Estimates by Individual Flare Location" workbook. The dataset attributes flare gas volumes to NOAA, the Payne Institute / Colorado School of Mines, and World Bank/GFMR. Bounding boxes used for the region sums:

| Region | Bounding box used on 2024 individual-site rows | Top fields in the selected rows |
|---|---|---|
| Permian | United States, 28.5-34.5N, 106.5-100.0W | Spraberry, Phantom, Platang |
| West Siberia | Russia, 55.0-67.5N, 60.0-85.0E | Urengoiskoye, Russkoye, Priobskoye North |
| South Iraq | Iraq, 29.0-33.5N, 43.0-49.5E | Rumaila, West Qurna, Zubair, Buzurgan |
| East Saudi | Saudi Arabia, 24.0-29.0N, 47.0-51.5E | Ghawar, Jafurah, Wafra, Marjan |

Cross-checks:

- SkyTruth's flaring map is based on VIIRS Nightfire from the Payne Institute and explicitly cross-references Russia and Middle East hotspots. It is useful as a spatial activity cross-check, but SkyTruth says its license does not permit redistribution of the underlying data, so it is not used for volumes.
- Payne Institute / EOG publishes annual gas-flared volume downloads through 2024 and credits the VIIRS Nightfire gas-flare methodology papers; this independently confirms the same underlying measurement chain used by GGFR.
- IEA Global Methane Tracker 2025 says flaring remains a leading MENA methane source while Saudi Arabia, Qatar, and UAE perform better than the global upstream methane-intensity average. This supports reducing `e-saudi` relative to the old 10 bcm assumption.

### Limitations

These are annualized satellite estimates, not live gas-meter readings. Basin boxes are transparent approximations around the dashboard region markers; exact basin boundaries would require a licensed upstream-field GIS layer. Flare remains excluded from the renewable-curtailment headline because it is continuous 24/7 waste heat, not dispatch-down electricity.

### URLs

- World Bank/GFMR Global Flaring Data: https://www.worldbank.org/en/programs/gasflaringreduction/global-flaring-data
- World Bank/GFMR 2025 report PDF: https://thedocs.worldbank.org/en/doc/bd2432bbb0e514986f382f61b14b2608-0400072025/original/Global-Gas-Flaring-Tracker-Report-July-2025.pdf
- World Bank/GFMR individual flare-location workbook: https://thedocs.worldbank.org/en/doc/bd2432bbb0e514986f382f61b14b2608-0400072025/related/2012-2024-Flare-Volume-Estimates-by-individual-Flare-Location.xlsx
- World Bank flare-volume methodology: https://documents1.worldbank.org/curated/en/757441622577804574/pdf/World-Bank-s-Global-Gas-Flaring-Reduction-Partnership-Gas-Flaring-Estimates-Methodology-for-Determining-the-Gas-Flare-Volumes-from-Satellite-Data.pdf
- Payne Institute / EOG VIIRS Nightfire: https://eogdata.mines.edu/products/vnf/
- Payne Institute / EOG annual gas flare analysis: https://eogdata.mines.edu/products/index.html/global_gas_flare.html
- SkyTruth flaring map notes: https://skytruth.org/flaring/
- IEA Global Methane Tracker 2025, regional insights: https://www.iea.org/reports/global-methane-tracker-2025/regional-insights

## ERCOT

### Before / After

West is West Texas and the Panhandle, the land west of 99° W and north of 30° N. East is the rest of the state.

| Region id | Loss and output until 2026-12-27 | Loss now | Output now |
|---|---:|---:|---:|
| `ercot-west-wind` | 66% | 65% | 69% |
| `ercot-east-wind` | 34% | 35% | 31% |
| `ercot-west-solar` | 66% | 50% | 37% |
| `ercot-east-solar` | 34% | 50% | 63% |

### Citation Chain

- **How much is lost.** [S&P Global](https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/05/renewable-energy-curtailment-offers-a-surplus-opportunity-for-texas-data-centers) counted 9.8 TWh of lost wind and solar in ERCOT's data for 2025, "nearly 42%" of it solar, 98% more than in 2020. Over the output of that year (EIA) this is 5.0% of the wind and 6.1% of the solar, the two rates of the site.
- **The market monitor agrees.** From 2026-12-24 to 2026-12-27 the rates were "roughly 4.7%" of wind and "roughly 6%" of solar, from the [2025 State of the Market report](https://www.potomaceconomics.com/wp-content/uploads/2026/06/2025-State-of-the-Market-Report-for-ERCOT.pdf). It does not say what the shares are of. As shares of what the plants could have made they fit S&P Global's count: 5.7 of 120.5 TWh of wind is 4.7%, and 4.1 of 71.6 TWh of solar is 5.7%.
- **Where wind is lost.** In 2023, 46.6% of the lost wind was at ERCOT's West hub and 18.2% at the Panhandle hub, 65% together ([University of Massachusetts](https://doi.org/10.1145/3679240.3734627), table 1). No later count by place was found.
- **Where solar is lost.** By Berkeley Lab's model of the plants, "approximately half" of the lost solar of 2025 was in West Texas, after about two thirds in 2024 ([slide 58](https://emp.lbl.gov/sites/default/files/2026-10/Utility%20Scale%20Solar%202026%20Edition%20Slides.pdf)). The Massachusetts study has 82% for 2023.
- **Where the output is made.** The plants' monthly reports (Form EIA-923) add up to 118.1 TWh of wind and 64.7 of solar for 2025. West Texas and the Panhandle made 81.6 and 24.1 of it (`scripts/research/texas_west_and_east.py`). With ERCOT's own zones West and Panhandle, by county ([capacity report of November 2022](https://www.ercot.com/files/docs/2022/11/29/CapacityDemandandReservesReport_Nov2022.pdf)), the shares are 68 to 71% and 36 to 37%.
- **Where the old 66% came from.** The book's research had 5.3 of about 8 TWh lost in West Texas and the Panhandle in 2024. [FactSet](https://insight.factset.com/ercot-curtailments-persist-as-load-rises) has 3.1 TWh of wind and 2.2 of solar for that year, but in ERCOT's West zone alone, without the Panhandle. The share was for both fuels together, and was used for the output too.

### Limitations

- The shares of the loss are those of a study and of a model, not an ERCOT statistic. The one for wind is of 2023, and the one for solar moves from year to year.
- The four rows are T1b: the output is read live, and the loss is a rate times that output.
- **A way to count it by the hour.** ERCOT's hourly reports on [wind (NP4-732-CD)](https://www.ercot.com/mp/data-products/data-product-details?id=NP4-732-CD) and [solar (NP4-737-CD)](https://www.ercot.com/mp/data-products/data-product-details?id=NP4-737-CD) have what the plants made and what they could have made in each of the past 48 hours, for the whole system. The difference is the loss. Nothing reads them yet.

### URLs

- S&P Global on the loss of 2025: https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/05/renewable-energy-curtailment-offers-a-surplus-opportunity-for-texas-data-centers
- University of Massachusetts on 2023, table 1: https://doi.org/10.1145/3679240.3734627
- Berkeley Lab, Utility-Scale Solar, 2026 edition, slide 58: https://emp.lbl.gov/sites/default/files/2026-10/Utility%20Scale%20Solar%202026%20Edition%20Slides.pdf
- FactSet on 2024: https://insight.factset.com/ercot-curtailments-persist-as-load-rises
- Potomac Economics 2025 ERCOT State of the Market Report: https://www.potomaceconomics.com/wp-content/uploads/2026/06/2025-State-of-the-Market-Report-for-ERCOT.pdf
- Potomac Economics 2024 ERCOT State of the Market Report: https://www.potomaceconomics.com/wp-content/uploads/2025/06/2024-State-of-the-Market-Report.pdf
- ERCOT capacity, demand and reserves report, November 2022: https://www.ercot.com/files/docs/2022/11/29/CapacityDemandandReservesReport_Nov2022.pdf
- ERCOT Generation reports page: https://www.ercot.com/gridinfo/generation
- ERCOT Combined Wind and Solar dashboard: https://www.ercot.com/gridmktinfo/dashboards/combinedwindandsolar
- EIA hourly electric grid monitor fuel-type data: https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data

## Brazil NE

### Before / After

| Cluster | Prior rule | Revised rule | March 2026 ONS members observed |
|---|---|---|---:|
| `brazil-rn` | `id_estado = RN` | unchanged | 54 wind, 7 solar |
| `brazil-ce` | `id_estado = CE` | unchanged | 21 wind, 13 solar |
| `brazil-bahia` | `id_estado = BA` | unchanged | 46 wind, 15 solar |
| `brazil-piaui` | `id_estado = PI` | unchanged | 10 wind, 8 solar |
| `brazil-pernambuco` | `id_estado = PE` | unchanged | 4 wind, 7 solar |

The loader does not use plant-ID prefixes. It reads the explicit ONS `id_estado` column and maps state codes to dashboard clusters. This is more stable than prefix inference because ONS documents `id_estado` as a required two-character state field, while `id_ons` is the plant or plant-set identifier.

In addition to the five named NE clusters above, `src/data/brazil-ne.json.ts` also emits six South/Centre-South Brazilian state clusters (`brazil-mg`, `brazil-sp`, `brazil-mt`, `brazil-go`, `brazil-pr`, `brazil-rs`) and a catch-all `brazil-other` cluster that captures NE constrained-off rows whose `id_estado` is not one of the five named NE states (typically Maranhão MA or unmapped/pre-2024 entries). The catch-all preserves total-volume reconciliation against the ONS national curtailment archive even when individual rows fall outside the named-cluster set.

### Citation Chain

ONS constrained-off dictionaries define the relevant fields:

- `id_estado`: state abbreviation, two positions, non-null.
- `nom_estado`: state name.
- `nom_usina`: plant or plant-set name.
- `id_ons`: ONS identifier for the plant or plant set.
- `ceg`: the ANEEL generation-enterprise code; ONS notes plant sets may have `-` instead of a CEG.
- `val_geracao`: verified generation, MWmed (SCADA, may be revised post-operation).
- `val_geracaolimitada`: the generation limit ONS set in real time, MWmed. *Null means ONS set no limit in that half-hour*; zero means ONS asked for zero injection.
- `val_geracaoreferencia`: estimated generation had there been no limit (RO-AO.BR.13), MWmed.
- `val_geracaoreferenciafinal`: reference after RO-AO.BR.13 settlement rules — **computed only for REL (external-unavailability) half-hours and sent to CCEE for constrained-off ESS**. It is a settlement input covering one restriction reason, not a curtailment measure.
- `val_geracaonaorealizadaapurada` (GNRa, in files from 2026): ONS's own frustrated-generation figure — *"diferença entre a geração de referência e a geração verificada (se menor que zero, GNRa = 0), nos períodos em que houve limitação de geração"*.
- `cod_razaorestricao`: ENE (energy/surplus), CNF (reliability), REL (external unavailability), PAR (access-opinion restriction). `cod_origemrestricao`: LOC / SIS.

### Curtailment formula

The loader follows ONS's GNRa definition: `max(0, val_geracaoreferencia − val_geracao)` on half-hours where `val_geracaolimitada` is non-null, at 0.5 h per row. Where a file carries the GNRa column it is read directly; the recomputation reproduces that column to the MW on the 2026-08 wind and solar files (119,581 and 40,772 populated rows, mean absolute difference 0 MW).

History of the formula, because each step was a real bug class:

| Period | Formula | Effect |
|---|---|---|
| to 2026-05-17 | `Σ val_geracaolimitada` | Summed the cap as if it were lost energy — ~2.3× overcount on 2025 |
| 2026-05-17 (`eabf8e5`) to 2026-09 | `max(0, referencia − limitada)`, limited rows only | Right row filter; ~4% undercount because the cap binds in only 37–42% of limited half-hours and ONS subtracts actual generation |
| from 2026-09 | GNRa definition above | Matches ONS's published figure |

A May-2026 research branch tried `max(0, referenciafinal − geracao)` on all rows; per the dictionary that column exists only for REL half-hours, so it captured ~13% of curtailment (2025: 3.8 TWh vs 37.2 TWh). It was never merged.

Calendar-2025 totals under the GNRa definition (all 24 monthly files; `scripts/research/brazil-ons-calendar-year.mjs`): wind 22.5 TWh, solar 6.0 TWh, total **28.5 TWh** in the files as they are since 2026-12-23. In September 2026 the same files came to 37.2 TWh (wind 26.2, solar 11.0), with ENE 20.0 / CNF 12.4 / REL 4.8. ONS now leaves plants without valid data out of the reference: see [the source log](../data-source-log.md), "Brazil ONS". Under `referencia − limitada` the files of September gave 35.4 TWh. Public reporting for 2025 puts curtailment above 20% of wind+solar generation (ENGIE), consistent with this magnitude.

ONS also publishes a supervised wind/solar plant table stating that it lists wind and photovoltaic plants under centralized ONS dispatch control, with subsystem, state, connection point, plant set, installed capacity, operating dates, location, and ANEEL code. The ONS Open Data Portal on AWS identifies the S3 source and provides the installed-generation-capacity dataset used for the state capacity cross-check.

ANEEL SIGA is the authoritative public system for Brazilian installed generation capacity and includes "Resumo Estadual" and "Usinas e Agentes de Geracao" modules. The direct ANEEL open-data CSV endpoint timed out from this NZ worktree during this pass, so the numeric capacity cross-check below uses ONS `capacidade-geracao`, whose dictionary carries the same ANEEL CEG field. The unresolved direct-SIGA download is a limitation, not a code blocker.

| State | ONS centralized wind MW | ONS centralized solar MW | Cluster justification |
|---|---:|---:|---|
| RN | 10,536.2 | 2,088.0 | `RN` rows map to Rio Grande do Norte; ONS member examples include Alegria I/II, Acaua, Assu Sol, Serra do Mel. |
| CE | 2,455.0 | 2,151.5 | `CE` rows map to Ceara; examples include Cataventos do Acarau, Acarau II, Banabuiu, Jaguaruana. |
| BA | 11,679.8 | 2,875.3 | `BA` rows map to Bahia; examples include Aracas, Babilonia, Caetite, Casa Nova, Barreiras II. |
| PI | 4,400.3 | 2,331.4 | `PI` rows map to Piaui; examples include Chapada, Lagoa do Barro, Oitis, Nova Olinda, Sol do Piaui. |
| PE | 958.1 | 1,236.2 | `PE` rows map to Pernambuco; examples include Caetes II, Sao Clemente, Tacaratu, Belmonte, Brigida. |

### Limitations

ONS curtailment rows sometimes report plant sets rather than individual plants, so many `ceg` values are `-`. That is expected and documented by ONS. Because the loader groups by `id_estado`, it will not miss a major Rio Grande do Norte or Ceara plant merely because an `id_ons` prefix changes. The remaining validation gap is a direct automated ANEEL SIGA CSV comparison from the build environment; the public SIGA page is cited and should be checked manually when reviewing state capacity totals.

### URLs

- ONS constrained-off wind detail dataset: https://dados.ons.org.br/dataset/restricao_coff_eolica_detail
- ONS constrained-off wind data dictionary: https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_eolica_tm/DicionarioDados_RestricaoContrainedoff_UsiEolicas.pdf
- ONS constrained-off solar data dictionary: https://ons-dl-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_fotovoltaica_detail_tm/DicionarioDados_RestricaoContrainedoff_UsiFotovoltaica_Detail.pdf
- ONS supervised wind/solar plant table: https://www.ons.org.br/Paginas/resultados-da-operacao/historico-da-operacao/tabela-relacao-usinas.aspx
- ONS Open Data Portal on AWS: https://registry.opendata.aws/ons-opendata-portal/
- ONS installed generation capacity CSV: https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/capacidade-geracao/CAPACIDADE_GERACAO.csv
- ANEEL SIGA indicators page: https://www.gov.br/aneel/pt-br/assuntos/geracao/indicadores
- ANEEL SIGA open-data package: https://dadosabertos.aneel.gov.br/dataset/siga-sistema-de-informacoes-de-geracao-da-aneel
