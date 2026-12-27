# Validation — Vietnam (`vietnam`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `vietnam`
- **Country:** VNM
- **Tier:** estimated
- **Kind:** solar
- **Source:** Ember, yearly electricity data: the country's yearly output. The grid operator (NSMO) puts its daily reports in PDF files, on a server that refuses the site's requests. No count of curtailed solar was found: the 365 GWh for 2020 come from the press. Waste unpublished.
- **Source URL:** [https://ember-energy.org/data/yearly-electricity-data/](https://ember-energy.org/data/yearly-electricity-data/)
- **Loader:** [`vietnam.json.ts`](../../src/data/vietnam.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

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

The row shows the country's solar output of a year, 33.8 TWh in 2025, from the [table of yearly outputs](../../data/national-generation.json) (Ember). No figure for lost output is collected here, so do not read the zero `profile` as a finding.

Until 2026-12-27 this page named about 3 TWh of curtailed solar output for 2024, without a document behind it. None was found in December 2026.

What was found in print ([`docs/data-source-log.md`](../data-source-log.md), "Vietnam 2026 probe"): the press has 365 GWh of solar curtailed in 2020, and an estimate made in 2021 by the state utility EVN and the Institute of Energy says that wind and solar farms could lose 1.68 TWh in that year. No count for a later year was found.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.

## Links

- Backfill archive: `data/historical/backfill/*_vietnam_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
