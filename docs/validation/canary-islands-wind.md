# Validation — Canary Islands Wind (`canary-islands-wind`)

Last updated: 2026-12-26 · Sprint: Spain's islands on the grid operator's own figures · Paper section: Technical Validation §4.2

## Source

- **Region id:** `canary-islands-wind`
- **Country:** ESP
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** Red Eléctrica's daily wind output (REData) × the share of possible renewable output that the islands' grids could not take, by the grid operator's own figure for the same month of the latest year (10% to 19%). That share is for all renewables together. Daily totals only: the 24-hour shape is flat, not measured.
- **Source URL:** [https://api.esios.ree.es/documents/3916/download?locale=es](https://api.esios.ree.es/documents/3916/download?locale=es)
- **Loader:** [`spain-island-losses.json.ts`](../../src/data/spain-island-losses.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Output:** Red Eléctrica's (REE's) daily wind output in the Canary Islands (REData), for the 30 days that ended two days before the fetch.
- **Share lost:** REE gives each month what per cent of the possible renewable output the islands' grids could not take. Each day takes the figure of its month in the latest year that has one, from 9.8% (December 2025) to 19.4% (April 2025), 15.3% on average. The loss is output × share / (100 − share).
- **How the shares were read:** the document has a chart and no figures, so [`scripts/calibration/ree-island-shares.py`](../../scripts/calibration/ree-island-shares.py) measures its bars. Every month is in one to three editions, and they agree to 0.03 points.
<!-- END MANUAL -->

## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Spain's islands"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** REE's charts, March 2025 to February 2026: 9.8% to 19.4% of the possible renewable output lost by month, 15.3% on average. With REE's output of each month, 325 GWh in 2025: 244 of wind and 81 of solar
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Canary Islands' government, October 2026: over 15% of renewable output lost

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | REE counts output that it told plants not to make, for the grid's limits or for balance |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The share is energy over energy |
| 3 | Instruction percentage without a generation denominator | no | The share is the lost energy over the real output plus the lost energy, and REE publishes the output too |
| 4 | Blank or dash treated as zero | no | A day without a figure is left out, and a window with under 25 days is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If REE does not answer, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->

## Discrepancy analysis

<!-- BEGIN MANUAL -->
A study for Gran Canaria's island council has [215 GWh lost in 2025](https://www.energias-renovables.com/almacenamiento/gran-canaria-no-podr--aprovechar-la-20260918), 19.2% of what that island could have produced. REE's charts give 19.2% as the average of Gran Canaria's twelve months of 2025. The islands' government said in October 2026 that [more than 15%](https://www3.gobiernodecanarias.org/noticias/?p=201627) is lost in the whole archipelago, and until 2026-12-26 this row took 15% for every day of the year.

The loader requests `time_trunc=day&geo_trunc=electric_system&geo_limit=canarias&geo_ids=8742` and reads the wind (series id 10291) row. The first run, on 2026-11-18, summed 60.4 GWh over the 30 settled days 2026-10-18 to 2026-11-16. El Hierro's "Hydroeolian" row (wind-pumped hydro, about 0.25 GWh in late October 2026) is a separate REData series and is not added to this region.

REData serves this widget at day, month and year resolution; `time_trunc=hour` returned HTTP 400 on 2026-11-18, for the peninsula as well as the islands. The 24 hours are therefore flat at the daily mean, scaled to the 30-day total, for the output and for the loss. Neither is a measured shape.

Asked for a range ending on the fetch date, REData returns a full-day figure for the day still in progress, which cannot be a measured total. The loader leaves out the fetch date and the day before it, and counts a day only if the system's "Total generation" row carries it. Whether REE later revises settled days was not tested.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- **The share is that of a year ago.** From May 2024 to February 2025 the months had 2.6% to 10.9%. A year later each was 1.2 to 4.4 times as high, so last year's share may be too low. From March 2027 on, the row reads `degraded` until there are newer shares.
- **Wind and solar get the same share.** REE's figure is for wind, solar, biogas and renewable waste together. How it divides between them is not published.
- **REE's figure is an estimate too.** The available output is its best guess until the plants' own signals are good enough ([p. 3](https://api.esios.ree.es/documents/3916/download?locale=es)).
- **To renew it:** measure the next edition of the charts with the script. Editions after the one of February 2026 were not found on 2026-12-26. REE's API may have newer shares, but it needs a [token](https://www.esios.ree.es/en/token), which is free.
- Both hosts, `apidatos.ree.es` and `api.esios.ree.es`, refuse requests at random with a 403. A refused request is tried up to five more times. A build that is still blocked serves the last good copy, which reads `degraded` once it is over 24 hours old.
- The REData documentation page was blocked by the same wall, so the geo ids and series ids were confirmed from successful responses, not from the documentation.
<!-- END MANUAL -->

## Links

- Loader source: [`spain-island-losses.json.ts`](../../src/data/spain-island-losses.json.ts)
- Backfill archive: `data/historical/backfill/*_canary-islands-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
