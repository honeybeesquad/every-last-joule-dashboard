# Validation — PacifiCorp West Solar (`pacw-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pacw-solar`
- **Country:** USA
- **Tier:** estimated
- **Kind:** solar
- **Source:** EIA-930 PacifiCorp West solar output. Waste unpublished
- **Source URL:** [https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data](https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data)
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
Until 2026-12-25 the row multiplied the output by an assumed 1.5% and was labelled anchored (T2). That gave 0.41 GWh in the last 30 days before the change, from an output of 28 GWh. The rate came from planning studies and named no count of curtailed output.

The [rate case in Oregon](https://edocs.puc.state.or.us/efdocs/HAG/ue433hag334956056.pdf) that names curtailed shares covers the wind farms in Wyoming, in PacifiCorp's eastern area.
<!-- END MANUAL -->

## Known limitations

- No published volume was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero. Do not read its zero `profile` as a finding.
- EIA-930 output is preliminary: grid operators report it within a day or two and may correct it later.
- One marker stands for a grid area that covers several states.

## Links

- Loader source: [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- Backfill archive: `data/historical/backfill/*_pacw-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
