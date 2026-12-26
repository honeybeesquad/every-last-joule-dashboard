# Validation — Nova Scotia (`nova-scotia`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `nova-scotia`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** wind
- **Source:** Output of its wind farms in 2022, with a little from the tide and the sun: 13% of the province's 8.8 TWh, from the federal government's overview of clean electricity. No figure for curtailed wind is collected, so the waste is unpublished.
- **Source URL:** [https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-nova-scotia.html](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-nova-scotia.html)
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

The row shows the output of its wind farms, with a little from the tide and the sun, 1.14 TWh. The federal government's [overview of clean electricity](https://www.canada.ca/en/services/environment/weather/climatechange/climate-plan/clean-electricity/overview-nova-scotia.html) has 8.8 TWh for the province in 2022, 13% of it from wind, tide and sun: about 1.14 TWh.

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- The output is of 2022. For 2025 the utility has the output of its own wind farms (0.26 TWh) and that of all private producers together (1.7 TWh), so there is no newer figure for wind.

## Links

- Backfill archive: `data/historical/backfill/*_nova-scotia_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
