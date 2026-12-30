# At which hours are wind and solar power lost? A test of the models (2026-12-26)

Rows whose operator does not count the loss by the hour get their hours from a model:

- **Output × rate** (Path B, see `docs/methodology/live-data-paths.md`): a share of the live output, so the loss has the hours of the output.
- **A typical day** (T3): a yearly or monthly volume on a fixed shape. For lost wind in China that was the wind's own day, which blows a little more at night.

Five operators do count the loss by the hour, plant by plant: Great Britain, Spain, Poland, eastern Australia and Brazil ([#2124](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/2124) has the files and the hours). So the models can be held against counts.

## Method

- **26 fleets in 2025:** wind and solar of Spain, Poland, four states of Australia and seven states of Brazil (Minas Gerais without its wind, which was counted only from June), and Great Britain's wind.
- **Output:** from the same operators. Spain's final programme (REE's daily I3DIA files, sheet 02), Poland's report `his-wlk-cal` (PSE), Great Britain's generation mix (NESO), the dispatched wind and solar in AEMO's `DISPATCHREGIONSUM`, and `val_geracao` in ONS's files on cuts. All of it is output after the cuts, as on the site.
- **Brazil's count here is ONS's first estimate.** The hourly file has its final figure since 2026-12-30, which moves 2% to 10% of a state's wind loss to other hours of the day. The share around solar noon is about one point higher by it, so what follows still holds.
- **Error:** for each month, the average day of the model and of the count, in 24 UTC hours, scaled to the same energy. The error is the share of the energy that the model has at the wrong hour (half the sum of the 24 absolute differences). The months are weighted by their counted loss.

## Results

"Typical day" is the wind's own day that China's rows had: 65% to 100% of its peak, which falls ten hours after solar noon. "55% at noon" gives 55% of the loss the shape of the sun around solar noon and leaves 45% on the model named.

| Fleet | Counted loss, GWh | Error of output × rate | Its peak, against the counted one | Error with 55% at noon | Error of the typical day | Error with 55% at noon |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Great Britain, wind | 10,226 | 5% | 90% | 35% | 7% | 33% |
| Spain, wind | 1,171 | 19% | 77% | 27% | 17% | 28% |
| Poland, wind | 395 | 43% | 44% | 34% | 43% | 34% |
| New South Wales, wind | 224 | 53% | 39% | 24% | 53% | 24% |
| Queensland, wind | 155 | 68% | 46% | 29% | 56% | 25% |
| South Australia, wind | 1,145 | 52% | 51% | 18% | 46% | 17% |
| Victoria, wind | 2,031 | 47% | 49% | 16% | 45% | 15% |
| Bahia, wind | 7,941 | 49% | 62% | 23% | 41% | 23% |
| Ceará, wind | 1,868 | 62% | 50% | 24% | 53% | 20% |
| Paraíba, wind | 623 | 63% | 44% | 27% | 54% | 24% |
| Pernambuco, wind | 426 | 67% | 56% | 29% | 54% | 25% |
| Piauí, wind | 2,061 | 62% | 47% | 26% | 55% | 25% |
| Rio Grande do Norte, wind | 9,189 | 39% | 70% | 12% | 32% | 13% |
| **Wind without Great Britain** | **27,230** | **47%** | | **19%** | **40%** | **19%** |
| Spain, solar | 3,500 | 17% | 75% | | | |
| Poland, solar | 982 | 22% | 67% | | | |
| New South Wales, solar | 1,615 | 18% | 71% | | | |
| Queensland, solar | 1,251 | 27% | 65% | | | |
| South Australia, solar | 525 | 29% | 78% | | | |
| Victoria, solar | 471 | 19% | 75% | | | |
| Bahia, solar | 1,575 | 32% | 85% | | | |
| Ceará, solar | 492 | 26% | 75% | | | |
| Minas Gerais, solar | 2,100 | 24% | 74% | | | |
| Paraíba, solar | 93 | 27% | 70% | | | |
| Pernambuco, solar | 536 | 16% | 85% | | | |
| Piauí, solar | 632 | 33% | 80% | | | |
| Rio Grande do Norte, solar | 460 | 27% | 73% | | | |
| **Solar** | **14,233** | **23%** | | | | |

Share of the counted wind loss within three and a half hours of solar noon: eastern Australia 64%, Brazil 58%, Poland 49%, Spain 33%, Great Britain 27%. A flat day would have 29%.

## What follows

1. **Output × rate has the right hours only where lines are the limit and the sun plays little part.** In Great Britain wind is lost when it blows. In the four grids with a lot of solar power, wind is lost when the sun fills the grid, not when the wind blows most, so the model has about half of the energy at the wrong hours and a peak that is too low.
2. **No simple change of the formula is better everywhere.** Tried on all 26 fleets: the square and the cube of the output, the output times the wind and solar of the whole grid (to the power 1, 2 and 3), and only the hours in which that sum is above its median or its 70th, 80th or 90th percentile. The error over all fleets is 32% with the plain output, and 32% to 54% with these.
3. **A share of the lost wind at solar noon is better in the four grids with a lot of solar power.** The best single share is 55%. Chosen on three of the countries and tried on the fourth, it is 55% each time. Each country has its own best share: Australia 70%, Brazil 55%, Poland 50%, Spain 30%. In Great Britain any share makes things worse.
4. **So the rule needs evidence for the grid it is used on.** China has it: more than 70% of its lost wind and solar falls between 10:00 and 17:00, which leads to the same 55% (`docs/methodology/china-provinces.md`, "The hours of the day").
5. **Rows with live output keep output × rate.** For Texas, MISO, New York, New England, South Africa, Italy, Finland, Croatia and Germany's distribution grids no published share by hour was found. Trade reports call midday the problem in South Africa ([TechCentral](https://techcentral.co.za/solar-curtailment-cost-nersa-rules/)), without a figure. Their volumes do not depend on this. Their hours do, and `docs/known-limitations.md`, "The hours of a modelled loss", says so.
