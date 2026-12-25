# Validation — South Africa Solar (`south-africa-solar`)

Last updated: 2026-12-25 · Sprint: Published volumes for smaller grids · Paper section: Technical Validation §4.2

## Source

- **Region id:** `south-africa-solar`
- **Country:** ZAF
- **Tier:** live-domestic-anchored
- **Kind:** solar
- **Source:** Eskom Data Portal, hourly PV and CSP output × 18.7%: the excess energy of January to September 2026 over the output (NTCSA, Medium-Term System Adequacy Outlook 2027-2036)
- **Source URL:** [https://www.eskom.co.za/dataportal/renewables-performance/total-hourly-renewable-generation/](https://www.eskom.co.za/dataportal/renewables-performance/total-hourly-renewable-generation/)
- **Loader:** [`eskom.json.ts`](../../src/data/eskom.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Output:** Eskom's hourly PV and CSP output for the last 30 days.
- **Rate:** 18.7%. The grid company (NTCSA) counted 2,580 GWh of "excess energy" from January to September 2026, renewable energy that the system could not absorb ([Medium-Term System Adequacy Outlook 2027-2036](https://www.ntcsa.co.za/wp-content/uploads/2026/10/Medium-Term-System-Adequacy-Outlook-2027-2036.pdf), pp. 18 and 66). That is divided by nine twelfths of the 18,405 GWh of wind and solar output in Eskom's year to March 2026 ([performance report](https://www.eskom.co.za/wp-content/uploads/2026/09/Eskom-performance-report-2026.pdf), p. 8).
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "South Africa"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** NTCSA: 2.58 TWh from January to September 2026 and 0.31 TWh in 2024, wind and solar together
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The company counts energy that the system could not absorb |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in GWh |
| 3 | Instruction percentage without a generation denominator | no | The rate is GWh lost over GWh of output, both from Eskom's group |
| 4 | Blank or dash treated as zero | no | The file is filled with zeros up to the end of the month. An hour without any wind or solar output is left out |
| 5 | Modelled fallback labelled as verified measurement | no | If the file cannot be read, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

The record of what this site served has about 13.4 TWh of wind and solar output from January to September 2026, which would make the rate 19%.

Until 2026-12-25 the rate was 12%. It cited 4,363 GWh of curtailment in 2024 from the outlook of October 2025, which does not contain that figure. The company [counted 307 GWh](https://www.ntcsa.co.za/wp-content/uploads/2025/10/Medium-Term-System-Adequacy-Outlook-2026-2030.pdf) for that year (p. 41).

## Known limitations

- The output is read live, and how much is lost is not: the rate is the excess of January to September 2026 over the output of the same months, for wind and solar together. A month can be well above or below it. That is why the row is T1b with ±50%, and since 2026-12-25 no longer T1a.
- The company gives one volume for all plants, so wind and solar get the same rate.
- The rate is the same in every hour. The outlook expects the excess in daylight hours, when solar output is highest (p. 50), so the row has too much at night and too little around noon.
- The volume is growing fast: 307 GWh in all of 2024, 403 GWh from January to September 2025, and 2,580 in the same months of 2026. The rate needs a new look with every outlook, once a year in October.
- Eskom's file sometimes disappears for hours. It answered 404 from the afternoon of 24 December 2026 (UTC) into the next day. The site then serves the last good copy.

## Links

- Loader source: [`eskom.json.ts`](../../src/data/eskom.json.ts)
- Backfill archive: `data/historical/backfill/*_south-africa-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
