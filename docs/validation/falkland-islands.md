# Validation — Falkland Islands (`falkland-islands`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `falkland-islands`
- **Country:** FLK
- **Tier:** estimated
- **Kind:** wind
- **Source:** Falkland Islands Government, energy strategy: output of the Sand Bay wind farm. Waste unpublished.
- **Source URL:** [https://www.gov.fk/environment/wp-content/uploads/sites/6/2025/09/Energy-Strategy-and-Appendices.pdf](https://www.gov.fk/environment/wp-content/uploads/sites/6/2025/09/Energy-Strategy-and-Appendices.pdf)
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

New on 2026-12-26. The Sand Bay wind farm made 5.5 GWh in the year to June 2018, about 30% of the power of Stanley. That is the latest yearly figure in the government's energy strategy.

## Known limitations

- No figure for curtailed wind is collected, so the waste is marked unpublished, not zero.
- No later figure for the output was found.
- The marker stands near Stanley.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_falkland-islands_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
