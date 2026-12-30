# Validation - Brazil ONS Annual Floor 2025

Last updated: 2026-12-30 (ONS's final figure in place of its first estimate: 23.5 TWh, where the count had 28.5 - see "Why the final figure")

## Source

- **Country:** BRA
- **Rows covered:** Brazil state/fuel rows in `data/source-verified-floor/2025.csv`
- **Source:** ONS Brazil open data, constrained-off wind and photovoltaic half-hourly time series
- **Wind dataset:** `restricao_coff_eolica_tm`
- **Solar dataset:** `restricao_coff_fotovoltaica_tm`
- **Source URL pattern:** `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/<dataset>/RESTRICAO_COFF_<fuel>_YYYY_MM.csv`
- **Data dictionary:** `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_eolica_tm/DicionarioDados_RestricaoContrainedoff_UsiEolicas.json` (and `…UsiFotovoltaica.json`)
- **Research artifact:** `docs/research/2026-12-30-brazil-ons-calendar-year-2025.md` (the ones of 2026-09-10 and 2026-12-26 have ONS's first estimate, from the files as they were on those days)

## Definition

The annual floor is ONS's final figure for the output that a limit cost, `val_geracaonaorealizadaapuradafinal` (GNRaf), as version 1.6 of the dictionary, of 2026-12-18, defines it:

> estimativa de geração frustrada da usina ou conjunto de usinas, considerando a Geração de Referência Final. É obtida pela diferença entre val_geracaoreferenciafinal e val_geracao (se menor que zero, GNRaf = 0)

```text
sum(val_geracaonaorealizadaapuradafinal * 0.5h)   over half-hours where val_geracaolimitada is non-null
```

ONS first estimates what a plant could have made without the limit, `val_geracaoreferencia`. The final reference is that estimate with two adjustments ("limitação à disponibilidade eletromecânica e critério de tolerância entre geração verificada e geração limitada"). ONS sends it to CCEE, the market's clearing house, which works out what the plants are paid.

1. **Availability.** The reference is at most what the plant declared available.
2. **Tolerance.** A plant can run below its limit by 5% or 5 MW, whichever is smaller, and the whole loss counts. If it ran lower, then the limit did not cause all of the loss. Until July 2025 such a half hour counts as zero. Since 1 August 2025 the loss counts down to the limit, and only the part below the limit is left out ([Cenário Energia](https://cenarioenergia.com.br/2025/08/18/serena-energia-preve-aumento-de-15-em-ressarcimentos-apos-mudanca-de-criterio-do-ons/)).

These two rules, worked out here from the other columns, give ONS's figure to within 2 kW in all but 739 of the 1.31 million half hours of 2025 that have one. The other 125,080 half hours with a limit have none, and in all of them the first estimate is zero. In 2024 ONS left out 61 half hours of one solar plant in August that did have a loss. There the first estimate stands in, 0.005 TWh.

Fields not used:

- `val_geracaonaorealizadaapurada` (GNRa): ONS's first estimate, `max(0, val_geracaoreferencia - val_geracao)`. It was the count until 2026-12-30, and it is in the research table beside the final figure.
- `val_geracaolimitada` as energy: it is the limit ONS imposed, not lost energy. Its integral (63 TWh for 2025) is not a curtailment figure and is not reported.

## Why the final figure

ONS publishes two figures for the same half hours since December 2026, and the project's owner chose the stricter one on 2026-12-30. It is the one that ONS sends to the clearing house, and this count is meant to be a floor.

| 2025 | First estimate, TWh | Above the declared availability | Tolerance | Final figure, TWh |
|---|---:|---:|---:|---:|
| Wind | 22.505 | 1.770 | 2.356 | 18.380 |
| Solar | 6.016 | 0.255 | 0.602 | 5.158 |

**It is a cautious figure.** Many plants declare less than they have. In half hours without a limit, 19% of the wind and 44% of the solar output of 2025 came while the plant made over 5% more than it had declared available. At Sol do Cerrado it was 57 MW declared and 259 MW made, on average from 9:00 to 15:00 in September 2025. So a part of the 2.0 TWh above the declared availability was really lost. The declarations are getting better: for wind the share was 51% in 2022, 44% in 2023 and 39% in 2024, and Sol do Cerrado has declared enough since October 2025.

**Years do not compare well.** Under the tolerance as it is since August 2025, the whole of 2025 would come to about 25.0 TWh.

## Calendar Coverage

All twelve monthly files for 2025, wind and solar, as ONS has had them since 2026-12-23; no file skipped.

## 2025 Result

| Fuel | Source-verified floor TWh | of which ENE | CNF | REL |
|---|---:|---:|---:|---:|
| Wind | 18.378 | 9.33 | 6.80 | 2.24 |
| Solar | 5.158 | 3.17 | 1.33 | 0.66 |
| **Total** | **23.537** | 12.50 | 8.13 | 2.91 |

(`brazil-other-wind`, the residual bucket for the other states, carries a further 0.001 TWh and is excluded from the floor because it is not one place.)

Top state/fuel rows:

| Region | Fuel | TWh |
|---|---|---:|
| `brazil-rn-wind` | wind | 8.029 |
| `brazil-bahia-wind` | wind | 6.314 |
| `brazil-mg-solar` | solar | 1.807 |
| `brazil-ce-wind` | wind | 1.572 |
| `brazil-piaui-wind` | wind | 1.460 |

Reason codes (`cod_razaorestricao`): ENE energy/surplus, CNF reliability requirements, REL external (transmission) unavailability. Roughly half of Brazil's 2025 curtailment is oversupply, a third reliability, an eighth transmission outage.

## Why the first estimate is lower than in September

On 2026-09-10 the first estimate in the same 24 files came to 37.2 TWh (26.2 wind, 11.0 solar), and now it is 28.5. They have the same half hours and nearly the same limits today, but a lower reference. The files are dated 2026-12-23, and version 1.6 of the dictionary, of 2026-12-18, gives the likely reason: for a group of plants the reference is the sum of those with valid wind (or sun) and availability data. The others count as zero.

So both figures are too low, and by how much can be judged from the half hours without a limit, where the reference should be about what the plants made:

| 2025 | Made without a limit, TWh | ONS's reference for it, TWh | Covered |
|---|---:|---:|---:|
| Wind | 72.5 | 64.3 | 89% |
| Solar | 14.3 | 8.8 | 62% |

Scaled up by that, the first estimate for 2025 would be about 35 TWh and the final figure about 29. Counts made from the files as they were agree with the first: Volt Robotics has 4,021 MW on average, or 35.2 TWh ([balance for 2025](https://agenciainfra.com/blog/wp-content/uploads/2026/01/VoltRobotics_AnaliseCurtailment_Balanco-2025_Janeiro-2026.pdf)).

The floor takes the files as they are now. It is what ONS says, and anyone can add it up. The 8.7 TWh that are gone from the first estimate, and the 5.0 between it and the final figure, are in `data/source-verified-floor/2025-outside.csv`.

**It will change again.** ONS is calculating September 2023 to 10 February 2025 anew, with data that the plants had to send in by 2026-12-18, and publishes the result by March 2027 ([Madrona](https://madronaadvogados.com.br/publicacoes/conhecimento-em-foco/ons-inicia-recebimento-de-dados-para-recalculo-da-apuracao-de-constrained-off-de-usinas-eolicas-e-fotovoltaicas/)).

## History

- **2026-12-30:** 28.520 → 23.537 TWh, because the count takes ONS's final figure in place of its first estimate. The files are the same as on 2026-12-26.
- **2026-12-26:** 37.182 → 28.520 TWh, see above. ONS has also moved some plants to another state, by the half hours with a limit: wind from Ceará to Paraíba and Rio Grande do Norte and from Bahia to Minas Gerais (`brazil-mg-wind`, 0.021 TWh, is new), and solar from Ceará to Rio Grande do Norte. So a state cannot be compared with its row of September. Paraíba's wind went up for that reason, from 0.519 to 0.623 TWh.
- **2026-05-08 (superseded):** this note reported 3.808 TWh using `max(val_geracaoreferenciafinal − val_geracao, 0)` on all rows. Until December 2026 that column was populated only for REL half-hours (empty in 97.3% of 2025-06 wind rows), so the figure was the CCEE-compensable REL slice, not curtailment. Now it is filled for every reason, and the same formula gives the count above. Its top row then, `brazil-bahia-wind` 2.011 TWh, was 8.995 in September.
- **Dashboard loader:** used `max(0, referencia − limitada)` on limited half-hours from 2026-05-17 (eabf8e5), which gives 35.4 TWh for 2025 — ~4% low because the cap binds in only 37–42% of limited intervals. Aligned to the GNRa definition in PR #960, and to the final figure on 2026-12-30.

## Exclusions

- Do not report the integral of `val_geracaolimitada` as energy.
- Do not infer zeroes for states/fuels absent from the ONS constrained-off monthly files.
- Do not include `brazil-other-*` residual buckets in the floor.
- Do not treat Brazil's annual floor as a global floor; it is one official source-cleared country slice.
