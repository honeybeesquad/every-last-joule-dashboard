# Validation — Pakistan Solar (`pakistan-solar`)

Last updated: 2026-12-27 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `pakistan-solar`
- **Country:** PAK
- **Tier:** estimated
- **Kind:** solar
- **Source:** NEPRA, State of Industry Report 2025, as charted by Renewables First: solar output that the grid could not take in the year to June 2025, 3.9 GWh from ten farms. Rooftops, which make most of the country's solar power, are not in it
- **Source URL:** [https://uploads.renewablesfirst.org/Pakistan%20Electricity%20Review%202026.pdf](https://uploads.renewablesfirst.org/Pakistan%20Electricity%20Review%202026.pdf)
- **Loader:** [`statics.json.ts`](../../src/data/statics.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volume:** 3.9 GWh of solar output that the grid did not take in the year to June 2025. The State of Industry Report 2025 of the regulator (NEPRA) has 491.89 GWh for wind and solar together ([Minute Mirror](https://minutemirror.com.pk/curtailing-clean-power-645668/)). [Renewables First](https://uploads.renewablesfirst.org/Pakistan%20Electricity%20Review%202026.pdf) charts the two parts, 488 GWh of wind and 3.9 of solar (slide 47). For the year before, its chart has 2.1 GWh of solar.
- **Whose loss it is:** that of the ten solar farms in the regulator's report on the power plants. They have 680 MW and delivered 1,186 GWh in that year ([Performance Evaluation Report](https://nepra.org.pk/M&E/PER/Generation/2026/PER%20GENERATION%20FY%202024-25.pdf), Annex I), so they lost 0.3% of what they could have made.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** n/a — a published volume, not a rate. See [`docs/data-source-log.md`](../data-source-log.md), "Pakistan"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** NEPRA, July 2024 to June 2025: 0.0039 TWh from ten solar farms, as charted by Renewables First
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The Performance Evaluation Report of the same regulator, on which `pakistan-wind` rests, prints 18.4 GWh for these ten farms. One farm of 18 MW has 15.2 of it, and was paid 3 million rupees for them, a fiftieth of what the others got per MWh. The other nine have 3.2 GWh. So 18.4 is taken for a misprint, and the smaller figure is used.

Until 2026-12-25 the row served about 0.134 TWh a year. That was a tenth of the regulator's total for the year to June 2024, a share without a source. After that it was a grid marker without a figure, until this one was found.

## Known limitations

- The figure is read from a think tank's chart. The regulator's report itself could not be opened.
- No months or hours are given. The volume is spread evenly over the days of the year, and over the day like a typical solar output.
- The output beside the loss is the country's, 36.2 TWh in 2025 ([table](../../data/national-generation.json), from Ember). Nearly all of it is from rooftops and other plants off the national grid. No figure was found for what these lose.

## Links

- Loader source: [`statics.json.ts`](../../src/data/statics.json.ts)
- Backfill archive: `data/historical/backfill/*_pakistan-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
