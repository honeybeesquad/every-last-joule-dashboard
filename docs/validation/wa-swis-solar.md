# Validation — Western Australia Solar (SWIS) (`wa-swis-solar`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `wa-swis-solar`
- **Country:** AUS
- **Tier:** estimated
- **Kind:** solar
- **Source:** AEMO WEM Facility SCADA, solar output × 8%. The share is assumed, not published.
- **Source URL:** [https://data.wa.aemo.com.au/](https://data.wa.aemo.com.au/)
- **Loader:** _(no single-file loader — see multi-region source)_
- **Structural gap:** no

## Calibration

- **Rate source documented in:** nowhere: the rate is assumed
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

No backfill is archived, and no published volume of lost solar was found to compare with.

## Known limitations

- The rate is assumed. It was credited to a figure of AEMO's for 2024, about 0.4 TWh lost, and no document with that figure was found in December 2026.
- The hours follow the output. Cuts come at low demand and at limits of the grid, and not in step with it.

## Links

- Loader source: _(no single-file loader — see multi-region source)_
- Backfill archive: `data/historical/backfill/*_wa-swis-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
