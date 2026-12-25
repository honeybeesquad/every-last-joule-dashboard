# Validation — Mexico Solar (`mexico-solar`)

Last updated: 2026-12-25 · Sprint: Output at the right hours · Paper section: Technical Validation §4.2

## Source

- **Region id:** `mexico-solar`
- **Country:** MEX
- **Tier:** estimated
- **Kind:** solar
- **Source:** CENACE, Generación Liquidada: the hourly output of the national system, through the relay file `data/historical/mexico-generacion.csv`. Waste unpublished.
- **Source URL:** [https://www.cenace.gob.mx/](https://www.cenace.gob.mx/)
- **Loader:** [`mexico.json.ts`](../../src/data/mexico.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Live generation does not make waste T1a.

## Calibration

- **Rate source documented in:** n/a — nothing is estimated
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

**Output, checked:** the solar output for November 2026 is 1,112 GWh, where [Ember](https://ember-energy.org/data/monthly-electricity-data/) has 1,898. The gap is probably the small systems that CENACE does not settle. The wind of the same file, 1,684 GWh, is Ember's to the GWh.

Until 20 September 2026 the row had a modelled loss of 0.8 TWh a year, its part of an estimate of 1.2 for wind and solar. CENACE publishes no volume that could be set against it, so it was taken out ([#1053](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/1053)).

## Known limitations

- What is lost is not published. CENACE's file has no column for it.
- The hours in the file are central time. Until 25 December 2026 the loader read them as UTC, and the site showed the output six hours early. No total was affected.
- CENACE's files come out weeks after the month. The row shows the newest 30 days there are, up to 30 November 2026 when this was written.

## Links

- Loader source: [`mexico.json.ts`](../../src/data/mexico.json.ts)
- Backfill archive: `data/historical/backfill/*_mexico-solar_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
