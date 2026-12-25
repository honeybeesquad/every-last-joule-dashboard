# Validation — PJM Wind (`pjm-wind`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pjm-wind`
- **Country:** USA
- **Tier:** estimated
- **Kind:** wind
- **Source:** EIA-930 PJM wind output. Waste unpublished: neither PJM nor its market monitor gives a volume. Berkeley Lab found only that at least 0.1% of the wind output was curtailed in 2023
- **Source URL:** [https://escholarship.org/content/qt5697p8s6/qt5697p8s6.pdf](https://escholarship.org/content/qt5697p8s6/qt5697p8s6.pdf)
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
Until 2026-12-25 the row multiplied the output by an assumed 2% and was labelled live (T1a). That gave 75 GWh in the last 30 days before the change, from an output of 3,726 GWh. It was credited to a PJM study on renewables and to the market monitor's report for 2024, without a page or a figure.

Neither PJM nor its market monitor gives a volume (state of the market report for 2025). Berkeley Lab's [wind market report](https://escholarship.org/content/qt5697p8s6/qt5697p8s6.pdf) of 2024 says on page 38 that at least 0.1% of the wind output was curtailed in 2023. A software firm, [Amperon](https://www.amperon.co/blog/us-solar-and-wind-curtailment-is-exploding), saw cuts rise about sixfold in 2024, but names no MWh.
<!-- END MANUAL -->

## Known limitations

- No published volume was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero. Do not read its zero `profile` as a finding.
- EIA-930 output is preliminary: grid operators report it within a day or two and may correct it later.
- One marker stands for a grid area that covers several states.

## Links

- Loader source: [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- Backfill archive: `data/historical/backfill/*_pjm-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
