# Validation — Isle of Man (`isle-of-man`)

Last updated: 2026-12-27 · Sprint: Small territories without a row · Paper section: Technical Validation §4.2

## Source

- **Region id:** `isle-of-man`
- **Country:** IMN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** United Nations, Energy Statistics Yearbook 2023: hydro output. Waste unpublished.
- **Source URL:** [https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf)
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

New on 2026-12-27. Ember's yearly data, which decides which country gets a row, leaves the territory out. The United Nations' [energy statistics yearbook](https://unstats.un.org/unsd/energystats/pubs/yearbook/2023/t33.pdf) (table 33, p. 464) has 3 GWh of hydro in 2023, and 4 in 2021. The Sulby station makes over 3 GWh in an average year ([Isle of Man Today](https://www.iomtoday.co.im/news/forty-years-of-hydro-electric-power-240349)).

## Known limitations

- No figure for spilled water is collected, so the waste is marked unpublished, not zero.
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_isle-of-man_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
