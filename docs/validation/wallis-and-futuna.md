# Validation — Wallis and Futuna (`wallis-and-futuna`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `wallis-and-futuna`
- **Country:** WLF
- **Tier:** estimated
- **Kind:** solar
- **Source:** Output of its solar panels and of Futuna's small hydro plant in 2024, 12.9% of all its power, from the yearly report of the French Pacific's central bank (IEOM). No figure for curtailed solar is collected, so the waste is unpublished.
- **Source URL:** [https://www.ieom.fr/IMG/pdf/rapport-annuel-wf-2024-2.pdf](https://www.ieom.fr/IMG/pdf/rapport-annuel-wf-2024-2.pdf)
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

The row shows the output of its solar panels and Futuna's small hydro plant, 3.6 GWh. The central bank of the French Pacific counts 12.9% of the 27.6 GWh made in 2024 as renewable: 3.6 GWh ([IEOM](https://www.ieom.fr/IMG/pdf/rapport-annuel-wf-2024-2.pdf), p. 11).

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.

## Links

- Backfill archive: `data/historical/backfill/*_wallis-and-futuna_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
