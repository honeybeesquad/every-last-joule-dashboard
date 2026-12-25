# Validation — SPP Solar (`spp-solar`)

Last updated: 2026-12-25 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `spp-solar`
- **Country:** USA
- **Tier:** live
- **Kind:** solar
- **Source:** SPP VER Curtailments measured curtailment; EIA-930 SWPP generation; last measured snapshot served as cached if the report is unavailable
- **Source URL:** [https://portal.spp.org/pages/ver-curtailments](https://portal.spp.org/pages/ver-curtailments)
- **Loader:** [`spp.json.ts`](../../src/data/spp.json.ts)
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

- When the operator's report cannot be read, the site serves the last measured copy as `cached`. Until 2026-12-25 it then served the output that EIA-930 has × an assumed 3%, still labelled as measured.
- `docs/data-source-log.md`, "Southwest Power Pool — the VER Curtailments report", has what the count covers.

## Links

- Loader source: [`spp.json.ts`](../../src/data/spp.json.ts)
- Backfill archive: `data/historical/backfill/*_spp-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
