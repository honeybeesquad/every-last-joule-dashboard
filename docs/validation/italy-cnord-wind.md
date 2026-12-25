# Validation — Italy Centre-North Wind (`italy-cnord-wind`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `italy-cnord-wind`
- **Country:** ITA
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** ENTSO-E wind output × 1.5%: the regulator ARERA counts 111 GWh of wind as cut in 2025 outside the South and the Centre-South. The five zones share it by their output.
- **Source URL:** [https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf](https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Output:** the wind output of the zone that Terna reports to ENTSO-E (B19): 27 GWh in the 30 days to 24 December 2026.
- **Share cut:** 1.5%. The regulator ARERA counts 111 GWh of wind as cut in 2025 outside the Centre-South and the South, of about 7,582 GWh that the five other zones made.
- **Why T1b:** the output is live, and the share comes from the regulator's volume for a year, not from a feed of the grid operator.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Italy's wind and solar — the regulator's yearly volumes"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** ARERA, 2025: 111 GWh in five zones together, this one among them
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Italy as a whole: 640 GWh of wind cut in 2025

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | ARERA counts output that Terna told plants not to make, not deviations from a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volumes are energy, in GWh |
| 3 | Instruction percentage without a generation denominator | no | The share is the volume over the zone's output of the same year |
| 4 | Blank or dash treated as zero | no | A missing hour is left out of the average |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

<!-- BEGIN MANUAL -->
The volumes are in ARERA's [report 301/2026](https://www.arera.it/fileadmin/allegati/docs/26/301-2026-I-efr.pdf), pp. 17 to 19: output on the high-voltage grids that the grid operator Terna cut in 2025, about 640 GWh of wind, 83% of it in the Centre-South and the South. It was [347.5 GWh in 2024 and 300.7 in 2023](https://www.arera.it/fileadmin/allegati/docs/25/344-2025-I-efr.pdf).

What the zones made is from [Terna's figures by region for 2023](https://www.regione.vda.it/statistica/pubblicazioni/annuari/annuario2025/SITE/12/13.PDF), scaled to the country's output in 2025.

Until 2026-12-25 the rate was 0.4%, from our own split of a national volume. It gave 0.11 GWh in the 30 days to 24 December 2026. The new one gives 0.40 GWh.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The report has the year only, so the share is the same all year. Real cuts come when there is too much power for the lines or the country. So no hour, day or month of this row is measured.
- The report does not say how the rest is divided between the other zones. They all get the same share, so this zone's own loss can be quite different.
- 2026 will be higher. For the spring alone the report has 224 GWh of wind that was cut on holidays and weekends because there was too much power. That figure is provisional.
- Plants on the medium-voltage grids lost another 52 GWh in 2025. The report gives neither their fuel nor their zone, so no row has them.
- The zone has hardly any wind: 55 MW at most in a week of August 2026. The row's peak is under 1 MW, which the health check takes for zero, so the row is on its list of true readings.
- ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build and is marked as cached or degraded.
<!-- END MANUAL -->

## Links

- Loader source: [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
