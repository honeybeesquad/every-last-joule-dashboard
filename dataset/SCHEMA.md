# Schema

Published artifacts: one table of all regions, the JSON snapshots behind the site (one file per data loader), the rolling and historical Parquet time-series, and — from 2026-09 — source-verified annual floor tables (calendar-year sums from official measured sources; a different axis from the 30-day snapshot window).

## Table of all regions

Location: <https://everylastjoule.com/regions.csv>, and `dataset/regions.csv` for the latest release

One row per region: what the site shows for it now, how good that figure is and where it comes from. Each build of the site writes the table again, about every three hours, from the data files of its own pages (`scripts/lib/regions-table.ts`). The copy in the repository is the table of the latest release, from v1.5.0 on. For the values in between, use the Parquet archive below.

A comma-separated file in UTF-8, with a byte-order mark so that Excel reads the accents. **A blank cell is not a zero.** It means that a figure is not published, not collected or does not apply.

| Column | Type | Description |
|---|---|---|
| `region_id` | text | Stable ID, as in `src/lib/regions.ts` and in the Parquet archive. |
| `name` | text | The name on the site. |
| `country` | text | ISO-3 country code. |
| `latitude` | number | Where the marker stands on the globe: one point for a whole grid or fleet, as a rule at or near one of its largest stations. |
| `longitude` | number | The same. |
| `kind` | text | `solar`, `wind`, `hydro`, `geo` or `mixed`. |
| `data_quality` | text | `measured`: the grid operator's own figures show the loss, by the hour or by the day. `anchored`: a published total, count or rate sets the level. `estimated`: modelled from a published or an assumed volume or rate. `unpublished`: there is no figure for the loss. |
| `confidence_tier` | text | The finer class behind it, as `confidenceTier` below. |
| `uncertainty_pct` | number | The margin on `peak_gw`: ± this many percent. |
| `waste_gwh_30d` | number | Energy lost in the last 30 days, in GWh. |
| `peak_gw` | number | The highest of `profile_h00` to `profile_h23`, in GW. |
| `waste_twh_year` | number | The year's loss in TWh, on an estimate that changes with the time of year. Do not multiply its 30 days up to a year. `india-grid-india` can have it with `waste_gwh_30d` blank, because its volume is only published for January to June. |
| `output_gwh_30d` | number | What the same fleet produced in the 30 days, in GWh. In China's provinces it is a 30-day part of the output of the same calendar months. Do not add this column up: some fleets have two rows, one for the grid's cuts and one for the hours with negative prices. |
| `output_basis` | text | `measured-independent`: loss and output are counted apart. `derived-from-generation`: the loss is the output times a rate. `split-by-output`: the loss of wind and solar is counted together, and divided between them by their output. `anchor-implied`: the loss is a published volume, spread over the window. |
| `waste_share_pct` | number | The loss as a percentage of what the fleet could have produced, which is the loss plus the output. Only where the two are counted apart: elsewhere it would only return the rate that went in. |
| `output_twh_year` | number | A year's output of this fuel, in TWh, where `output_gwh_30d` is blank. Of wind and solar together where the loss is of both. |
| `output_year` | number | The calendar year. Where the source counts from April to March, the year in which those twelve months begin. |
| `output_year_area` | text | Whose output: `country`, or `region` for the own figure of a state, a province or an island. The loss can be of fewer plants, as `source` says. |
| `source_status` | text | `live`: this build read the source. `cached`: an estimate, or a copy less than a day old. `degraded`: an older copy, or a source that has fallen behind. `missing`: this build has no data for the region. Blank: a yearly figure that was typed in. |
| `last_updated` | text | The date of the newest data: `YYYY`, `YYYY-MM`, `YYYY-Q#` or ISO-8601. Blank where the row has no data, or its date is not known. |
| `source_provenance` | text | As `sourceProvenance` below. |
| `source` | text | Where the figure comes from. |
| `source_url` | text | Its address. |
| `source_note` | text | What the last reading covered, and which rate or volume it used. |
| `region_page` | text | The region's page on the site. |
| `built_at` | text | When this table was made, ISO-8601 UTC. The same in every row. |
| `profile_h00` … `profile_h23` | number | Average loss in GW in each UTC hour of the 30 days. Times 30, their sum is `waste_gwh_30d`, or more where the source has hours missing. |

