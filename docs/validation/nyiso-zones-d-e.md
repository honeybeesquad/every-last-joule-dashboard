# Validation — NYISO Zones D+E (`nyiso-zones-d-e`)

Last updated: 2026-12-26 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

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

- **TSO annual curtailment (latest published):** 0.025 TWh of wind in 2025, 21.2 GWh in the North zone and 3.9 in the Mohawk Valley ([2025 NYCA Renewables](https://www.nyiso.com/documents/20142/29609937/2025-NYCA-Renewables-Presentation.pdf/eec3027f-e47a-92e9-4b33-d83e4c547cc6), slide 30). In 2023 the state had 0.162 TWh, about 75% of it here.
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

There is no backfill for the zones. The operator's count for 2025 is the anchor: the state's rate and the zones' share of the loss both come from it.

## Known limitations

- The output is read live, and how much is lost is not: the rate is the whole grid's for 2025. Which part belongs to these zones is the operator's share for the same year. A month can be well above or below it. That is why the row is T1b with ±50%, and since 2026-12-25 no longer T1a. There is no output by zone, so the output shown is 52% of the state's, the zones' share of its wind capacity at the end of 2025 (1,485 of 2,861 MW, slides 6 and 7).

## Links

- Loader source: [`nyiso.json.ts`](../../src/data/nyiso.json.ts)
- Backfill archive: `data/historical/backfill/*_nyiso-zones-d-e_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
