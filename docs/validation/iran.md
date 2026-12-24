# Validation — Iran (`iran`)

Last updated: 2026-12-24 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `iran`
- **Country:** IRN
- **Tier:** estimated
- **Kind:** solar
- **Source:** No curtailment series collected; grid present, waste unpublished. The former loader fetched TAVANIR's site, then always served a typical solar shape at about 0.3 TWh/yr. That figure had no source and was 33% of Iran's 2024 solar generation of 0.9 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-12-24.
- **Source URL:** [https://www.tavanir.org.ir/](https://www.tavanir.org.ir/)
- **Loader:** _(unpublished grid marker — see `src/lib/tso-grid-markers.ts`)_
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** TAVANIR no public hourly data; structural gap
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

_No backfill and no TSO anchor. Region relies solely on the live snapshot; nothing to triangulate against._

## Known limitations

No public hourly archive. The TAVANIR (`tavanir.org.ir`) public site is reachable but opaque — it does not expose hourly solar curtailment, and sanctions-era data restrictions further limit upstream access. Until 2026-12-24 a loader served a typical solar shape (peak UTC 7) scaled to ~0.3 TWh/yr for Yazd / Kerman large PV; that figure had no source, so the region now serves no waste value and stays on the globe as a grid marker. Item 14 of `docs/known-limitations.md` covers the other Middle East coverage-first fallbacks (Jordan, Saudi solar, UAE, Oman, Israel).

## Links

- Loader source: `src/lib/tso-grid-markers.ts` (unpublished grid marker)
- Backfill archive: `data/historical/backfill/*_iran_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
