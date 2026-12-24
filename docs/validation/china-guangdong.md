# Validation — Guangdong (`china-guangdong`)

Last updated: 2026-11-18 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `china-guangdong`
- **Country:** CHN
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Ember China subnational generation at month-by-month curtailment rates (2025-10..2026-09: monitoring-centre provincial tables to 2026-03, then the NEA national rate shared out on each province's pattern a year earlier; system-caused limits only); curtailed = generation × rate / (1 − rate) — Guangdong (CSG interconnection). Not live SGCC/CSG dispatch. Provincial Ember×bulletin rate stays modelled; wasteStatus is bulletin-rate implied, never measured TSO SCADA.
- **Source URL:** [https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/data/china-curtailment-bulletins.csv](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/data/china-curtailment-bulletins.csv)
- **Loader:** [`china-guangdong.json.ts`](../../src/data/china-guangdong.json.ts)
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

No region-specific limitations recorded. See `docs/methodology/historical-backfill.md` §"Known limitations" for cross-cutting notes.

## Links

- Loader source: [`china-guangdong.json.ts`](../../src/data/china-guangdong.json.ts)
- Backfill archive: `data/historical/backfill/*_china-guangdong_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
