# Validation — Norway NO5 (Bergen) (`norway-no5`)

Last updated: 2026-12-26 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `norway-no5`
- **Country:** NOR
- **Tier:** estimated
- **Kind:** hydro
- **Source:** ENTSO-E NO5 hydro output. No figure for its spill is published.
- **Source URL:** [https://transparency.entsoe.eu/](https://transparency.entsoe.eu/)
- **Loader:** [`norway.json.ts`](../../src/data/norway.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished unless the operator publishes a curtailment/spill series. Missing ≠ zero. Live generation does not make waste T1a.

## Calibration

- **Rate source documented in:** n/a: no waste is counted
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

- No figure for the spill of this zone was found. The regulator NVE puts the water that goes past the country's turbines, in floods and for minimum flows, at [about 14 TWh a year](https://publikasjoner.nve.no/rapport/2013/rapport2013_29.pdf) (report 29/2013, p. 21, mean of 1981 to 2010). It gives no split by zone, year or month, and says nothing of how much of it the turbines could have used.
- Until 2026-12-26 the row had 0.11 TWh a year of waste and no output. The volume was assumed: 2.5% of an output scaled from NO1's.
- ENTSO-E was asked for this zone under the code `10YNO-5--------8`, which does not exist, by the loader until June 2026 and by the archive run of 2026. It answers such a code as it does an area without data. The code is `10Y1001A1001A48H`.

## Links

- Loader source: [`norway.json.ts`](../../src/data/norway.json.ts)
- Backfill archive: `data/historical/backfill/*_norway-no5_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
