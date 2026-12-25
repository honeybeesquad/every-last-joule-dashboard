# Validation — BPA Solar (`bpa-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `bpa-solar`
- **Country:** USA
- **Tier:** estimated
- **Kind:** solar
- **Source:** EIA-930 BPA solar output. Waste unpublished: BPA had no oversupply event in 2024, and no count of other cuts was found
- **Source URL:** [https://www.bpa.gov/-/media/Aep/transmission/joint-operating-committee/omp-ppt-for-bpa-annual-joc-presentation2025.pdf](https://www.bpa.gov/-/media/Aep/transmission/joint-operating-committee/omp-ppt-for-bpa-annual-joc-presentation2025.pdf)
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
Until 2026-12-25 the row multiplied the output by an assumed 2% and was labelled live (T1a). That gave 0.43 GWh in the last 30 days before the change, from an output of 22 GWh. It was credited to BPA's report on oversupply in 2024, a year without such an event.

BPA can limit wind under its oversupply protocol when the rivers run high in spring. Its [yearly presentation](https://www.bpa.gov/-/media/Aep/transmission/joint-operating-committee/omp-ppt-for-bpa-annual-joc-presentation2025.pdf) (slide 2) has no such event in 2024. No count of other cuts was found.
<!-- END MANUAL -->

## Known limitations

- No published volume was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Rows whose figure had no source"), so the waste is marked unpublished, not zero. Do not read its zero `profile` as a finding.
- EIA-930 output is preliminary: grid operators report it within a day or two and may correct it later.
- One marker stands for a grid area that covers several states.

## Links

- Loader source: [`eia-vre-bas.json.ts`](../../src/data/eia-vre-bas.json.ts)
- Backfill archive: `data/historical/backfill/*_bpa-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
