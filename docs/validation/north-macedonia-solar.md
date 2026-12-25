# Validation — North Macedonia Solar (`north-macedonia-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `north-macedonia-solar`
- **Country:** MKD
- **Tier:** estimated
- **Kind:** solar
- **Source:** No curtailment series collected; grid present, waste unpublished. In May 2025 the grid operator (MEPSO) was allowed to disconnect solar plants over the holidays, as at Easter, but no volume was given. The former 0.02 TWh/yr was an assumed 2% of the output, so it was dropped in December 2026.
- **Source URL:** [https://serbia-energy.eu/north-macedonia-temporarily-disconnects-solar-power-plants-to-maintain-grid-stability-during-may-day-holidays/](https://serbia-energy.eu/north-macedonia-temporarily-disconnects-solar-power-plants-to-maintain-grid-stability-during-may-day-holidays/)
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

Until 2026-12-25 the row served about 0.02 TWh a year, 1.6 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped.

The country's solar output was 0.89 TWh in 2024 ([table](../../data/national-generation.json), from Our World in Data), so the former figure came to 2% of it.

So cuts do happen: the regulator allowed them because solar plants made more than the system could take over the holidays. Solar stood at about 1.2 GW at the end of 2025. The Energy Community's secretariat found in 2023 that MEPSO does not report solar output to ENTSO-E as it should.

## Known limitations

- No published volume of curtailment was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_north-macedonia-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
