# Validation — NYISO (rest) Wind (`nyiso-rest-wind`)

Last updated: 2026-12-26 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `nyiso-rest-wind`
- **Country:** USA
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** EIA NYISO wind output × 1.1%, the share curtailed in 2025. The zones other than D and E had 66% of it (NYISO).
- **Source URL:** [https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data](https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data)
- **Loader:** [`nyiso.json.ts`](../../src/data/nyiso.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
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

- The output is read live, and how much is lost is not: the rate is the whole grid's for 2025. Which part belongs to these zones is the operator's share for the same year. A month can be well above or below it. That is why the row is T1b with ±50%, and since 2026-12-25 no longer T1a. There is no output by zone, so the output shown is 48% of the state's, their share of its wind capacity at the end of 2025 (1,376 of 2,861 MW, slides 6 and 7).

## Links

- Loader source: [`nyiso.json.ts`](../../src/data/nyiso.json.ts)
- Backfill archive: `data/historical/backfill/*_nyiso-rest-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
