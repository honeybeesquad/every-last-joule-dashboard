# Validation — Balearic Islands Solar (`balearic-islands-solar`)

Last updated: 2026-12-26 · Sprint: Spain's islands on the grid operator's own figures · Paper section: Technical Validation §4.2

## Source

- **Region id:** `balearic-islands-solar`
- **Country:** ESP
- **Tier:** live-domestic-anchored
- **Kind:** solar
- **Source:** Red Eléctrica's monthly count, by grid node, of renewable output that the islands' grid could not take. All of it was on Menorca. The last 30 days are taken at the daily average of the newest month. The output is Red Eléctrica's daily figure (REData). Daily totals only: the 24-hour shape is a typical solar curve, not measured.
- **Source URL:** [https://api.esios.ree.es/documents/3387/download?locale=es](https://api.esios.ree.es/documents/3387/download?locale=es)
- **Loader:** [`spain-island-losses.json.ts`](../../src/data/spain-island-losses.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Lost energy:** Red Eléctrica (REE) publishes each month, by grid node, how much renewable output could not be taken because of the limits of the islands' grid. The loader reads [the newest month](https://api.esios.ree.es/documents/3387/download?locale=es) at every build and adds up the Balearic nodes. The row holds that month's daily average for the last 30 days, until the next month is out.
- **Output:** REE's daily solar output in the Balearic Islands (REData), for the 30 days that ended two days before the fetch.
<!-- END MANUAL -->

## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Spain's islands". A count, no rate.
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** REE, by month: 27.7 GWh in the year to November 2026, the sum of its twelve monthly counts (table below)
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The document counts output that the grid could not take |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The figures are energy, by node |
| 3 | Instruction percentage without a generation denominator | no | The energy is read, not the per cent. The loader uses the per cent only to check that the columns are the ones it expects |
| 4 | Blank or dash treated as zero | no | A document with a row that cannot be read is refused, and so is one with fewer than the 30 Balearic nodes that every month has had |
| 5 | Modelled fallback labelled as verified measurement | no | If the document cannot be read, the last good record is kept; there is no modelled fallback |
<!-- END MANUAL -->

## Discrepancy analysis

<!-- BEGIN MANUAL -->
**All of the loss was on Menorca,** at its three nodes (Ciudadela, Mercadal and Dragonera), in each of the fifteen months read. The island is tied to Mallorca by one cable, which [runs at about a third of its capacity](https://www.menorca.info/menorca/local/2026/03/08/2584239/cortes-generacion-renovable-ponen-jaque-parques-solares-menorca.html) for security. REE is building batteries on Menorca, due in 2027, which should let the cable carry more. A second cable is due about 2030.

| Month | Lost, MWh | Of what Menorca's nodes had in the schedule |
|---|---:|---:|
| June 2025 | 133 | 1% |
| July 2025 | 13 | 0.1% |
| August 2025 | 42 | 0.4% |
| December 2025 | 181 | 4% |
| January 2026 | 370 | 7% |
| February 2026 | 1,420 | 25% |
| March 2026 | 1,300 | 19% |
| April 2026 | 2,422 | 35% |
| May 2026 | 706 | 10% |
| June 2026 | 5,167 | 39% |
| July 2026 | 1,708 | 8% |
| August 2026 | 737 | 4% |
| September 2026 | 5,350 | 45% |
| October 2026 | 3,877 | 47% |
| November 2026 | 4,500 | 81% |

REE's charts give the loss as a share too, and agree. In the six months that have both, the count is 0.17, 0.02, 0.06, 0.50, 0.99 and 3.04% of the whole system's schedule. The charts have 0.18, 0.02, 0.06, 0.57, 1.03 and 3.21% of the possible output. They show no cuts for any other reason from May 2024 to February 2026.

A local newspaper [wrote in March 2026](https://www.menorca.info/menorca/local/2026/03/08/2584239/cortes-generacion-renovable-ponen-jaque-parques-solares-menorca.html) that cuts on Menorca averaged over 20% in 2025, and that it expected more than 50% for 2026 and up to 80% in quiet months. It names no source for these. REE's figures are lower for 2025: its charts have at most 2.3% for a month of that year (March), for a system in which Menorca makes about an eighth of the renewable output. For November 2026 they are as high.

The loader requests `time_trunc=day&geo_trunc=electric_system&geo_limit=baleares&geo_ids=8743` and reads the solar PV (series id 1458) row. The first run, on 2026-11-18, summed 39.1 GWh over the 30 settled days 2026-10-18 to 2026-11-16. There is no Balearic wind region: REData returns no wind row for the system at day resolution.

REData serves this widget at day, month and year resolution; `time_trunc=hour` returned HTTP 400 on 2026-11-18, for the peninsula as well as the islands. The 24 hours are therefore a typical solar curve centred on local solar noon (11:48 UTC), scaled to the 30-day total, for the output and for the loss. Neither is a measured shape.

Asked for a range ending on the fetch date, REData returns a full-day figure for the day still in progress, which cannot be a measured total. The loader leaves out the fetch date and the day before it, and counts a day only if the system's "Total generation" row carries it. Whether REE later revises settled days was not tested.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- **The newest month stands in for the days after it.** The loss in one month can be a third of that in the month before: by REE's charts it went from 1.6% of the possible output in November 2025 to 0.6% in December. The row reads `degraded` when the newest month ended more than 62 days ago.
- **The site has one row for the whole system.** Next to the output of all the Balearic Islands the loss looks smaller than it is on Menorca.
- **The document's address is an assumption.** 3387 held November 2026 on 2026-12-26. That REE puts each new month there follows from the older ones, which have addresses of their own. The loader takes the month from the document, so a page that stops moving shows up as `degraded`.
- Until 2026-12-26 the waste was marked unpublished.
- Both hosts, `apidatos.ree.es` and `api.esios.ree.es`, refuse requests at random with a 403. A refused request is tried up to five more times. If the count is still blocked, the row keeps its last good record, and if the output is, all three island rows do.
- The REData documentation page was blocked by the same wall, so the geo ids and series ids were confirmed from successful responses, not from the documentation.
<!-- END MANUAL -->

## Links

- Loader source: [`spain-island-losses.json.ts`](../../src/data/spain-island-losses.json.ts)
- Backfill archive: `data/historical/backfill/*_balearic-islands-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
