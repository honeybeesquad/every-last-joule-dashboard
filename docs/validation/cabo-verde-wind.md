# Validation — Cabo Verde Wind (`cabo-verde-wind`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `cabo-verde-wind`
- **Country:** CPV
- **Tier:** estimated
- **Kind:** wind
- **Source:** Cabeólica, yearly report 2025: its wind farms had 116.3 GWh available and made 89.2
- **Source URL:** [https://cabeolica.com/wp-content/uploads/2026/08/Relatorio_e_Contas_2025_PT.pdf](https://cabeolica.com/wp-content/uploads/2026/08/Relatorio_e_Contas_2025_PT.pdf)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 27.1 GWh in 2025. Cabeólica's four wind farms had 116,320 MWh available and made 89,181 (yearly report 2025, chart on p. 22).
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Small grids and missing territories"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Cabeólica, 2025: 0.027 TWh between the energy available and the energy made
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-26. The same report gives 88,664 MWh available and 71,714 made in 2024, and 88,329 and 71,755 in 2023. A table on p. 7 has 79% of the available energy used in 2025, which would make the loss about 24 GWh.

The report does not say why the wind farms made less than they could. It names limits of the islands' grids, above all on Sal and São Vicente, and says that the turbines were ready 97% of the time or more. A [review of 2019](https://islandstudiesjournal.org/article/84532-options-for-achieving-cape-verde-s-100-renewable-electricity-goal-a-review/attachment/173531.pdf) (p. 46) has the same gap for 2017: the utility took 75% of what the wind farms could have made, and 54% on Sal.

The volume is 34% of the 80 GWh of wind power on record for 2024 ([table](../../data/national-generation.json), from Ember). That share is why `tests/data/statics-anchor-vs-generation.test.ts` names this row.

## Known limitations

- A small part of the gap may be losses inside the wind farms, not power that the grid refused.
- The report gives no months or hours, so the volume is spread evenly over the year.
- The row covers Cabeólica's wind farms on Santiago, São Vicente, Sal and Boa Vista. Its marker stands on Sal.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_cabo-verde-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
