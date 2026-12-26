# Validation - Brazil ONS Annual Floor 2025

Last updated: 2026-12-26 (added up again, because ONS has rewritten its files: 28.5 TWh, where they had 37.2 in September - see "Why it is lower than in September")

## Source

- **Country:** BRA
- **Rows covered:** Brazil state/fuel rows in `data/source-verified-floor/2025.csv`
- **Source:** ONS Brazil open data, constrained-off wind and photovoltaic half-hourly time series
- **Wind dataset:** `restricao_coff_eolica_tm`
- **Solar dataset:** `restricao_coff_fotovoltaica_tm`
- **Source URL pattern:** `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/<dataset>/RESTRICAO_COFF_<fuel>_YYYY_MM.csv`
- **Data dictionary:** `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_eolica_tm/DicionarioDados_RestricaoContrainedoff_UsiEolicas.json` (and `…UsiFotovoltaica.json`)
- **Research artifact:** `docs/research/2026-12-26-brazil-ons-calendar-year-2025.md` (the one of 2026-09-10 has the files as they were then)

## Definition

The annual floor is ONS's own frustrated-generation quantity, `val_geracaonaorealizadaapurada` (GNRa), as the dictionary defines it:

> estimativa de geração frustrada … diferença entre a geração de referência e a geração verificada (se menor que zero, GNRa = 0), nos períodos em que houve limitação de geração

```text
sum(max(val_geracaoreferencia - val_geracao, 0) * 0.5h)   over half-hours where val_geracaolimitada is non-null
```

All files of 2025 have GNRa as a column since December 2026, and it is read directly. The recomputation gives the same, to the kW, in all 1.43 million half hours with a limit.

Fields deliberately not used:

- `val_geracaoreferenciafinal` — what ONS sends to CCEE for the settlement: the reference cut to the declared availability, with a tolerance. By it 2025 comes to 23.5 TWh. The declared availability of many plants is far below what they made (Sol do Cerrado, September 2025: 57 MW declared and 259 MW made, on average from 9:00 to 15:00), so it is not used here. Until December 2026 the column was filled for REL half-hours only.
- `val_geracaolimitada` as energy — it is the limit ONS imposed, not lost energy. Its integral (63 TWh for 2025) is not a curtailment figure and is not reported.

## Calendar Coverage

All twelve monthly files for 2025, wind and solar, retrieved 2026-12-26; no file skipped.

## 2025 Result

| Fuel | Source-verified floor TWh | of which ENE | CNF | REL |
|---|---:|---:|---:|---:|
| Wind | 22.504 | 11.50 | 7.95 | 3.06 |
| Solar | 6.016 | 3.69 | 1.54 | 0.79 |
| **Total** | **28.520** | 15.18 | 9.49 | 3.85 |

(`brazil-other-wind`, the residual bucket for the other states, carries a further 0.002 TWh and is excluded from the floor because it is not one place.)

Top state/fuel rows:

| Region | Fuel | TWh |
|---|---|---:|
| `brazil-rn-wind` | wind | 9.189 |
| `brazil-bahia-wind` | wind | 7.941 |
| `brazil-mg-solar` | solar | 2.100 |
| `brazil-piaui-wind` | wind | 2.061 |
| `brazil-ce-wind` | wind | 1.868 |

Reason codes (`cod_razaorestricao`): ENE energy/surplus, CNF reliability requirements, REL external (transmission) unavailability. Roughly half of Brazil's 2025 curtailment is oversupply, a third reliability, an eighth transmission outage.

## Why it is lower than in September

On 2026-09-10 the same 24 files came to 37.2 TWh (26.2 wind, 11.0 solar). They have the same half hours and nearly the same limits today, but a lower reference. The files are dated 2026-12-23, and version 1.6 of the dictionary, of 2026-12-18, gives the likely reason: for a group of plants the reference is the sum of those with valid wind (or sun) and availability data. The others count as zero.

So the count is too low, and by how much can be judged from the half hours without a limit, where the reference should be about what the plants made:

| 2025 | Made without a limit, TWh | ONS's reference for it, TWh | Covered |
|---|---:|---:|---:|
| Wind | 72.5 | 64.3 | 89% |
| Solar | 14.3 | 8.8 | 62% |

Scaled up by that, 2025 would be about 35 TWh. Counts made from the files as they were agree: Volt Robotics has 4,021 MW on average, or 35.2 TWh ([balance for 2025](https://agenciainfra.com/blog/wp-content/uploads/2026/01/VoltRobotics_AnaliseCurtailment_Balanco-2025_Janeiro-2026.pdf)).

The floor takes the files as they are now. It is what ONS says, and anyone can add it up. The 8.7 TWh that are gone are in `data/source-verified-floor/2025-outside.csv`.

**It will change again.** ONS is calculating September 2023 to 10 February 2025 anew, with data that the plants had to send in by 2026-12-18, and publishes the result by March 2027 ([Madrona](https://madronaadvogados.com.br/publicacoes/conhecimento-em-foco/ons-inicia-recebimento-de-dados-para-recalculo-da-apuracao-de-constrained-off-de-usinas-eolicas-e-fotovoltaicas/)).

## History

- **2026-12-26:** 37.182 → 28.520 TWh, see above. ONS has also moved some plants to another state, by the half hours with a limit: wind from Ceará to Paraíba and Rio Grande do Norte and from Bahia to Minas Gerais (`brazil-mg-wind`, 0.021 TWh, is new), and solar from Ceará to Rio Grande do Norte. So a state cannot be compared with its row of September. Paraíba's wind went up for that reason, from 0.519 to 0.623 TWh.
- **2026-05-08 (superseded):** this note reported 3.808 TWh using `max(val_geracaoreferenciafinal − val_geracao, 0)` on all rows. Per the dictionary that column is populated only for REL half-hours (empty in 97.3% of 2025-06 wind rows), so the figure was the CCEE-compensable REL slice, not curtailment. Its top row, `brazil-bahia-wind` 2.011 TWh, is now 8.995.
- **Dashboard loader:** used `max(0, referencia − limitada)` on limited half-hours from 2026-05-17 (eabf8e5), which gives 35.4 TWh for 2025 — ~4% low because the cap binds in only 37–42% of limited intervals. Aligned to the GNRa definition in PR #960.

## Exclusions

- Do not report the integral of `val_geracaolimitada` as energy.
- Do not infer zeroes for states/fuels absent from the ONS constrained-off monthly files.
- Do not include `brazil-other-*` residual buckets in the floor.
- Do not treat Brazil's annual floor as a global floor; it is one official source-cleared country slice.
