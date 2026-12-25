# Validation — South Korea Solar (`south-korea-solar`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `south-korea-solar`
- **Country:** KOR
- **Tier:** estimated
- **Kind:** solar
- **Source:** Korea Power Exchange (KPX) and the energy ministry, in answers to members of the National Assembly: solar output that the operator cut on the mainland, 65 GWh in 2025 and 77.7 in the first half of 2026
- **Source URL:** [https://content.forourclimate.org/files/research/aunioBf.pdf](https://content.forourclimate.org/files/research/aunioBf.pdf)
- **Loader:** [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** the Korea Power Exchange (KPX) runs the grid and counts the output that it tells plants to stop. The counts become public when members of the National Assembly ask for them.

| Period | Mainland solar cut, GWh | Source |
|---|---|---|
| 2024 | 7.9 | [Solutions for Our Climate, October 2025](https://content.forourclimate.org/files/research/aunioBf.pdf), table 1 |
| January to June 2025 | 64.1 | the same table |
| 2025 | about 65, in 88 cuts | [energy ministry, released on 22 April 2026](https://biz.heraldcorp.com/article/10723255) |
| January to June 2026 | 77.7, in 47 cuts | [KPX, August 2026](https://segye.com/newsView/20260816511120) |

- **Last 30 days:** each day has an even share of the latest volume for its half-year. That is 1 GWh for July to December, the year 2025 less its first half, and 77.7 GWh for January to June.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "South Korea"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** KPX and the energy ministry: 0.065 TWh of mainland solar in 2025
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

Until 2026-12-25 the row served 1.21 TWh a year, 99 GWh in the last 30 days before the change. That was Ember's output of 2025, 37.80 TWh, times 3.2%, a share that a paper of 2024 (published by MDPI) credits to the IEA. The operator's own count for 2025 is about a nineteenth of it, 0.17% of the output.

For all kinds of plant together the counts are 169.8 GWh for 2025 and 161.8 GWh for January to May 2026 ([Kyunghyang Shinmun](https://www.khan.co.kr/article/202608111621001)).

## Known limitations

- The volume is spread evenly over the half-year and follows a typical solar day, so it is an estimate. Most cuts fall [from March to May](https://blog.haezoom.com/insight_vpp_48/), so the row reads too low in spring and too high in January, February and June.
- The count has only what the operator orders. Output that owners hold back by themselves is not in it.
- KPX's open feed of hourly solar output (`apis.data.go.kr/B552115/PvAmountByLocHr`) needs a key that is tied to a Korean identity, so the row has no output.
- When a new count is out, its half-year takes the place of the year before in `PUBLISHED`, `src/data/published-volumes.json.ts`.

## Links

- Loader source: [`published-volumes.json.ts`](../../src/data/published-volumes.json.ts)
- Backfill archive: `data/historical/backfill/*_south-korea-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
