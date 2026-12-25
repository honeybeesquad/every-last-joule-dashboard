# Validation — Denmark DK2 Solar (`denmark-east-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `denmark-east-solar`
- **Country:** DNK
- **Tier:** estimated
- **Kind:** solar
- **Source:** Energinet: the solar output of the price area DK2. Waste unpublished.
- **Source URL:** [https://api.energidataservice.dk/](https://api.energidataservice.dk/)
- **Loader:** [`denmark-output.json.ts`](../../src/data/denmark-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

<!-- BEGIN MANUAL -->
- **Output:** the hourly solar output of the price area DK2, from Energinet's settlement data: 30 GWh in the 30 days to 14 December 2026. The figures come out some ten days later.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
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

<!-- BEGIN MANUAL -->
Nobody publishes how much is cut in Denmark now, as far as we could find. We looked in December 2026. So the row carries its output and no waste. Do not read its zero `profile` as a finding.

Denmark used to lose a lot. Energinet stopped wind turbines to spare the German grid, [up to about 1,000 GWh a year](https://via.ritzau.dk/pressemeddelelse/13771855/slut-med-stoppede-vindmoller-i-blaesevejr?publisherId=10304728&lang=da), 7.3% of the wind output in 2021. In 2023 it moved this trade to the intraday market, where others can take up the power, and put the cuts of the second half of that year at 0 to 10 GWh.

Some is probably lost to the price: it was below zero in [265 hours of 2025](https://www.energinet.dk/media/c4jc0xn5/250226-elmarkedsrapport-2025.pdf) in DK2. Nobody counts what owners stop then.

Until 2026-12-25 the row was the output × 4%, a rate without a source: 1.2 GWh in those 30 days.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The output was not checked against another source.
- Idea for a figure: the same service has hourly forecasts. The forecast less the output, in hours with a price below zero, would show what stops then.
<!-- END MANUAL -->

## Links

- Loader source: [`denmark-output.json.ts`](../../src/data/denmark-output.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
