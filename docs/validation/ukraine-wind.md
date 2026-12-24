# Validation — Ukraine Wind (`ukraine-wind`)

Last updated: 2026-12-24 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `ukraine-wind`
- **Country:** UKR
- **Tier:** estimated
- **Kind:** wind
- **Source:** No curtailment series collected; grid present, waste unpublished. Its former 0.5 TWh/yr anchor (Ember Ukraine 2024) was 35% of Ukraine's 2022 wind generation of 1.42 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.
- **Source URL:** [https://ember-energy.org/global-insights/ukraine-electricity-tracker/](https://ember-energy.org/global-insights/ukraine-electricity-tracker/)
- **Loader:** _(unpublished grid marker — see `src/lib/tso-grid-markers.ts`)_
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

_New region (granularity survey expansion, PR #206). Its waste is unpublished; promote when a machine-readable operator curtailment series becomes reachable._

## Known limitations

The former anchor cited no curtailment figure, so this region serves no waste value and stays on the globe as a grid marker. See `docs/known-limitations.md` §16 for the check that led to this.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_ukraine-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
