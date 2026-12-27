# Validation — GB Scotland Wind (`gb-scotland-wind`)

Last updated: 2026-12-24 · Sprint: operators' own cut volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `gb-scotland-wind`
- **Country:** GBR
- **Tier:** live
- **Kind:** wind
- **Source:** NESO Wind BOA Volumes: Scottish wind farms turned down by the system operator
- **Source URL:** [https://www.neso.energy/data-portal/wind-bmu-boa-volumes](https://www.neso.energy/data-portal/wind-bmu-boa-volumes)
- **Loader:** [`gb-wind.json.ts`](../../src/data/gb-wind.json.ts)
- **Structural gap:** no
- **Waste status:** measured: NESO's accepted bids, per wind farm and half hour. Half hours without one are zero.

## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** NESO Wind BOA Volumes: 10.05 TWh in 2025, 8.21 in 2024
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

<!-- BEGIN MANUAL -->
The region sums every bid that NESO, the system operator, accepted to turn a Scottish wind farm down, per unit and half hour ([Wind BOA Volumes](https://www.neso.energy/data-portal/wind-bmu-boa-volumes)): 4.04 TWh in 2023, 8.21 in 2024, 10.05 in 2025 and 12.37 in 2026 to 24 December. With England and Wales, 2025 comes to 10.23 TWh, 98.3% of it in Scotland. [Montel's count](https://theenergyst.com/record-wasted-wind-could-have-powered-every-home-in-london-in-2025/) for that year is 10.2 TWh, over 98% of it in Scotland.

Until 24 December 2026 the region served Elexon wind generation × 6.9%, with 70% of it placed in Scotland: 0.84 TWh for the 30 days to 23 December 2026. The measured volume is 1.34 TWh.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The file leaves out wind farms outside the balancing mechanism (most small ones), and cuts by the local networks. Farms that stop by themselves at negative prices are in [`gb-low-prices-wind`](gb-low-prices-wind.md).
- A cut is counted from the farm's own plan. [Bloomberg found in 2024](https://www.bnnbloomberg.ca/why-wind-farms-are-getting-paid-millions-to-turn-off-1.2029637) that about a third of the farms it checked planned at least 10% more than they produced, so part of the volume may never have been available.
- Where a farm connects comes from a NESO file of 24 December 2026, kept in [`gb-wind-units.ts`](../../src/data/gb-wind-units.ts). A farm missing from that list is counted in Scotland, and the source note names it.
- `data/historical/curtailment_history.parquet` holds Great Britain under `north-sea-wind` and `north-sea-solar` up to this change, from the old estimate, and under the `gb-*` ids after it.
<!-- END MANUAL -->

## Links

- Loader source: [`gb-wind.json.ts`](../../src/data/gb-wind.json.ts)
- Backfill archive: `data/historical/backfill/*_gb-scotland-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