## Source-verified annual floor

Location: `data/source-verified-floor/<year>.csv`

The renewable energy lost in a calendar year, as counted by grid operators, regulators and official market monitors. The rule for what counts is in `data/source-verified-floor/README.md`. A missing row is not a zero: it means that no such count is known.

### Fields

| Field | Type | Description |
|---|---|---|
| `year` | `int16` | Calendar year of the annual sum. |
| `region_id` | `string` | Stable ID matching `src/lib/regions.ts` where applicable; floor-only IDs are allowed when an official annual source has a wider geography than an existing dashboard region. |
| `country` | `string` | ISO-3 country code. |
| `kind` | `string` | `wind`, `solar`, `hydro`, `geo`, or `mixed` for wind and solar that the source does not split. |
| `curtailed_energy_twh` | `float64` | Annual source-verified curtailed or constrained-off energy in TWh. |
| `curtailed_energy_mwh` | `float64` | Same annual value in MWh. |
| `source_tier` | `string` | Currently `source_verified_annual_floor`. |
| `source_type` | `string` | `direct_constrained_off`, `direct_operator_workbook` and `operator_interval_files`: added up from the operator's files. `official_published_total`: a yearly total that an official body printed. |
| `source_name` | `string` | Human-readable official source label. |
| `source_url` | `string` | Public source or dataset landing URL. |
| `source_dataset` | `string` | Machine-readable dataset/table identifier where available. For a published total, the page. |
| `source_field_formula` | `string` | Formula used to transform source fields into curtailed energy. For a published total, `as printed` or its parts. |
| `interval_hours` | `float64` | Source interval length used in energy conversion. Empty for a published total. |
| `calendar_coverage` | `string` | Calendar period and file coverage. |
| `definition_status` | `string` | `source_fields_locked`: the source's fields and what they mean are checked. `published_total`: taken as printed. |
| `validation_doc` | `string` | Validation note that documents source, formula, caveats, and exclusions. |
| `research_artifact` | `string` | Reconciliation artifact used to produce the floor row. |
| `notes` | `string` | Caveats and exclusions. |

### What is not counted

Location: `data/source-verified-floor/<year>-outside.csv`

What is known about other places, and why it is not in the count. Do not add these up: the periods and the definitions differ.

| Field | Type | Description |
|---|---|---|
| `place` | `string` | Country or grid, with the kind of loss where the rest of the country is in the count. |
| `country` | `string` | ISO-3 country code. |
| `kind` | `string` | As above. |
| `twh` | `float64` | Energy in TWh, for the period in the next field. |
| `period` | `string` | The year, or the months that the figure covers. |
| `counted_by` | `string` | Who counted or estimated it. |
| `source_url` | `string` | Where the figure is. |
| `page` | `string` | Its page, where there is one. |
| `why_outside` | `string` | Which part of the rule it does not meet. |

## Per-region JSON snapshot

Location: `data/snapshots/last-good/<name>.json`

One file per data loader, named after the loader and not after the region. A file holds one region's record, or an object with several: under their region IDs (`entsoe.json`), or under `wind`, `solar`, `hydro` and `geo` (`caiso-daily-reports.json`). Each record names its region in `regionId`.

These are the copies that the site falls back on when a source cannot be read. The ones in the repository change only when somebody commits them, so they can be weeks older than the site. For today's figures use the table above, and for past ones the Parquet archive or a tagged release.

### Fields

