# Every Last Joule — Curtailment Dataset

**Version:** v1.5.0 · **Licence (data):** CC-BY-4.0, except Hydro-Québec's data (CC BY-NC 4.0, see [`LICENSE`](LICENSE)) · **Licence (code):** MIT (see repo root) · **DOI (this version):** [10.5281/zenodo.25728564](https://doi.org/10.5281/zenodo.25728564) · **DOI (always-latest):** [10.5281/zenodo.19835411](https://doi.org/10.5281/zenodo.19835411)

A versioned, reproducible synthesis dataset of hourly renewable-electricity curtailment across **730 regions** in 230 countries and territories (solar, wind, hydro, geothermal). 306 regions have a figure for the lost energy, and those stand for 90% of the world's wind power, 82% of its solar power and 41% of its hydropower. For the others no published loss was found, so they show their output where it is known. Built to support the Bitcoin-curtailment-matching hypothesis (the "Every Last Joule" thesis) but published as a general-purpose open resource.

Associated-gas flaring was in versions through v1.3.2 ([10.5281/zenodo.20570864](https://doi.org/10.5281/zenodo.20570864)) and was removed on 18 June 2026. It is not in this release.

## What's in it

- **`dataset/regions.csv`** — start here. One table of all regions as the site showed them on 27 December 2026: the loss of the last 30 days, its hours, its quality and its source. Opens in Excel. Columns in [`SCHEMA.md`](SCHEMA.md).
- **<https://everylastjoule.com/regions.csv>** — the same table as of now. Each build of the site writes it again, about every three hours.
- **`data/snapshots/last-good/*.json`** — the records that the site falls back on when a source cannot be read. One file per data loader, with one region or several in it. Schema in [`SCHEMA.md`](SCHEMA.md).
- **`data/source-verified-floor/<year>.csv`** — the renewable energy lost in a calendar year, as counted by grid operators, regulators and official market monitors. As of 2026-12-30, `2025.csv` holds 72 rows / 97.6 TWh in 16 countries, 75.4 of it wind and solar. In release v1.5.0 it was 102.6: Brazil's wind and solar now have the grid operator's final figure, not its first estimate. Absence from this file is missing, not zero: `<year>-outside.csv` lists what is known but not counted, with the reason.
- **`data/historical/counted-by-year.csv`** — wind, solar and water power counted as lost in each calendar year since 2020, by grid: 86 figures for 18 grids, each with its source. Eight grids have a count for every year, 15.7 TWh in 2020 and 38.7 in 2025. A missing year has no row. Method in `docs/methodology/counted-by-year.md`, schema in [`SCHEMA.md`](SCHEMA.md).
- **`data/historical/counted-by-hour.parquet`** — the hours in which five grid operators turned wind, solar and hydro away, 2020 to 2025: 1,776,508 rows in 50 regions of Great Britain, Spain, Poland, eastern Australia and Brazil. Added up from the operators' own files, not modelled. Method and gaps in `docs/methodology/counted-by-hour.md`, schema in [`SCHEMA.md`](SCHEMA.md). The operators' own terms apply to it too, and Spain's operator does not allow commercial use of its website's contents: see the same page.
- **`data/historical/curtailment_history.parquet`** — a rolling Parquet time-series appended after each successful data refresh (about every 3 hours). One row per region per build. Use DuckDB or pandas. Schema in [`SCHEMA.md`](SCHEMA.md).
- **`data/historical/curtailment_backfill.parquet`** — seven-year hourly reconstruction (2020-01-01 → 2026-04-24) for 29 regions whose upstream archive supports multi-year history. 2,590,195 rows × 7 columns, Snappy-compressed (~20 MB). Built by `scripts/backfill/`; methodology in `docs/methodology/historical-backfill.md`.
- **`data/historical/per_region_annual.parquet`** — annual rollup derived from the backfill (203 rows = 29 regions × 7 years); feeds Figures 2 and 5.
- **`data/historical/figure2_validation_scatter.csv`** — 23 region-year anchor pairs with published TSO / ISO / IMM / SoM / GGFR / IRENA / Ember annual curtailment totals vs. our backfill reconstruction. Machine-readable evidence table for Figure 2.
- **`data/historical/figure3_daily_global.csv`** — daily global sum 2020-01-01 → 2026-04-24 (2,306 days), stacked by source platform. Feeds Figure 3.
- **`docs/methodology/*.md`** — per-source audit trails. Every calibration rate has a provenance document.
- **`docs/validation/<region>.md`** — one triangulation note per canonical region (plus a directory README and `_template.md`) against published TSO / ISO / IMM / SoM / IRENA / Ember annuals.
- **`docs/figures/figure{1..5}_*.{pdf,png}`** — the five publication-grade figures committed in the repository alongside the regeneration scripts in `scripts/validation/`.
- **`docs/paper/*.md`** — draft Scientific Data Data Descriptor body sections and journal-ready figure captions.
- **`docs/known-limitations.md`** — running ledger of every caveat we surface in the paper.
- **`src/methodology.md`** — public-facing methodology page (same source of truth as the paper Methods section).

## How to use it

### All regions, now

```python
import pandas as pd
regions = pd.read_csv("https://everylastjoule.com/regions.csv")
counted = regions[regions.data_quality == "measured"]
counted.nlargest(10, "waste_gwh_30d")[["name", "country", "waste_gwh_30d", "waste_share_pct"]]
```

A blank `waste_gwh_30d` means that nobody publishes what that grid loses. It is not a zero.

### One region over time

```python
import pandas as pd
df = pd.read_parquet(
    "https://raw.githubusercontent.com/honeybeesquad/"
    "every-last-joule-dashboard/main/data/historical/"
    "curtailment_history.parquet"
)
df.query("region_id == 'caiso-solar'").plot(x="build_timestamp", y="total_twh_30d")
```

### DuckDB

```sql
SELECT region_id, AVG(total_twh_30d) AS mean_twh
FROM read_parquet('curtailment_history.parquet')
WHERE build_timestamp >= '2026-01-01'
GROUP BY region_id
ORDER BY mean_twh DESC;
```

### One region's record in JSON

```python
import json, urllib.request
url = "https://raw.githubusercontent.com/honeybeesquad/every-last-joule-dashboard/main/data/snapshots/last-good/caiso-daily-reports.json"
snap = json.load(urllib.request.urlopen(url))["solar"]
print(snap["regionId"], snap["totalTWh"], snap["lastUpdated"], snap["sourceNote"])
```

This is the copy in the repository, which can be weeks older than the site.

## Citation

If you use this dataset in academic work, please cite:

> Collins, S. (2026). Every Last Joule: an hourly synthesis of renewable-electricity curtailment across 730 regions. Dataset version v1.5.0. https://doi.org/10.5281/zenodo.25728564

Machine-readable citation metadata in [`CITATION.cff`](CITATION.cff).

## Reproducibility

The figures on the live dashboard (https://everylastjoule.com) and in the Parquet archive are made from:
1. A tagged commit of this repository
2. The relevant upstream public-source API keys (see [`../README.md`](../README.md) for env var list — ENTSO-E, EIA, ERCOT; all are free with registration)

No proprietary data. No manual post-processing. The loaders in `src/data/*.json.ts` are deterministic given the upstream responses. Some sources keep only recent days, or revise them later, so a past row of the archive cannot always be made again.

## Versioning

- **Minor version** (v1.x.0) bumped when region set changes, schema evolves, or a material calibration rate is updated.
- **Patch version** (v1.0.x) bumped for documentation-only changes and calibration refinements within published uncertainty bands.
- **Every tag** auto-archives to Zenodo with a versioned DOI. Cite the version you actually used.

See [`CHANGELOG.md`](CHANGELOG.md) for release history.

## Querying version history

`data/historical/version-history.csv` records each region's headline numbers across every dataset release. One row per region per version; sorted by version then region_id. From v1.5.0 on, it has every region, with a blank where the loss is unpublished. Up to v1.4.0 it comes from the records that the repository stored: it leaves out regions without one (180 of v1.4.0's 459), and some figures are older than the site's were.

Example DuckDB query — how did Brazil Bahia wind curtailment change across releases?

```sql
SELECT version, region_id, total_twh, confidence_tier
FROM 'data/historical/version-history.csv'
WHERE region_id = 'brazil-bahia-wind'
ORDER BY version;
```

To compare all regions between two versions:

```sql
SELECT a.region_id,
       a.total_twh AS twh_v132,
       b.total_twh AS twh_v131,
       round(a.total_twh - b.total_twh, 4) AS delta
FROM 'data/historical/version-history.csv' a
JOIN 'data/historical/version-history.csv' b
  ON a.region_id = b.region_id
 AND a.version = '1.3.2'
 AND b.version = '1.3.1'
ORDER BY abs(delta) DESC;
```

For a new release, save <https://everylastjoule.com/regions.csv> as `dataset/regions.csv`, raise the version (`npm version 1.6.0 --no-git-tag-version`) and run `npm run version-history`.

## Scope and limitations

The short version:
- This is a **synthesis** dataset. Most regions mix live upstream feeds (ENTSO-E, EIA, AEMO NEMWeb, NESO, ONS Brazil, and others) with published annual calibration (IRENA, Ember, TSO annual reports).
- **Tiers on the site now** (`npm run tally:tiers`): **T1a 92, T1b 90, T1c 0, T2 27, T3 521 — total 730**, matching `scripts/ci/golden/tier-counts.json`. No flare bucket. T1a is only for a loss that the grid operator's own figures show. Live output × a published rate is T1b, and × an assumed rate T3. T2 is eight Indian states with a daily count, Portugal’s wind and solar (live output, an association’s rate), 16 rows for European plants that stop at low prices (live prices, a published volume) and New Zealand’s hydro spill (a weekly report). Grids and national fleets without a waste figure sit in T3 too: 424 of the 521, with `wasteStatus: "unpublished"` and the output where it is known.
- **In the archived v1.5.0**, Chile's hydro and Greece's wind and solar are still T3, from published totals. `CHANGELOG.md` has what changed since.
- **In the archived v1.5.0**, 28 rows for grids in the American West have no figure yet, so 457 rows are unpublished there. `CHANGELOG.md` has what changed since.
- **In the archived v1.3.2 deposit**, <!-- tier-counts:ignore --> the 385 regions break down by confidence tier as **158 T1-live-TSO** (148 T1a own-jurisdiction, 9 T1b domestic-anchored, 1 T1c neighbour-anchored), **6 T2-annual-calibrated** (flat-base statics on a published annual), and **213 T3-modelled**. Those three figures sum to 377, not 385: the remainder is the T2-flare bucket, which that sentence never named. `STATUS.md` records the adjacent 2026-06-10 golden as `T1a=149, T1b=10, T1c=1, T2=6, T2-flare=8, T3=211 (total 385)`.
- Every region carries `confidenceTier` so consumers can filter by precision; see [`../docs/methodology/uncertainty.md`](../docs/methodology/uncertainty.md), [`../docs/methodology/tier-classification-guide.md`](../docs/methodology/tier-classification-guide.md) and [`../docs/known-limitations.md`](../docs/known-limitations.md).
- Many grids publish no figure for what they lose. They keep their row, with `wasteStatus: "unpublished"` and the output where it is known, rather than a figure that nobody published.

Full caveat list: [`../docs/known-limitations.md`](../docs/known-limitations.md).

## Questions

Open an issue: https://github.com/honeybeesquad/every-last-joule-dashboard/issues

Email: simon@collins.nu
