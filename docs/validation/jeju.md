# Validation — Jeju (S. Korea) (`jeju`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `jeju`
- **Country:** KOR
- **Tier:** estimated
- **Kind:** wind
- **Source:** Korea Power Exchange (KPX), open list of output cuts on Jeju to 30 September 2026: none since June 2024
- **Source URL:** [https://www.data.go.kr/data/15132422/fileData.do](https://www.data.go.kr/data/15132422/fileData.do)
- **Loader:** [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** none. KPX's [open list](https://www.data.go.kr/data/15132422/fileData.do) of output cuts on the island goes to 30 September 2026, and the last one is from June 2024. The list comes out every quarter, next on 20 January 2027.

| Year | Cuts | Wind cut, GWh | Solar cut, GWh |
|---|---|---|---|
| 2021 | 65 | not read | not read |
| 2022 | 132 | not read | not read |
| 2023 | 181 | 26.2 | 9.4 |
| 2024 | 83 | 9.4 | 2.6 |
| 2025 | 0 | 0 | 0 |
| January to September 2026 | 0 | 0 | 0 |

The volumes are from [Solutions for Our Climate, October 2025](https://content.forourclimate.org/files/research/aunioBf.pdf), table 1.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "South Korea"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** KPX: no output cut from July 2024 to September 2026
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Until 2026-12-25 the row served a typical shape at 0.05 TWh a year, 4.1 GWh in the last 30 days before the change, without a source. The island lost 0.036 TWh in 2023 and 0.012 TWh in 2024. The operator has not ordered a cut since then.

## Known limitations

- The zero is a count, not a gap: the operator lists every cut that it orders.
- Since June 2024 the island has a real-time market in which wind and solar plants bid. What their owners turn down there by themselves is not in the list, and no count of it was found.
- When a new quarter is out, its volume takes the place of the year before in `PUBLISHED`, `src/data/published-volumes.json.ts`.

## Links

- Loader source: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_jeju_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
