# Validation — GB England+Wales Solar (`gb-england-wales-solar`)

Last updated: 2026-12-24 · Sprint: operators' own cut volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `gb-england-wales-solar`
- **Country:** GBR
- **Tier:** estimated
- **Kind:** solar
- **Source:** NESO solar generation, 96% of Great Britain by installed capacity. Waste unpublished: NESO's curtailment file covers wind only.
- **Source URL:** [https://www.neso.energy/data-portal/daily-demand-update](https://www.neso.energy/data-portal/daily-demand-update)
- **Loader:** [`gb-solar.json.ts`](../../src/data/gb-solar.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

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
Nobody publishes how much solar is cut in Great Britain. NESO's file of accepted bids covers wind farms only, and most solar is on local networks, outside the balancing mechanism. So the region carries generation and no waste. Do not read its zero `profile` as a finding.

The generation is NESO's half-hourly estimate for all of Great Britain ([Demand Data Update](https://www.neso.energy/data-portal/daily-demand-update)): 0.33 TWh for the 30 days to 23 December 2026. Of this, 4% is placed in Scotland, which had [0.9 GW of solar at the end of March 2026](https://www.ess-news.com/2026/07/02/scotlands-battery-storage-pipeline-nears-42-gw/), of about 22 GW in the UK.

Until 24 December 2026 the region served Elexon solar generation × 6.9%. That rate was measured on wind, and 70% of the result was placed in Scotland.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- The split goes by installed capacity. A panel yields less in Scotland, so its real share of the output is a little lower.
- NESO estimates the output of small solar from the weather. It is not metered.
<!-- END MANUAL -->

## Links

- Loader source: [`gb-solar.json.ts`](../../src/data/gb-solar.json.ts)
- Backfill archive: `data/historical/backfill/*_gb-england-wales-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
