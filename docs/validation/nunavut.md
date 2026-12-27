# Validation — Nunavut (`nunavut`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `nunavut`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Its communities run on diesel, each with a grid of its own (Qulliq Energy). The federal government's overview of clean electricity has no renewable output for 2022, so there is none to show. No figure for curtailment is collected, so the waste is unpublished.
- **Source URL:** [https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-nunavut.html](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-nunavut.html)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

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

The row shows no output. The territory's communities run on diesel, each with a grid of its own. The federal government's [overview of clean electricity](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-nunavut.html) has no renewable output for 2022.

No figure for lost output is collected here either, so do not read the zeros as a finding.

## Known limitations

- Neither an output nor a loss is known, so the row is only a place on the map.

## Links

- Backfill archive: `data/historical/backfill/*_nunavut_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
