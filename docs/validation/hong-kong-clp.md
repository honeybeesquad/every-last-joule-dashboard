# Validation — Hong Kong CLP (`hong-kong-clp`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `hong-kong-clp`
- **Country:** HKG
- **Tier:** estimated
- **Kind:** solar
- **Source:** Output of the solar panels on CLP's grid in 2024, about 375 GWh: Hong Kong's made 391 (Ember, yearly electricity data), about 16 of them on HK Electric's grid. No figure for curtailed solar is collected, so the waste is unpublished.
- **Source URL:** [https://ember-energy.org/data/yearly-electricity-data/](https://ember-energy.org/data/yearly-electricity-data/)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The row shows the output of the solar panels on CLP's grid, 375 GWh. Hong Kong's solar panels made 391 GWh in 2024 ([table of yearly outputs](../../data/national-generation.json), Ember). About 16 of them are on the grid of Hong Kong Electric, the city's other utility, by its [report](https://www.hkelectric.com/documents/en/CorporateSocialResponsibility/CorporateSocialResponsibility_CDD/Documents/SR2025E.pdf) for 2025. The rest, about 375 GWh, is on CLP's.

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The two numbers are of different years, so the output is approximate.

## Links

- Backfill archive: `data/historical/backfill/*_hong-kong-clp_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