| Field | Type | Description | Nullable |
|---|---|---|---|
| `regionId` | `string` | Stable ID matching `src/lib/regions.ts`. Kebab-case. E.g. `caiso-wind`, `ercot-west-wind`, `brazil-ceara-wind`. | No |
| `profile` | `number[24]` | 30-day trailing **average** curtailment in GW per UTC hour. Index 0 = 00:00–01:00 UTC. | No |
| `latestProfile` | `number[24] \| null` | Single-day latest snapshot in GW per UTC hour. Null when the loader cannot pin a complete recent UTC day. | No |
| `totalTWh` | `number` | 30-day trailing total curtailment in TWh, over the hours that the source has: `sum(profile GW) × 30 / 1000` where none is missing. | No |
| `peakGW` | `number` | The highest value of `profile`, in GW: the peak of the average day, not the highest single hour of the 30 days. | No |
| `lastUpdated` | `string` | Calibration-anchor date. Format varies by source: `YYYY` (annual anchor), `YYYY-Q#` (quarterly), or ISO-8601 (live). | No |
| `lastSuccessAt` | `string` | ISO-8601 UTC timestamp when the snapshot was last successfully refreshed. | No |
| `sourceNote` | `string` | Optional human-readable provenance. E.g. `"EIA CISO wind curtailment 2026-03-25 → 2026-04-23"`. | Yes |
| `sourceStatus` | `"live" \| "cached" \| "degraded" \| null` | Per-fetch freshness. `live` = fresh fetch succeeded; `cached` = recent `withFallback` last-good; `degraded` = stale last-good beyond the configured threshold, or, in a loader that publishes its own fallback per record (`eia-vre-bas`), a record standing in for a failed fetch: a copy of the last-good record of any age, or a record with no generation series. Both keep the time of the last real fetch, or `1970-01-01T00:00:00.000Z` when there is none. (For a modelled record `cached` means built this run.) Null only for purely static regions. Distinct from `sourceProvenance` below — that records what kind of upstream link exists, not whether the latest fetch succeeded. | Yes |
| `sourceProvenance` | `"verified" \| "official-lead" \| "modelled-fallback"` | Required per-region declaration of upstream-link kind, orthogonal to `confidenceTier`. `verified` = snapshot value comes from a verified upstream feed or anchor. `official-lead` = authoritative source exists and loader is wired/scaffolded but live path is not producing usable data (geoblocked, auth-gated, parser pending); fallback shape is emitted. `modelled-fallback` = no verified upstream link; snapshot is typical-shape scaled to an anchor or otherwise estimated. The `exclude` state from the methodology doc never appears in snapshots — excluded regions are not in the canonical REGIONS list. The `(confidenceTier, sourceProvenance)` pair is validated at build time by `scripts/ci/check-source-provenance-coherence.ts`. See [`docs/methodology/tier-classification-guide.md#source-provenance-orthogonal-to-tier`](../docs/methodology/tier-classification-guide.md#source-provenance-orthogonal-to-tier). | No |
| `fuelShare` | `Record<string, number>` | Optional fuel-type split, fractions 0–1, keys in `{solar, wind, hydro, geothermal}`. On a mixed region with a loss it splits the curtailed energy. A region of one fuel can carry the split of its whole zone (`norway-no2-wind`): ignore it there. With `wasteStatus: "unpublished"` (zero waste) it splits observed renewable generation and implies no curtailment mix (EDF SEI islands, since 2026-11-18). | Yes |
| `fuelProfiles` | `Record<string, number[24]>` | Optional per-fuel 24-hour profiles (GW, UTC hours), keys in `{solar, wind, hydro}`, summing to `profile`. Emitted since 2026-11-19 by mixed regions built from separate fuel profiles; the dashboard splits each hour by them. | Yes |
| `confidenceTier` | `string` | One of `"T1-live-TSO"` (legacy alias), `"T1a-live-tso"`, `"T1b-live-domestic-anchored"`, `"T1c-live-neighbour-anchored"`, `"T2-annual-calibrated"`, `"T3-modelled"`, or `"T4-structural-gap"`. Derived deterministically by `src/lib/uncertainty.ts::deriveTier`. See `docs/methodology/uncertainty.md`. | Yes (legacy snapshots may pre-date S2 enrichment) |
| `uncertaintyLowGW` | `number` | Lower bound of the per-tier envelope on `peakGW`. `max(0, peakGW − δ)`. | Yes |
| `uncertaintyHighGW` | `number` | Upper bound of the per-tier envelope on `peakGW`. `peakGW + δ`. | Yes |
| `generationProfile` | `number[24]` | 30-day trailing average **generation** in GW per UTC hour, when the loader emits it. Orthogonal to `profile` (waste). | Yes |
| `generationTotalTWh` | `number` | 30-day trailing generation in TWh. | Yes |
| `generationBasis` | `string` | How generation relates to waste for share publication. See `src/lib/generation-share.ts`. | Yes |
| `annualGeneration` | `{ twh: number, year: number, partOfCountry?: true, fuels?: string[] }` | The country's output of the region's fuel in one year, mostly from Ember's yearly data, where there is no series of the output. `year` is the calendar year, or the one in which the twelve months begin where the source counts from April to March. On a grid whose output is not collected, `generationProfile` and `generationTotalTWh` are zeros and are not a finding. A record of a loss that is published without the output has neither field. With `partOfCountry: true` it is the own figure of a state, a province or an island. `fuels` names the fuels that it adds up, where they are not the region's `kind`. Since 2026-12-25, beside a loss since 2026-12-27. | Yes |
| `annualWasteTWh` | `number` | The year's waste in TWh, on an estimate whose waste changes with the time of year: hydro spill in a wet season, cuts at low prices, or a volume published by month or quarter. `totalTWh` is only what fell in the 30 days, so do not multiply it up to a year. Since 2026-12-25. | Yes |
| `wasteStatus` | `"measured" \| "measured-zero" \| "unpublished"` | Whether `profile` is TSO-published waste. `unpublished` means the operator does not publish curtailment/spill — zeros on `profile` are not a finding. Required on TSO-collected grids whose waste is not a published series; those records must also emit `generationProfile`. The one exception is a record standing in for a fetch that failed with no usable earlier copy (`sourceStatus: "degraded"`, no `generationProfile`): it is published, but does not belong in a committed snapshot, and `scripts/validate-snapshots.ts` rejects it there. Absent on legacy snapshots. | Yes |

Records of single Australian plants (`aemo-per-plant.json`) also have `duid` (the operator's identifier of the plant), `fueltech`, `lat` and `lon`.

### Example

The record under `wind` in `caiso-daily-reports.json`, with the hours cut short:

```json
{
  "regionId": "caiso-wind",
  "profile": [0.2049, 0.1464, 0.1057, 0.1051, ...24 values],
  "latestProfile": [0.2843, 0.0478, 0.0380, 0.0568, ...24 values],
  "totalTWh": 0.1076,
  "peakGW": 0.448,
  "lastUpdated": "2026-12-24T07:00:00.000Z",
  "lastSuccessAt": "2026-12-25T14:08:18.136Z",
  "sourceNote": "CAISO Daily Renewable Report hourly curtailment, measured (economic, self-schedule and operator-instruction; local and system), 30 days 2026-11-24 to 2026-12-23; observed split solar 55% / wind 45%",
  "sourceStatus": "live",
  "sourceProvenance": "verified",
  "confidenceTier": "T1a-live-tso",
  "uncertaintyLowGW": 0.381,
  "uncertaintyHighGW": 0.515
}
```

### JSON Schema

Machine-readable version: [`schema/region-snapshot.schema.json`](schema/region-snapshot.schema.json), covering the per-region shape including the S2 uncertainty fields (`confidenceTier`, `uncertaintyLowGW`, `uncertaintyHighGW`).

## Parquet rolling history

Location: `data/historical/curtailment_history.parquet`

One row per region per successful scheduled build. Appended by `scripts/append_history.py` via `.github/workflows/history-append.yml` (daily at 02:00 UTC plus on every successful refresh).

Compression: Snappy. Format: Parquet 2.6.

### Capture source and the committed-snapshot discontinuity

Every row is tagged by the nullable `capture_source` column with which capture regime wrote it. `capture_source` is the load-bearing definition of which era a row belongs to; the dates below describe the era observed at the time this file was written, not a boundary consumers should filter on:

- `"committed-snapshot"` - rows written by the earlier version of `scripts/append_history.py` (the earliest recorded row is 2026-04-23; the era ends at the cutover described below, identified by the first `"deployed-build"` row, not by a fixed calendar date). That version read `data/snapshots/last-good/*.json`, the repository's committed fallback corpus, rather than the deployed dashboard. The corpus is refreshed only when someone commits new snapshot JSON to the repository; the production dashboard rebuilds from live upstream fetches on its own schedule and is never written back to the repository. As a result, the committed-snapshot era's 854 builds produced only 35 distinct global totals: the total was byte-identical across 139 consecutive builds from 2026-08-03 to 2026-08-19, and separately flat across a 37-day stretch from 2026-06-25 to 2026-08-01. Each row's `build_timestamp` is genuine, but the data it re-stamps is not - the row count overstates how often the underlying figures actually changed. Downstream users of this era should de-duplicate on value change, or treat it as a step function across the 35 distinct states, rather than as 854 independent per-build observations. Coverage in this era is 274 region rows per build.
- `"deployed-build"` - rows written by the reworked script once it first runs after this PR merges, fetching the deployed dashboard's current region payloads directly (the same traversal `.github/workflows/health-check.yml` uses to check dashboard health). These rows are genuine per-build readings, one row per distinct `region_id` per build: `scripts/append_history.py::fetch_deployed_regions` de-duplicates on `regionId` before any row is written, because some regions are served by more than one payload file in the same build (`jordan` appears in both `data/jordan.<hash>.json` and `data/statics.<hash>.json`) - without de-duplication that region would write two rows every build. The winner is chosen by an explicit freshness rule (`_choose_winner`), not payload path order: the record with the more recent `lastSuccessAt` wins; a tie or an unparseable/missing timestamp on either side falls back to preferring a record that carries a `sourceStatus` at all, and `live` over any other status; a remaining tie keeps whichever record was seen first. Every collision is logged to stderr naming both paths, both `lastSuccessAt` values, and the reason the winner was chosen. Coverage is approximately 446 distinct regions per build, close to the 461 regions defined in `src/lib/regions.ts` - most of the remaining gap is per-plant sub-records folded into multi-region payloads (e.g. `aemo-per-plant`), not missing regions. `deployed-build` rows are the first to include AEMO's 14 per-plant regions alongside its state aggregates; summing all rows in a build is still correct because AEMO's state aggregates exclude the named per-plant DUIDs since PR #298 (aggregate-minus-named), so the two families do not double-count each other.
- `null` - reserved for any Parquet partition read back before the column existed; in practice the checked-in file has no such rows, because `scripts/backfill_capture_source.py` stamped every pre-cutover row `"committed-snapshot"` in the same change that added the column.

### Columns

| Column | Type | Description |
|---|---|---|
| `build_timestamp` | `string` (ISO-8601 UTC, sortable) | Time the row was written. Equivalent to tag timestamp for tagged builds. |
| `region_id` | `string` | Matches `regionId` in the JSON snapshot. |
| `peak_gw` | `float32` | The highest of the 24 `profile` columns, in GW: the peak of the average day at build time. |
| `total_twh_30d` | `float32` | 30-day trailing total curtailment in TWh at build time. Zero where `waste_status` is `"unpublished"`. |
| `source_status` | `string` | `"live"`, `"cached"`, `"degraded"`, or null. |
| `last_updated` | `string` | Calibration-anchor date. |
| `last_success_at` | `string` | ISO-8601 UTC timestamp when the snapshot was last successfully refreshed. |
| `confidence_tier` | `string` | `"T1-live-TSO"` (legacy alias), `"T1a-live-tso"`, `"T1b-live-domestic-anchored"`, `"T1c-live-neighbour-anchored"`, `"T2-annual-calibrated"`, `"T3-modelled"`, or `"T4-structural-gap"` (`T4` is reserved in the enum but never emitted — structural-gap regions do not appear in the dataset at all). |
| `uncertainty_low_gw` | `float32` | Lower bound of the per-tier envelope on `peak_gw` (`max(0, peak_gw − δ)`). |
| `uncertainty_high_gw` | `float32` | Upper bound of the per-tier envelope on `peak_gw` (`peak_gw + δ`). |
| `capture_source` | `string`, nullable | `"committed-snapshot"` or `"deployed-build"` - see "Capture source and the committed-snapshot discontinuity" above. |
| `waste_status` | `string`, nullable | `"unpublished"`: the zeros of this row are no finding, because nobody publishes what the grid loses. `"measured"` or `"measured-zero"`: the operator's count. Null: the loader does not say, and in every row written before the column existed. |
| `profile_h00` … `profile_h23` | `float32` × 24 | Average curtailment in GW per UTC hour, matching JSON `profile`. |

The three confidence-tier columns were added by the S2 uncertainty sprint (2026-04-24). Rows written before that date carry null values in those columns; `pyarrow.concat_tables(promote_options="default")` fills them on the next append, so the committed Parquet may contain a mix of pre-S2 and post-S2 rows depending on when it was last refreshed.

The confidence tier is derived deterministically from `Region.tier` by `src/lib/uncertainty.ts::deriveTier`. The envelope half-width δ is per-tier (2σ from backfill where available for T1a, otherwise ±15% / ±50% / ±35.5% / ±20% / ±40% of `peak_gw` for T1a/T1b/T1c/T2/T3). Seventeen T2 rows have ±50%: `germany-negative-prices-*`, `spain-low-prices-*`, `belgium-*`, `portugal-wind`, `portugal-solar`, `finland-low-prices-wind`, `gb-low-prices-wind`, `poland-low-prices-solar`, `switzerland`, `hungary-solar` and the wind of Sweden's four price areas. `austria-low-prices-solar` has ±100%. Full methodology in `docs/methodology/uncertainty.md`.

### Rows that changed their meaning

`nyiso-rest-wind` and `iso-ne-rest-wind` hold the wind of the whole grid in every build that has no row for `nyiso-zones-d-e` and `iso-ne-maine-vermont`. In later builds each of the four rows has only its own part.

### Example query

```python
import pandas as pd
df = pd.read_parquet("data/historical/curtailment_history.parquet")

# Mean peak GW per region over the last 90 days
recent = df[df.build_timestamp >= (pd.Timestamp.utcnow() - pd.Timedelta(days=90)).isoformat()]
recent.groupby("region_id")["peak_gw"].mean().sort_values(ascending=False).head(20)
```

## Counted losses by year

Location: `data/historical/counted-by-year.csv`

One row per grid and calendar year, 2020 to 2025: the wind, solar and water power that the grid operator, the regulator, the market monitor or the producer counted as lost. Made by `scripts/research/counted-by-year.ts`, method in `docs/methodology/counted-by-year.md`. A year that nobody counted has no row. That is missing, not zero.

| Column | Type | Description |
|---|---|---|
| `system` | `string` | Id of the grid. Not a `region_id`: most cover several regions of the site. |
| `name` | `string` | Name of the grid. |
| `energy` | `string` | `"wind"`, `"wind and solar"`, `"renewables"` (wind and solar with a little biomass, gas and hydro that the count does not split off) or `"hydro"`. |
| `year` | `int` | Calendar year. |
| `curtailed_gwh` | `float` | Energy lost in the year, in GWh. |
| `sum_of` | `string` | The parts that were added up, in GWh, where the source prints them one by one. |
| `counted_by` | `string` | The body that counted. |
| `source_name`, `source_url`, `page` | `string` | Where the figure or the file is. `page` is empty for files and for sources of a page or two. |
| `research_table` | `string` | The table in this repository from which the figure comes. |
| `counts` | `string` | What the count takes in and leaves out. The same for all years of a grid. |
| `notes` | `string` | What is particular about this year. |

Compare a grid with itself, not with another: each body counts by its own rule.

## Counted losses by hour

Location: `data/historical/counted-by-hour.parquet`

One row per region and hour, January 2020 to December 2025: the wind, solar and hydro that a grid operator turned away, added up from its own files. Great Britain, Spain, Poland (since 24 September 2024), eastern Australia and Brazil (wind since October 2021, solar since April 2024). Made by `scripts/research/counted-by-hour.ts` and `scripts/build_counted_by_hour.py`, method in `docs/methodology/counted-by-hour.md`. An hour that the operator's file covers and in which nothing was turned away is zero. An hour without data has no row.

Current size: **1,776,508 rows × 5 columns (2.2 MB, zstd-compressed)**.

| Column | Type | Description |
|---|---|---|
| `system` | `string` | Id of the grid, as in `counted-by-year.csv`. `brazil-solar` is only here: it has one whole year. |
| `region_id` | `string` | Matches `regionId` in the JSON snapshot, except in eastern Australia: the 14 ids that start with `nem-` are whole states. |
| `kind` | `string` | `"wind"`, `"solar"`, `"hydro"`, or `"mixed"`: wind and solar in eastern Australia until August 2020, which the operator did not split. |
| `hour_utc` | `timestamp[ms, UTC]` | Start of the hour. |
| `curtailed_mwh` | `float32` | Energy turned away in the hour, in MWh. |

```python
import pandas as pd
df = pd.read_parquet("data/historical/counted-by-hour.parquet")

# The average day of Spain's wind and solar in 2025, in GW, on Spain's clock
spain = df[df.system == "spain"].groupby("hour_utc").curtailed_mwh.sum().tz_convert("Europe/Madrid")
year = spain[spain.index.year == 2025]
year.groupby(year.index.hour).mean() / 1000
```

`counted-by-hour.json` beside it is what the history page draws: for each grid the average day of every whole year, and of each month of the latest one.

## Parquet hourly backfill

Location: `data/historical/curtailment_backfill.parquet`

A seven-year hourly reconstruction (2020-01-01 → 2026-04-24) for the 29 regions whose upstream source supports multi-year history: 20 ENTSO-E bidding zones (16 main zones plus the four Norway NO domains NO1–NO4 fetched as ENTSO-E NO zones; NO5 and the south of Italy are missing, because the backfill asked for them under area codes that do not exist) and 9 EIA balancing-authority series (CAISO, MISO, NYISO, ISO-NE, PJM, SPP, BPA, plus the two ERCOT sub-zones `ercot-east` and `ercot-west` reconstructed from the BA-level feed). Produced by `scripts/backfill/<source>/backfill_<zone>.py` (per-zone) and consolidated by `scripts/backfill/merge_to_parquet.py`. Methodology in `docs/methodology/historical-backfill.md`.

Current size: **2,590,195 rows × 7 columns (≈ 20 MB Snappy-compressed)**. Per-year partitioned copies live under `data/historical/backfill/<source>_<zone>_<year>.parquet` for per-year consumption without a full-file read.

### Columns

| Column | Type | Description |
|---|---|---|
| `observation_timestamp` | `string` (ISO-8601 UTC, sortable) | Start of the hour the value covers. |
| `region_id` | `string` | Matches `regionId` in the JSON snapshot and in the rolling history. |
| `curtailment_gw` | `float32` | Curtailed energy averaged over the hour, in GW. |
| `fuel` | `string` | `"wind"`, `"solar"`, `"hydro"`, `"geothermal"` — the technology the curtailed energy came from. |
| `source` | `string` | Provenance slug. The current backfill carries `"entsoe"` (20 ENTSO-E zones, including the four Norway NO domains) and `"eia"` (9 U.S. balancing-authority series). Mirrors the loader name in `src/data/`. |
| `rate_applied` | `float32` | Calibration rate used to convert raw generation into curtailment. `0.0` when the source publishes curtailment directly (so no rate-multiplication is needed). |
| `rate_source` | `string` | Human-readable provenance of the rate (e.g. `"ENTSO-E actual generation A75 × published annual rate"`). |

Confidence-tier and uncertainty columns are not on the hourly file — the per-tier envelope is calibrated against annual aggregates, so it lives on the annual rollup below. To attach uncertainty to an hourly slice, join `region_id` against `per_region_annual.parquet`.

## Parquet annual rollup

Location: `data/historical/per_region_annual.parquet`

The analysis-ready view of the hourly backfill: one row per (`region_id`, `year`), with annual TWh, peak GW, and the calibrated uncertainty envelope. Produced by `scripts/build_annual_rollup.py`. This is the primary input for Figure 2 (validation scatter) and Figure 5 (top-20 multi-year timeseries) of the Scientific Data descriptor. Figure 4 (tier coverage) reads region tiers directly from `src/lib/regions.ts` and does not depend on this rollup; Figure 1 reads the latest live snapshots.

Current size: **203 rows × 12 columns** (29 regions × 7 years).

### Columns

| Column | Type | Description |
|---|---|---|
| `region_id` | `string` | Matches `regionId` in the JSON snapshot and the hourly archive. |
| `year` | `int16` | Calendar year of the aggregated rows. |
| `source` | `string` | First non-null `source` value within the (region, year) partition (e.g. `"entsoe"`). |
| `n_hourly_rows` | `int32` | Non-null hours observed for this region in this year. A full year is 8,760 (8,784 in a leap year). |
| `annual_twh` | `float32` | Σ `curtailment_gw` × 1h ÷ 1000 across the year. |
| `peak_gw` | `float32` | Max hourly `curtailment_gw` across the year. |
| `confidence_tier` | `string` | `"T1a-live-tso"`, `"T1b-live-domestic-anchored"`, `"T1c-live-neighbour-anchored"`, `"T2-annual-calibrated"`, or `"T3-modelled"` per `src/lib/uncertainty.ts::deriveTier`; `"T1-live-TSO"` may appear only in older rollups. |
| `tier_fraction` | `float32` | Per-tier envelope half-width (`0.15`, `0.50`, `0.355`, `0.20`, or `0.40`). |
| `uncertainty_low_gw` | `float32` | `peak_gw × (1 − tier_fraction)`, clamped to ≥ 0. |
| `uncertainty_high_gw` | `float32` | `peak_gw × (1 + tier_fraction)`. |
| `uncertainty_low_twh` | `float32` | `annual_twh × (1 − tier_fraction)`, clamped to ≥ 0. |
| `uncertainty_high_twh` | `float32` | `annual_twh × (1 + tier_fraction)`. |

Once the historical backfill stabilises across ≥3 years, the T1a envelope should be replaced by 2σ of observed annual peakGW where the cohort matches the same dispatch-down series; T1b/T1c retain their empirical fractional envelopes. Full methodology in `docs/methodology/uncertainty.md`.

## Schema versioning

Schema changes are SemVer-bumped:
- **Adding nullable fields** — patch bump.
- **Adding required fields or changing types** — minor bump (old readers keep working; new fields ignored).
- **Removing or renaming fields** — major bump.

Schema version is embedded in the dataset via the `CITATION.cff` `version` field and the Zenodo DOI resolves to the exact schema of that tag.
