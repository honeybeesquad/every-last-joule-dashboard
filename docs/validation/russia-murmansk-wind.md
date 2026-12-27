# Validation — Russia (Murmansk) (`russia-murmansk-wind`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `russia-murmansk-wind`
- **Country:** RUS
- **Tier:** estimated
- **Kind:** wind
- **Source:** Estimate: 78 GWh a year. A study at St Petersburg's Polytechnic University (September 2025) finds that the Kola wind farm would have made 17.6% more without the limits of the power lines to Karelia, and the system operator (SO UPS) counts 442.7 GWh for 2025
- **Source URL:** [https://www.c-o-k.ru/articles/energoekonomicheskiy-analiz-raboty-arkticheskoy-vetroelektrostancii-v-kolskoy-energosisteme](https://www.c-o-k.ru/articles/energoekonomicheskiy-analiz-raboty-arkticheskoy-vetroelektrostancii-v-kolskoy-energosisteme)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 17.6% of the 442.654 GWh that the wind farm made in 2025, which is 77.9 GWh. The share is from Viktor V. Elistratov and Vyacheslav A. Antonov, "Energy and economic analysis of an Arctic wind farm in the Kola power system" ([SOK, September 2025](https://www.c-o-k.ru/articles/energoekonomicheskiy-analiz-raboty-arkticheskoy-vetroelektrostancii-v-kolskoy-energosisteme), pp. 76-79), and the output from the [system operator's report](https://www.so-ups.ru/fileadmin/files/company/markets/2025/res/res_dec_25.pdf) for December 2025.
- **Whose loss it is:** that of the Kola wind farm. The study names the limits of the power lines to Karelia as the reason. The operator's report gives the output by region, so a smaller wind farm could be in it.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Russia: the wind farm near Murmansk"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** SO UPS gives hours and power, not energy: the central control system held the wind farm back in 2,248 hours of 2025, by up to 165.9 MW, and dispatchers did in 57 more, by up to 184.0 MW
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Elistratov and Antonov, September 2025: without the limits the output would have been 17.6% larger

## Discrepancy analysis

78 GWh spread over the 2,305 hours of 2025 in which the farm was held back makes 34 MW on average. The operator's highest values are 166 and 184 MW.

The study has a second sentence on the same number: the output since January 2023 is 17.6% below plan. Taken that way, the loss would be 95 GWh a year. The row has the lower of the two readings.

The limits have grown. From January to October 2026 the operator counts 2,743 hours under the control system and 94 by dispatchers ([report](https://www.so-ups.ru/fileadmin/files/company/markets/2026/res/res_oct_26.pdf)), and 416.1 GWh of output. The farm made 496.7 GWh in 2023 and 538.7 in 2024 ([development plan](https://www.so-ups.ru/fileadmin/files/company/future_plan/public_discussion/2025/support_mat/29_Murmanskaja.pdf), p. 10).

Until 2026-12-25 the row served about 0.07 TWh a year and was labelled anchored (T2). That was an estimate from limits of 84 MW in September 2024 and 77 MW in November, whose length the reports of 2024 do not give. From 2026-12-25 to 2026-12-27 it said that the loss is unpublished.

## Known limitations

- The share is from one study and is for the time since January 2023. It is applied to the output of 2025.
- No hours are given, so the loss is spread evenly over the day and the year.
- The output beside the loss is the wind farm's own, 443 GWh in 2025.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_russia-murmansk-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
