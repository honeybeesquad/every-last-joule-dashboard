# Validation — Curaçao (`curacao`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `curacao`
- **Country:** CUW
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Aqualectra, annual report 2025: wind and solar output. Waste unpublished.
- **Source URL:** [https://www.aqualectra.com/wp-content/uploads/2026/04/IUH-Annual-Report-2025_.pdf](https://www.aqualectra.com/wp-content/uploads/2026/04/IUH-Annual-Report-2025_.pdf)
- **Loader:** _(unpublished grid marker — see `src/lib/tso-grid-markers.ts`)_
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — nothing is estimated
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

New on 2026-12-26. The utility, Aqualectra, counts 331 GWh of wind power and 9 GWh of solar power in 2025 (yearly report, pp. 26-27).

## Known limitations

- No figure for curtailed wind or solar is collected, so the waste is marked unpublished, not zero.
- The output leaves out what households use of their own solar power.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_curacao_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
