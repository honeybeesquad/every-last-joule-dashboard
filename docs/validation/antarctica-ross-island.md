# Validation — Antarctica (Ross Island) (`antarctica-ross-island`)

Last updated: 2026-12-27 · Sprint: Small territories without a row · Paper section: Technical Validation §4.2

## Source

- **Region id:** `antarctica-ross-island`
- **Country:** ATA
- **Tier:** estimated
- **Kind:** wind
- **Source:** NREL, at the Polar Technology Conference of 2012: output of the Ross Island wind farm. Waste unpublished.
- **Source URL:** [https://sundowner.colorado.edu/seefeldt/ptc-2005_2016/2012_pdf/PTC_2012_Roberts.pdf](https://sundowner.colorado.edu/seefeldt/ptc-2005_2016/2012_pdf/PTC_2012_Roberts.pdf)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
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

New on 2026-12-27. Three turbines of 330 kW on Crater Hill feed New Zealand's Scott Base and the American McMurdo Station. They made 6.8 GWh from January 2010 to February 2012, about 3.1 a year ([Roberts, NREL, 2012](https://sundowner.colorado.edu/seefeldt/ptc-2005_2016/2012_pdf/PTC_2012_Roberts.pdf)).

## Known limitations

- The turbines spill wind to keep the diesel engines at their lowest load. No figure for it was found, so the waste is marked unpublished, not zero.
- No later figure for the output was found.
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_antarctica-ross-island_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
