# Validation — PacifiCorp East Wind (`pace-wind`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pace-wind`
- **Country:** USA
- **Tier:** estimated
- **Kind:** wind
- **Source:** EIA-930 PacifiCorp East wind output. Waste unpublished: a rate case has the curtailed share of the Wyoming wind farms for single months only, 11.9% in December 2023 and 0.1% a year later, after a new power line
- **Source URL:** [https://edocs.puc.state.or.us/efdocs/HAG/ue433hag334956056.pdf](https://edocs.puc.state.or.us/efdocs/HAG/ue433hag334956056.pdf)
- **Loader:** [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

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
- **Other:** —

## Discrepancy analysis

<!-- BEGIN MANUAL -->
Until 2026-12-25 the row multiplied the output by an assumed 2.5% and was labelled anchored (T2). That gave 46 GWh in the last 30 days before the change, from an output of 1,846 GWh. The rate came from planning studies and named no count of curtailed output.

A [rate case in Oregon](https://edocs.puc.state.or.us/efdocs/HAG/ue433hag334956056.pdf) (pages 11 and 12) shows how fast a rate goes out of date. The Wyoming wind farms lost 11.87% of their output in December 2023 and 0.11% a year later, after a new power line had opened. The figures for 2025 are blacked out.
<!-- END MANUAL -->

## Known limitations

- No published volume was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero. Do not read its zero `profile` as a finding.
- EIA-930 output is preliminary: grid operators report it within a day or two and may correct it later.
- One marker stands for a grid area that covers several states.

## Links

- Loader source: [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- Backfill archive: `data/historical/backfill/*_pace-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
