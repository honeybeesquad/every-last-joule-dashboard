# Validation — Alaska Railbelt (`alaska-railbelt`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `alaska-railbelt`
- **Country:** USA
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Output of its plants of 1 MW and more, from the EIA's yearly record of power plants (Form EIA-923): 625 GWh of hydro, 100 of wind and 7 of solar. The utilities (Chugach, MEA, GVEA, HEA) publish no hourly figures. No figure for curtailment or spill is collected, so the waste is unpublished.
- **Source URL:** [https://www.eia.gov/electricity/data/eia923/](https://www.eia.gov/electricity/data/eia923/)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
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

The row shows the output of its hydro, wind and solar plants, 732 GWh. The plants of 1 MW and more on this grid reported 732 GWh for 2025: 625 of hydro, 100 of wind and 7 of solar ([Form EIA-923](https://www.eia.gov/electricity/data/eia923/)).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- Plants under 1 MW and panels on roofs are not in it.

## Links

- Backfill archive: `data/historical/backfill/*_alaska-railbelt_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
