# Validation — Faroe Islands Hydro (`faroe-islands-hydro`)

Last updated: 2026-12-26 · Sprint: Small grids and missing territories · Paper section: Technical Validation §4.2

## Source

- **Region id:** `faroe-islands-hydro`
- **Country:** FRO
- **Tier:** estimated
- **Kind:** hydro
- **Source:** SEV, the utility: hydro output in 2025. Waste unpublished.
- **Source URL:** [https://www.sev.fo/um-okkum/midlar-og-samskifti/tidindi/elnytslan-oektist-god-5-i-2025](https://www.sev.fo/um-okkum/midlar-og-samskifti/tidindi/elnytslan-oektist-god-5-i-2025)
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

New on 2026-12-26. SEV, the utility, made 102 GWh of hydro power in 2025.

The Environment Agency reports that about 11 GWh of hydro output were lost in 2023, because a plant was being converted. Water that is lost while turbines are out of service does not count as spill on this site.

## Known limitations

- No figure for spilled water is collected, so the waste is marked unpublished, not zero.
- The marker stands at the power stations of Vestmanna.
- Only the yearly output is served, no hourly series.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_faroe-islands-hydro_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
