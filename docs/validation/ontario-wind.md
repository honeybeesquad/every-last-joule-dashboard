# Validation — Ontario Wind (`ontario-wind`)

Last updated: 2026-12-26 · Sprint: rates without a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ontario-wind`
- **Country:** CAN
- **Tier:** estimated
- **Kind:** wind
- **Source:** IESO: hourly output of the wind plants of 20 MW or more. Waste unpublished.
- **Source URL:** [https://reports-public.ieso.ca/public/GenOutputCapability/](https://reports-public.ieso.ca/public/GenOutputCapability/)
- **Loader:** [`ontario-output.json.ts`](../../src/data/ontario-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the hourly output of 45 plants, about 1.6 TWh in the 30 days to 25 December 2026.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** [Macdonald-Laurier Institute](https://macdonaldlaurier.ca/wp-content/uploads/2024/09/20240724_Wind-power-Sepulveda_PAPER-v13-FINAL.pdf), September 2024, p. 25: 1.3 TWh a year, the average of 2020 to 2023

## Discrepancy analysis

<!-- BEGIN MANUAL -->
The grid operator, IESO, turns wind down when Ontario has more power than it can use, and publishes no count of it. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

The one volume that we found is the Macdonald-Laurier Institute's: 1.3 TWh a year, the average of 2020 to 2023, a tenth of the output. It would be too high for today. The water that Ontario Power Generation spilled for the same reason came to 2,191 GWh a year in those four years, to 350 in 2024 and to 751 in 2025 ([`ontario-hydro`](./ontario-hydro.md)). The [Market Surveillance Panel's yearly reports](https://oeb.ca/node/521) for 2022 to 2025 have no volume.

Until 2026-12-26 the row was the output × 4%, a share without a source: 63 GWh in those 30 days.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Smaller wind plants, on the distribution grids, are not in the report.
- The report's forecast does not show the cuts. It follows the output by an hour, and over those 30 days it was 0.8% under it.
- Idea for a count: plant by plant, the forecast less the output only where a plant falls far short of its forecast within the hour.
<!-- END MANUAL -->

## Links

- Loader source: [`ontario-output.json.ts`](../../src/data/ontario-output.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
