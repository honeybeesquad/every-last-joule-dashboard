# Brazil's usable hydro spill: the ONS series and nine years of totals (2026-12-24)

**Question.** Brazil's hydro plants generate about 400 TWh a year, and the dashboard showed none of their spill. Its only Itaipu figure was a modelled 10 TWh a year for Paraguay. Does the operator publish a measured one?

**Answer.** Yes. ONS publishes, hour by hour and plant by plant, the spill that turbines could have used. It averaged 21.1 TWh a year from 2018 to 2025, between 6.7 (2024) and 50.8 (2023), and reached 31.9 TWh in 2026 by 22 December. `src/data/brazil-hydro.json.ts` now reads it.

## The series

- **Dataset:** [Energia Vertida Turbinável](https://dados.ons.org.br/dataset/energia-vertida-turbinavel), licensed CC-BY. One CSV a month from 2025, and one a year from 2015 to 2024. No key is needed.
- **Fields used:** `val_energiavertidaturbinavel` (usable spill) and `val_geracao` (generation), MW averaged over each hour, for 154 plants.
- **Clock:** Brasília time, each hour stamped at its start. The dictionary says so, and national generation agrees: lowest at 12:00, when solar peaks, and highest at 19:00.
- **Timing:** ONS adds a day the evening after it ends. The file read on 24 December ran to 22 December.

## What the figure counts

ONS also publishes the parts, so the definition could be checked. Usable spill is the smaller of two figures:

1. the energy in the water that went over the spillway, less the part ONS marks as not usable by turbines;
2. the capacity the plant had available and was not using.

That held on every row from January 2025 to 22 December 2026 (2.6 million). So flood water beyond what the turbines could take is left out. Brazil's energy ministry describes the same quantity as water that could have generated electricity if there had been demand ([technical note 22/2022](https://www.gov.br/mme/pt-br/assuntos/noticias/mme-estabelece-diretrizes-para-exportacao-de-excedente-de-energia-eletrica-para-argentina-e-uruguai/nota-tecnica-no-22-2022-cgde-dmse-see.pdf), §3.9).

This fits the scope the project already set: spill counts as curtailment (`docs/methodology/anchor-scope-reconciliation.md`). Older notes that leave out "structural" spill refer to water that no turbine could have used, and this series leaves that out too.

The hours fit that reading. In 2025 and 2026 usable spill averaged 4.7 and 7.9 GW between 12:00 and 13:00, when solar is at its highest, and about 1 GW from 18:00 to 22:00, when demand peaks. A river does not rise and fall like that in a day: the dams back off for solar and spill the water they cannot store.

ONS does not say why a plant spilled with turbines idle. Low demand, a transmission limit and capacity held in reserve all count.

## Regions

The files name each plant's river basin (`nom_bacia`). Small neighbouring basins are joined. A basin that ONS adds later goes to the region that covers most of its subsystem.

| Region | ONS basins | Plants | Most usable spill, 2018 to 2026, TWh |
|---|---|---:|---|
| `brazil-madeira-hydro` | Madeira, Jamari, Guaporé, Comemoração, Aripuanã | 6 | Jirau 15.9, Santo Antônio 14.4, Dardanelos 2.1 |
| `brazil-teles-pires-hydro` | Teles Pires | 6 | Teles Pires 5.8, São Manoel 1.6 |
| `brazil-xingu-hydro` | Xingu | 1 | Belo Monte 41.2 |
| `brazil-lower-amazon-hydro` | Jari, Araguari, Curuá-Una, Uatumã | 6 | Santo Antônio do Jari 1.9, Cachoeira Caldeirão 1.4 |
| `brazil-tocantins-hydro` | Tocantins | 7 | Tucuruí 38.6, Estreito 4.2, Lajeado 1.8 |
| `brazil-sao-francisco-hydro` | São Francisco, Parnaíba, Paraguaçu | 11 | Xingó 3.1, Paulo Afonso 1 to 3 1.9, Luiz Gonzaga 1.0 |
| `brazil-east-hydro` | Jequitinhonha, Doce, Paraíba do Sul, Itabapoana, Mucuri, Santa Maria da Vitória | 25 | Itapebi 1.3, Aimorés 0.5, Ilha dos Pombos 0.5 |
| `brazil-upper-parana-hydro` | Paraná above Itaipu, Grande, Paranaíba, Tietê, Paranapanema, Paraguay | 62 | Jupiá 2.0, Ilha Solteira 1.8, Ponte de Pedra 1.5 |
| `brazil-iguacu-hydro` | Iguaçu | 8 | Governador Bento Munhoz 2.9, Salto Caxias 2.8, Salto Santiago 2.4 |
| `brazil-south-hydro` | Uruguai, Ijuí, Jacuí, Antas, Itajaí, Capivari | 21 | Foz do Chapecó 2.5, Itá 2.1, Campos Novos 1.9 |
| `brazil-itaipu-hydro` and `paraguay` | Itaipu, half each | 1 | Itaipu 14.6 |

## Itaipu and Paraguay

ONS lists the whole plant: its hourly generation reaches 12.7 GW. Article XIII of the [1973 treaty](https://www.planalto.gov.br/ccivil_03/decreto/antigos/D72707.htm) divides the energy equally between Brazil and Paraguay, so each country gets half of the spill. The plant total is measured and the split is a rule, so both halves are T1b, not T1a.

The 10 TWh a year that Paraguay used to show had no source behind it ("Itaipu fallback"). The whole plant's usable spill averaged 1.0 TWh a year from 2018 to 2025. It was nil in 75 of the 108 months, and its two wettest years are 2023 (6.0 TWh) and 2026 (6.8 TWh by 22 December).

Paraguay's half of Yacyretá and its Acaray plant are not in the ONS file, so its row is a floor.

## Totals by year

| Usable spill, TWh | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 (to 22 Dec) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `brazil-madeira-hydro` | 3.73 | 2.88 | 1.57 | 1.12 | 1.28 | 8.23 | 1.71 | 5.59 | 6.59 |
| `brazil-teles-pires-hydro` | 1.10 | 0.37 | 0.75 | 0.56 | 0.39 | 2.43 | 0.37 | 1.30 | 1.04 |
| `brazil-xingu-hydro` | 3.42 | 5.10 | 9.65 | 3.70 | 6.27 | 6.54 | 0.88 | 4.69 | 0.95 |
| `brazil-lower-amazon-hydro` | 0.48 | 0.42 | 0.53 | 0.40 | 0.66 | 0.51 | 0.09 | 0.23 | 0.78 |
| `brazil-tocantins-hydro` | 4.49 | 5.09 | 7.36 | 3.39 | 6.22 | 7.85 | 1.34 | 6.11 | 3.51 |
| `brazil-sao-francisco-hydro` | 0.67 | 0.04 | 0.18 | 0.04 | 4.41 | 2.28 | 0.02 | 0.05 | 0.04 |
| `brazil-east-hydro` | 0.40 | 0.40 | 0.45 | 0.39 | 0.54 | 0.46 | 0.28 | 0.23 | 0.63 |
| `brazil-upper-parana-hydro` | 0.43 | 0.44 | 0.58 | 0.56 | 0.50 | 10.58 | 0.59 | 0.77 | 2.44 |
| `brazil-iguacu-hydro` | 0.02 | 0.56 | 0.44 | 0.33 | 1.11 | 3.67 | 0.74 | 0.93 | 5.36 |
| `brazil-south-hydro` | 0.59 | 0.87 | 1.20 | 1.10 | 1.33 | 2.22 | 0.66 | 1.01 | 3.76 |
| Itaipu, whole plant | 0.89 | 0.65 | 0.18 | 0.01 | 0.00 | 6.03 | 0.00 | 0.06 | 6.77 |
| **Total** | 16.21 | 16.83 | 22.88 | 11.60 | 22.71 | 50.79 | 6.67 | 20.97 | 31.88 |

| Generation, TWh | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 (to 22 Dec) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `brazil-madeira-hydro` | 37.23 | 37.03 | 35.60 | 37.57 | 34.49 | 27.72 | 30.49 | 35.74 | 34.57 |
| `brazil-teles-pires-hydro` | 10.91 | 12.47 | 11.66 | 14.34 | 14.56 | 11.35 | 11.59 | 13.82 | 13.52 |
| `brazil-xingu-hydro` | 18.41 | 25.20 | 27.66 | 30.34 | 35.78 | 30.16 | 21.45 | 29.42 | 24.90 |
| `brazil-lower-amazon-hydro` | 5.46 | 5.97 | 5.14 | 6.82 | 6.42 | 5.43 | 4.64 | 5.33 | 4.51 |
| `brazil-tocantins-hydro` | 45.41 | 42.42 | 45.38 | 48.60 | 48.64 | 44.04 | 51.08 | 42.22 | 45.78 |
| `brazil-sao-francisco-hydro` | 16.16 | 22.63 | 39.39 | 28.20 | 43.21 | 35.79 | 31.42 | 28.62 | 34.38 |
| `brazil-east-hydro` | 8.75 | 7.01 | 13.78 | 11.27 | 13.44 | 13.50 | 14.38 | 10.58 | 11.04 |
| `brazil-upper-parana-hydro` | 100.25 | 107.59 | 112.65 | 75.81 | 91.97 | 109.84 | 106.01 | 101.15 | 95.50 |
| `brazil-iguacu-hydro` | 29.08 | 27.90 | 15.31 | 21.48 | 33.79 | 34.33 | 37.64 | 31.75 | 31.78 |
| `brazil-south-hydro` | 32.03 | 32.83 | 20.42 | 23.15 | 33.05 | 35.91 | 45.39 | 31.21 | 33.21 |
| Itaipu, whole plant | 95.74 | 78.92 | 75.88 | 65.94 | 69.50 | 83.34 | 66.66 | 72.40 | 78.44 |
| **Total** | 399.41 | 399.96 | 402.87 | 363.54 | 424.84 | 431.41 | 420.75 | 402.24 | 407.62 |

About 81% of the spill from 2018 to 2025 fell between January and May. In the south (Iguaçu and the South region) the peaks are May to July and October to November.

2026 was different. 22.0 of its 31.9 TWh fell after May, against 2.2 to 6.9 TWh in the same months of earlier years. Itaipu, Iguaçu and the South region gave 15.8 TWh of that. It was an [El Niño year](https://www.gov.br/ana/pt-br/assuntos/monitoramento-e-eventos-criticos/eventos-criticos/apresentacoes-das-reunioes/cemaden-regiao_sul_241126.pdf), and all spill in those months, usable or not, came to 91 TWh against 17 in 2025. The daily shape held: usable spill was still highest at 12:00.

Month to month, the national figure has run from 0.1 TWh per 30 days (August 2020) to 11.6 (February 2023).

| Region | Months at zero | Highest month |
|---|---:|---|
| `brazil-madeira-hydro` | 0 of 108 | 2.01 TWh, 2023-05 |
| `brazil-teles-pires-hydro` | 2 of 108 | 0.59 TWh, 2023-03 |
| `brazil-xingu-hydro` | 44 of 108 | 3.99 TWh, 2020-05 |
| `brazil-lower-amazon-hydro` | 0 of 108 | 0.21 TWh, 2026-04 |
| `brazil-tocantins-hydro` | 5 of 108 | 2.87 TWh, 2020-04 |
| `brazil-sao-francisco-hydro` | 17 of 108 | 1.73 TWh, 2022-02 |
| `brazil-east-hydro` | 0 of 108 | 0.23 TWh, 2023-01 |
| `brazil-upper-parana-hydro` | 0 of 108 | 3.01 TWh, 2023-02 |
| `brazil-iguacu-hydro` | 0 of 108 | 1.12 TWh, 2026-11 |
| `brazil-south-hydro` | 0 of 108 | 0.73 TWh, 2026-07 |
| Itaipu, whole plant | 75 of 108 | 2.16 TWh, 2026-10 |

## Checks against published figures

- Abrage, the hydro generators' association, says hydro was [86% of 98 TWh](https://agenciainfra.com/blog/hidreletricas-responderam-por-86-do-curtailment-entre-2022-e-2024-diz-marisete-dadald/) of curtailment from 2022 to 2024, which is 84 TWh. This series gives 80.2 TWh, 5% less.
- CNN Brasil [reported](https://www.cnnbrasil.com.br/infra/brasil-desperdica-energia-hidreletrica-equivalente-a-uma-jirau-por-ano/) on 20 April 2026 that Brazil wastes about 2.4 GW on average, and that Jirau loses about 300 MW, almost 17% of its output. This series gives 2.39 GW for 2025, and 303 MW and 16.7% at Jirau.

## Reproduce it

`npx tsx scripts/research/brazil-ons-hydro-spill.ts 2018 2026` reads the files with the loader's own parser. It writes `2026-12-24-brazil-ons-usable-hydro-spill.csv` (region, month, usable spill, generation, and the hours with a row) and prints the tables above. It downloads about 1.7 GB and takes about a minute.

**Plants without rows.** Every hour of 2025 has rows for every region, but not for every plant. The script lists the plants that lack a day or more:

| Year | Region | Plant | Days without a row |
|---|---|---|---:|
| 2025 | `brazil-lower-amazon-hydro` | Cachoeira Caldeirão | 7 (23 to 29 October) |
| 2025 | `brazil-lower-amazon-hydro` | Santo Antônio do Jari | 7 (23 to 29 October) |
| 2025 | `brazil-teles-pires-hydro` | Juruena | 245 (its first row is of 3 September) |
| 2025 | `brazil-east-hydro` | Nilo Peçanha | 161 |
| 2025 | `brazil-east-hydro` | Fontes | 365 |
| 2025 | `brazil-upper-parana-hydro` | Henry Borden | 365 |

The last three hardly spill.

The CSV was made again on 26 December 2026 with `ONS_UNTIL=2026-12-22`, to add the hours. ONS had revised seven values of December 2026 by up to 0.002 TWh. The tables above stay the same.
