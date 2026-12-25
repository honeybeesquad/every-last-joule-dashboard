# Validation — Colombia (`colombia`)

Last updated: 2026-12-24 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `colombia`
- **Country:** COL
- **Tier:** live-domestic-anchored
- **Kind:** hydro
- **Source:** XM SinerGox API (servapibi.xm.com.co/daily, POST MetricId=VertEner Entity=Sistema), read live at build time, or from a daily relay copy (data/historical/colombia-vertimientos-daily.csv) when it does not answer. Measured spill of the trailing 30 days; the day is flat because XM gives daily energy only. The years 2020–2024 ran from 0.53 to 13.12 TWh, with El Niño and La Niña. T1b, ±50% envelope.
- **Source URL:** [https://servapibi.xm.com.co/daily](https://servapibi.xm.com.co/daily)
- **Loader:** [`colombia.json.ts`](../../src/data/colombia.json.ts)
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

Since 2026-12-24 the region serves XM's measured spill for the last 30 days. Before that it served a twelve-month mean times an assumed season, which cannot follow a year that runs from 0.53 to 13.12 TWh (2020 to 2024) with El Niño and La Niña. For the 30 days to 22 December 2026 the old method gave 527 GWh, and XM measured 84. The monthly sums of the daily series match XM's own monthly figures for 2020 to 2024 (`docs/methodology/2026-04-29-gemini-research-wave-1.md`).

## Known limitations

The Colombian SIN is hydro-dominant (~60–70% of generation in normal years). Reservoir-overflow spillage (`vertimientos hidráulicos`) is the dominant "wasted potential renewable energy" mechanism and is conceptually identical to the spillage already modelled for Iceland (2.5 TWh/yr) and Sichuan (10 TWh/yr). VRE (solar / wind) curtailment in Colombia is currently negligible (<1%) per UPME / SER Colombia analyses — most "missing" La Guajira renewable generation is structural (transmission projects delayed) rather than operational spillage.

The XM SinerGox API is open: no login, no rate limit seen, JSON over POST. It did not answer from outside Colombia in April 2026, but it has answered Vercel's build machines, first noted on 2026-08-01 and again on 2026-12-24. So the loader reads it live, and a relay with a Colombian address keeps a daily copy for builds it does not answer. Reclassified from T1a to T1b on 2026-05-02 because the ENSO-cycle range (0.53–13.12 TWh/yr) exceeds the T1a ±15% fallback envelope and the ±50% T1b empirical band is the honest representation for a hydro-dominant grid with inter-annual ENSO swings.

The 2026-05-08 PR fixed two bugs in the loader's live path that had previously made it always fail-and-fallback (independent of geoblock): (1) the `XmDailyItem` interface assumed an `Values: Record<string, number>` field, but the actual API response uses `DailyEntities: Array<{Id, Value}>` with `Value` as a kWh string; (2) the loader requested all 365 days in a single call, but the API rejects windows >30 days with HTTP 400. The live path now uses 30-day chunks and parses `DailyEntities` correctly. Production still read the relay's CSV alone until 2026-12-24.

XM publishes the spill as energy per day, so every hour of the day shows the same figure. The figure covers all spill, including water that the turbines had no capacity to use. That is more than the loss as this site defines it, so the row is T1b ("Anchored"), although the count is the operator's own. In a dry season the 30 days can be zero. The record then says that the zero was measured, and every note names the last day with spill.

XM lists only the days that had spill, so a day it has not published yet looks dry. The loader therefore also reads the inflow of the rivers (`AporEner`), which XM gives for every day it has published. A day with inflow and no spill counts as dry once it is three days old, because the spill can come later than the inflow. New spill counts at once.

XM's answer can also be old. On 1 August 2026 a build got a series that ended on 3 April, while the relay had spill up to 28 July. So if XM leaves out a day of the last two months for which the relay has read spill, the loader serves the relay's copy. A figure from that copy reads `cached`, not `live`.

XM does not say when it last updated the spill series, so for a while a series that has stopped looks the same as a dry spell. A month with no spill counts as measured only while XM still lists the last wet day on record, and only for 40 days after that day: the longest dry spell since mid-2020 (28 December 2020 to 5 February 2021). Then it reads `degraded`, until someone has looked. Two spells before that ran for 80 and 109 days, so a longer one can be real.

Because of those checks, `npm run validate` and the production health check accept a `measured-zero` from this loader without an entry on the zero allowlist (`LOADER_CHECKED_ZERO` in `scripts/lib/zero-allowlist.ts`). A `degraded` zero still counts as a fault.

The relay cannot tell a dry day from a late one. It read each day once, on the next afternoon: since May 2026, 3 of the 23 days between two days of more than 5 GWh read zero; in the series fetched long after the fact, 3 of 1,295 are missing. A figure from its copy can run a little low, and a dry month there reads `degraded`. Since 2026-12-24 `scripts/relay/colombia-vertimientos-fetch.sh` asks again for the zero days of the last two weeks, once it is copied to the host that runs it (`docs/ops/abed-capture-service.md`).

## Links

- Loader source: [`colombia.json.ts`](../../src/data/colombia.json.ts)
- Backfill archive: `data/historical/backfill/*_colombia_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
