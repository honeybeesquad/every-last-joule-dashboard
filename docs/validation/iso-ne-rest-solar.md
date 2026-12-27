# Validation — ISO-NE (rest) Solar (`iso-ne-rest-solar`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `iso-ne-rest-solar`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** solar
- **Source:** EIA ISO-NE solar output × 1.2%, the share curtailed in 2025 (ISO-NE market monitor)
- **Source URL:** [https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf](https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf)
- **Loader:** [`iso-ne.json.ts`](../../src/data/iso-ne.json.ts)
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
The rate is the share of New England's solar output curtailed in 2025: 19 GWh in the [market monitor's 2025 report](https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf) (page 76), of 1,602 GWh generated (EIA-930, with the plants that have a battery). The history is in [iso-ne](./iso-ne.md).
<!-- END MANUAL -->

## Known limitations

- The output is read live, and how much is lost is not: the rate is the whole grid's for 2025. A month can be well above or below it. That is why the row is T1b with ±50%, and since 2026-12-25 no longer T1a.

## Links

- Loader source: [`iso-ne.json.ts`](../../src/data/iso-ne.json.ts)
- Backfill archive: `data/historical/backfill/*_iso-ne-rest-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
