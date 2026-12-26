# Validation — Canary Islands Wind (`canary-islands-wind`)

Last updated: 2026-12-25 · Sprint: Spain island systems (REE REData) · Paper section: Technical Validation §4.2

## Source

- **Region id:** `canary-islands-wind`
- **Country:** ESP
- **Tier:** estimated
- **Kind:** wind
- **Source:** REE REData daily wind output, Canary Islands electric system, × the share that the islands' government gives as lost, over 15% (October 2026, no method or period given). Daily totals only; the 24-hour shape is flat, not measured.
- **Source URL:** [https://apidatos.ree.es/en/datos/generacion/estructura-generacion](https://apidatos.ree.es/en/datos/generacion/estructura-generacion)
- **Loader:** [`spanish-islands.json.ts`](../../src/data/spanish-islands.json.ts)
- **Structural gap:** no
- **Waste status:** an estimate. The output is measured; the share lost is one published figure.

## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Canary Islands". 15% of what could have been produced is lost, so the waste is 15/85 of the output
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Canary Islands' government, October 2026: over 15% of renewable output lost
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

<!-- BEGIN MANUAL -->
The loader requests `time_trunc=day&geo_trunc=electric_system&geo_limit=canarias&geo_ids=8742` and reads the wind (series id 10291) row. The first run, on 2026-11-18, summed 60.4 GWh over the 30 settled days 2026-10-18 to 2026-11-16. El Hierro's "Hydroeolian" row (wind-pumped hydro, about 0.25 GWh in late October 2026) is a separate REData series and is not added to this region.

Only the 30-day generation total is REE's. REData serves this widget at day, month and year resolution; `time_trunc=hour` returned HTTP 400 on 2026-11-18, for the peninsula as well as the islands. The 24-hour `generationProfile` is therefore flat at the daily mean, scaled so it integrates to the 30-day total. It is not a measured shape.

Asked for a range ending on the fetch date, REData returns a full-day figure for the day still in progress, which cannot be a measured total. The loader leaves out the fetch date and the day before it, and counts a day only if the system's "Total generation" row carries it. Whether REE later revises settled days was not tested.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- **Better, if it opens:** measured curtailment for this system, which would sit in ESIOS behind a token. REE's open files of the cuts it orders ([`spain-grid-cuts.json.ts`](../../src/data/spain-grid-cuts.json.ts)) cover the mainland only. The ESIOS indicator list answered 403 without a token on 2026-11-18 and on 2026-12-24, so no island curtailment indicator has been looked for.
- **The share lost rests on one statement.** The Canary Islands' government said on 13 October 2026 that [more than 15%](https://www3.gobiernodecanarias.org/noticias/?p=201627) of renewable output is lost, without a method or a period. The row takes 15%, for wind and solar alike and for every hour. A study for Gran Canaria's island council bears out the size: [215 GWh in 2025](https://www.energias-renovables.com/almacenamiento/gran-canaria-no-podr--aprovechar-la-20260918) on that island, 19.2% of what it could have produced.
- Until 2026-12-25 the waste was marked unpublished.
- `apidatos.ree.es` sits behind an Incapsula bot wall. From a datacentre address on 2026-11-18 it answered 403 to about a third of requests. A 403 is retried three times; a build still blocked serves the last-good snapshot, which reads `degraded` once it is over 24 hours old.
- The REData documentation page was blocked by the same wall, so the geo ids and series ids were confirmed from successful responses, not from the documentation.
<!-- END MANUAL -->

## Links

- Loader source: [`spanish-islands.json.ts`](../../src/data/spanish-islands.json.ts)
- Backfill archive: `data/historical/backfill/*_canary-islands-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
