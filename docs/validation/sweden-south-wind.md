# Validation — Sweden South Wind (`sweden-south-wind`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `sweden-south-wind`
- **Country:** SWE
- **Tier:** estimated
- **Kind:** wind
- **Source:** ENTSO-E SE4 wind output × 2%. The share is assumed, not published.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** _(no single-file loader — see multi-region source)_
- **Structural gap:** no

## Calibration

- **Rate source documented in:** nowhere: the rate is assumed
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

_Pending: no backfill parquet yet for this region. Once HB.1 / HB.2 land the per-year totals for this region, this section will summarise the Δ vs TSO/Ember/IRENA and flag any year exceeding ±25%._

## Known limitations

- The rate is assumed: no document has it. A [degree project with the grid operator's analysts](https://www.svk.se/4a4e5c/siteassets/5.jobba-har/dokument-exjobb/estimation-of-daily-wind-power-potential-in-swedens-bidding-areas.pdf) (June 2026) has 2.9 TWh of wind lost in the whole country in 2025, 12% of it in the areas SE3 and SE4 together, and nearly all in hours with a price below 3 EUR/MWh. The row will go by it once the prices of the four areas can be read.

## Links

- Loader source: _(no single-file loader — see multi-region source)_
- Backfill archive: `data/historical/backfill/*_sweden-south-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
