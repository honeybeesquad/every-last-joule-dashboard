# Validation — Poland Wind (`poland-wind`)

Last updated: 2026-12-24 · Sprint: operators' own cut volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `poland-wind`
- **Country:** POL
- **Tier:** live
- **Kind:** wind
- **Source:** PSE non-market redispatch report: wind turned down by the system operator
- **Source URL:** [https://raporty.pse.pl/](https://raporty.pse.pl/)
- **Loader:** [`poland-curtailment.json.ts`](../../src/data/poland-curtailment.json.ts)
- **Structural gap:** no
- **Waste status:** measured: PSE's orders, per quarter hour.

## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** PSE non-market redispatch: 0.40 TWh in 2025 (this feed)
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

<!-- BEGIN MANUAL -->
PSE, the system operator, publishes the wind and solar it turns down, per quarter hour, for balance and for the network ([report on non-market redispatch](https://raporty.pse.pl/)). Wind: 395 GWh in 2025 and 547 in 2026 to 23 December. Wind and solar together come to 1,377 GWh in 2025, against 1,376 in [Forum Energii's count](https://www.gramwzielone.pl/energia-sloneczna/20369542/wylaczenia-fotowoltaiki-w-polsce-przybieraja-na-sile), and to 1,174 GWh from January to June 2026, [the same as published](https://www.gramwzielone.pl/?p=20366557).

Cuts follow the season: 137 GWh of wind in April 2026, and next to none in December. A window without a single cut reads `measured-zero` in winter. A report that has stopped looks the same, so the loader checks how long the spell is. The longest since October 2024 was 13 days (in June 2026) from April to September and 30 days in winter. After more than 20 and 45 days it takes the report for stopped and serves the last good snapshot. If the cuts then come back, the row reads `degraded` while the spell is in its window.

Generation comes from PSE too: its count of wind output per quarter hour (his-wlk-cal), 2.38 TWh in the 30 days to 23 December 2026.

Until 24 December 2026 the region served ENTSO-E generation × 2%: 49 GWh for the 30 days to 23 December 2026, where PSE ordered 0.7.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- Cuts ordered by the distribution companies are not in PSE's report. They were [27 of 749 GWh in 2024](https://www.ure.gov.pl/en/communication/news/477%2CElectricity-market-The-2024-Report-on-Redispatching-Mechanisms-from-the-Presiden.html).
- Plants that stop by themselves at negative prices are in [`poland-low-prices-solar`](poland-low-prices-solar.md).
<!-- END MANUAL -->

## Links

- Loader source: [`poland-curtailment.json.ts`](../../src/data/poland-curtailment.json.ts)
- Backfill archive: `data/historical/backfill/*_poland-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
