# Validation — Northwest Territories (`northwest-territories`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `northwest-territories`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Output of its hydro plants in 2022, 75% of the territory's 0.32 TWh, from the federal government's overview of clean electricity. Many of its communities run on diesel. No figure for spilled water is collected, so the waste is unpublished.
- **Source URL:** [https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-northwest-territories.html](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-northwest-territories.html)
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

The row shows the output of its hydro plants, 240 GWh. The federal government's [overview of clean electricity](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-northwest-territories.html) has 0.32 TWh for the territory in 2022, 75% of it from water: about 0.24 TWh.

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The output is of 2022.

## Links

- Backfill archive: `data/historical/backfill/*_northwest-territories_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
