# Validation — Åland (`aland`)

Last updated: 2026-12-27 · Sprint: Small territories without a row · Paper section: Technical Validation §4.2

## Source

- **Region id:** `aland`
- **Country:** ALA
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Statistics Åland (ÅSUB): wind and solar output in 2025. Waste unpublished.
- **Source URL:** [https://www.asub.ax/sites/default/files/media/document/ALSIFF26%20ENG.pdf](https://www.asub.ax/sites/default/files/media/document/ALSIFF26%20ENG.pdf)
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

New on 2026-12-27. Ember's yearly data, which decides which country gets a row, leaves the territory out. Its statistics office has 202 GWh of wind and about 16 of solar for 2025 ([ÅSUB](https://www.asub.ax/sites/default/files/media/document/ALSIFF26%20ENG.pdf), p. 3). The solar figure is worked out from the panels' capacity.

## Known limitations

- No figure for curtailed wind or solar is collected, so the waste is marked unpublished, not zero.
- Finland's statistics count this output too, so it is in the yearly figures of that country as well.
- The marker stands near [Långnabba](https://gem.wiki/L%C3%A5ngnabba_wind_farm), the largest wind farm (40 MW).
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_aland_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
