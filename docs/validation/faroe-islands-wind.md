# Validation — Faroe Islands Wind (`faroe-islands-wind`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `faroe-islands-wind`
- **Country:** FRO
- **Tier:** estimated
- **Kind:** wind
- **Source:** Faroese Environment Agency: about 72 GWh of wind power not used in 2023
- **Source URL:** [https://orkan.fo/orkuframleidsla-og-orkunytsla-i-foroyum-i-2023](https://orkan.fo/orkuframleidsla-og-orkunytsla-i-foroyum-i-2023)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** about 72 GWh of wind power not used in 2023, by the Environment Agency (Umhvørvisstovan). The utility's battery and its synchronous condensers, which let the grid carry more wind, were not yet in full use.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Small grids and missing territories"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Environment Agency, 2023: 0.072 TWh of wind power not used
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

New on 2026-12-26. The utility (SEV) says that it used 68% of the wind energy [in 2024](https://www.sev.fo/um-okkum/midlar-og-samskifti/tidindi/urslitid-hja-sev-fyri-2024-a-sama-stoedi-sum-undanfarna-ar), and 53% in 2022. It took in 153 GWh of wind power in 2024, so about 72 GWh were lost in that year too.

The broadcaster [KVF](https://kvf.fo/netvarp/sv/2025/01/17/31-millionir-fyri-obruktan-streym) reported in January 2025 that two private wind farms had delivered 225 of the 357 GWh that they could have made since 2022, and that SEV pays 30.9 million kroner for the rest.

The volume is 80% of the 90 GWh of wind power that was used in 2023 ([table](../../data/national-generation.json), from Ember). That share is why `tests/data/statics-anchor-vs-generation.test.ts` names this row.

## Known limitations

- No figure for a later year was found, so the row shows the loss of 2023.
- The agency gives no months or hours, so the volume is spread evenly over the year.
- The row covers all of the islands. Its marker stands south of Tórshavn, clear of the one for hydro.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_faroe-islands-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
