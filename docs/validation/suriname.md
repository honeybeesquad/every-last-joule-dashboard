# Validation — Suriname (`suriname`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `suriname`
- **Country:** SUR
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Staatsolie, annual report 2025: output of the Afobaka dam. Waste unpublished.
- **Source URL:** [https://www.staatsolie.com/media/jyijfnix/staatsolie-annual-report-2025-web.pdf](https://www.staatsolie.com/media/jyijfnix/staatsolie-annual-report-2025-web.pdf)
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

New on 2026-12-26. The Afobaka dam made 865.6 GWh in 2025, by the yearly report of Staatsolie, which owns it (p. 28). Until June 2026 the same id stood for a gas flare offshore, in versions 1.2.0 to 1.3.2 of the dataset. No old figure is left in the site's history.

## Known limitations

- No figure for spilled water is collected, so the waste is marked unpublished, not zero.
- The marker stands at the dam.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_suriname_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
