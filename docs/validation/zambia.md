# Validation — Zambia (`zambia`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `zambia`
- **Country:** ZMB
- **Tier:** estimated
- **Kind:** hydro
- **Source:** No spill series collected; grid present, waste unpublished. The Zambezi River Authority's daily table shows no spill at Lake Kariba (December 2026), but ZESCO publishes nothing for its dams on the Kafue. The former 0.5 TWh/yr anchor (Ember Zambia 2024) cited no spill figure, so it was dropped on 2026-12-25.
- **Source URL:** [https://www.zambezira.org/hydrology/kariba-reservoir-data](https://www.zambezira.org/hydrology/kariba-reservoir-data)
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

The Zambezi River Authority's [daily table](https://www.zambezira.org/hydrology/kariba-reservoir-data) has no spill at Lake Kariba from 1 to 6 December 2026, when the lake was 27.5 to 26.7% full. It was 6.7 to 5.3% full on the same days of 2025 and 3.4 to 1.9% in 2024. The lake [last spilled around 2014](https://financialinsight.africa/fiz/articles/184/energy/zambia%27s-power-crisis-exposes-fatal-flaw-in-water-management).

Until 2026-12-25 the row served 0.5 TWh a year from an anchor that cited no spill figure, 41 GWh per 30 days.

## Known limitations

- The table covers Lake Kariba only. No spill figure was found for ZESCO's dams on the Kafue or for Victoria Falls, so the waste is marked unpublished, not zero.

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_zambia_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
