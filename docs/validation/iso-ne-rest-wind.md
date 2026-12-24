# Validation — ISO-NE (rest) Wind (`iso-ne-rest-wind`)

Last updated: 2026-12-24 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `iso-ne-rest-wind`
- **Country:** USA
- **Tier:** live
- **Kind:** wind
- **Source:** EIA ISO-NE wind output × 2.1%, the share curtailed in 2025 (ISO-NE market monitor), less the 93% in Maine and Vermont
- **Source URL:** [https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf](https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf)
- **Loader:** _(no single-file loader — see multi-region source)_
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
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

<!-- BEGIN MANUAL -->
The rate is the share of New England's wind output curtailed in 2025: 94 GWh in the [market monitor's 2025 report](https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf) (page 76), of 4,531 GWh generated (EIA-930). Of this, 7% is placed outside Maine and Vermont, from the 2024 report. The history is in [iso-ne](./iso-ne.md).
<!-- END MANUAL -->

## Known limitations

No region-specific limitations recorded. See `docs/methodology/historical-backfill.md` §"Known limitations" for cross-cutting notes.

## Links

- Loader source: _(no single-file loader — see multi-region source)_
- Backfill archive: `data/historical/backfill/*_iso-ne-rest-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
