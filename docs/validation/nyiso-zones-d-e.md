# Validation — NYISO Zones D+E (`nyiso-zones-d-e`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `nyiso-zones-d-e`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** EIA NYISO wind output × 1.1%, the share curtailed in 2025. Zones D and E had 34% of it (NYISO).
- **Source URL:** [https://www.nyiso.com/documents/20142/29609937/2025-NYCA-Renewables-Presentation.pdf/eec3027f-e47a-92e9-4b33-d83e4c547cc6](https://www.nyiso.com/documents/20142/29609937/2025-NYCA-Renewables-Presentation.pdf/eec3027f-e47a-92e9-4b33-d83e4c547cc6)
- **Loader:** [`nyiso.json.ts`](../../src/data/nyiso.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| 2023 | — | — | 0.122 | — | — |

## Published anchors

- **TSO annual curtailment (latest published):** NYISO statewide ~0.162 TWh wind (2023); Zones D+E ~75% share
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

_No backfill and no TSO anchor. Region relies solely on the live snapshot; nothing to triangulate against._

## Known limitations

- The output is read live, and how much is lost is not: the rate is the whole grid's for 2025. Which part belongs to these zones is the operator's share for the same year. A month can be well above or below it. That is why the row is T1b with ±50%, and since 2026-12-25 no longer T1a.

## Links

- Loader source: [`nyiso.json.ts`](../../src/data/nyiso.json.ts)
- Backfill archive: `data/historical/backfill/*_nyiso-zones-d-e_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
