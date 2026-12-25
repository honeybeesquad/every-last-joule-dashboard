# Validation — Russia (Murmansk) (`russia-murmansk-wind`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `russia-murmansk-wind`
- **Country:** RUS
- **Tier:** estimated
- **Kind:** wind
- **Source:** No curtailment series collected; grid present, waste unpublished. The system operator (SO UPS) reported limits of 84 MW in September 2024 and 77 MW in November, but not the energy. The former 0.07 TWh/yr was an estimate from those two, so it was dropped in December 2026.
- **Source URL:** [https://www.so-ups.ru/functioning/markets/surveys/renewable/2024/](https://www.so-ups.ru/functioning/markets/surveys/renewable/2024/)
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

Until 2026-12-25 the row served about 0.07 TWh a year, 5.8 GWh in the last 30 days before the change. It was one yearly figure, spread over a typical shape. The source line above says why it was dropped. The row was labelled anchored (T2).

The system operator's monthly reports on renewables for 2024 (`so-ups.ru/functioning/markets/surveys/renewable/2024/`) name the limits on the Kola Peninsula in MW. They do not say how long each one lasted, so they give no energy.

## Known limitations

- No published volume of curtailment was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero.
- The row is a part of a country, and the output table has whole countries only, so it shows no output.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_russia-murmansk-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
