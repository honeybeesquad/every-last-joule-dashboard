# Validation — Iceland (`iceland`)

Last updated: 2026-12-24 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `iceland`
- **Country:** ISL
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Estimate from Landsvirkjun's own figures (CES conference, 2010): 84% of the runoff is used at a production capacity of 13 TWh/yr, so about 2.5 TWh/yr passes its stations unused. Spread over a typical melt season, not measured: no Icelandic operator publishes a spill series.
- **Source URL:** [https://en.vedur.is/media/ces/Linnet_Ulfar_CES_2010.pdf](https://en.vedur.is/media/ces/Linnet_Ulfar_CES_2010.pdf)
- **Loader:** _(no single-file loader — see multi-region source)_
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** Landsvirkjun 2010: 84% of runoff used at 13 TWh/yr of production capacity, so ~2.5 TWh/yr unused. Unverified: an AI pass on 2026-04-26 recorded ~0 TWh (2024, method inferred) with no source URL.
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

No backfill, and no operator publishes a yearly spill figure. The served 2.5 TWh/yr comes from Landsvirkjun, which runs most of Iceland's hydro: a [2010 conference talk by its engineers](https://en.vedur.is/media/ces/Linnet_Ulfar_CES_2010.pdf) gives a production capacity of 13 TWh/yr and says 84% of the runoff is used, so 13 × 16/84 ≈ 2.5 TWh/yr passes its stations unused. That is 18% of Iceland's 2024 hydro generation of 13.46 TWh.

One station's figure points the same way. [Heimildin](https://heimildin.is/grein/15029/) (31 March 2022, no source named) reports up to about 1.3 TWh/yr passing Kárahnjúkar in a normal year, 1.6 TWh in 2021 and just over 2.6 TWh at most.

Until 24 December 2026 the region served 5.3 TWh/yr. That was 0.6 GW of "stranded" hydro and geothermal output running all year, from the first project plan, and not a spill figure.

## Known limitations

- **An estimate, not a series.** Neither Landsvirkjun, Landsnet nor the national energy authority publishes spill in a form we have found. T3-modelled, ±40% envelope. The runoff share dates from 2010: two stations built since (Búðarháls in 2014, Búrfell II in 2018) get more energy from the same rivers, while warmer years bring more melt.
- **The season is typical, not measured.** `HYDRO_SEASONAL_SHARES.iceland` peaks from May to August, with the melt. Reservoirs often spill later than that: Landsvirkjun's [2014 environment report](https://umhverfisskyrsla2014.landsvirkjun.is/audlindir/vatnsfordinn) has Hálslón filling at the end of August and spilling until mid-October.
- **Geothermal is not included.** No published figure for vented steam was found.

## Links

- Loader source: _(no single-file loader — see multi-region source)_
- Backfill archive: `data/historical/backfill/*_iceland_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
