# Validation — Finland Wind (`finland-wind`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `finland-wind`
- **Country:** FIN
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** ENTSO-E wind output × 0.87%, the share of the country's renewable output that ACER gives as curtailed in 2024
- **Source URL:** [https://aegis.acer.europa.eu/chest/dataitems/823/view](https://aegis.acer.europa.eu/chest/dataitems/823/view)
- **Loader:** [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** wind output that was curtailed. ACER's tables belong to its reports on congestion, which points to cuts for the grid.
- **Output:** the wind output that the grid operator Fingrid reports to ENTSO-E (B19) for the last 30 days.
- **Loss:** 0.87% of it, the same in every hour. ACER, the agency of the EU's energy regulators, [counts this share](https://aegis.acer.europa.eu/chest/dataitems/823/view) of the country's renewable output as curtailed in 2024.
- **Why T1b:** the output is live, and the rate is from the regulators' own agency, not from the grid operator.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Europe — ACER's yearly shares of curtailed output"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** ACER: 0.87% of renewable output curtailed in 2024, after 0.46% (93 GWh) in 2023

## Discrepancy analysis

<!-- BEGIN MANUAL -->
In the 30 days to 24 December 2026 the row has 21 GWh, of an output of 2,434. Until 2026-12-25 the rate was 5%, without a source, and gave 122 GWh.

No other published count of these cuts was found. Fingrid's [report on 2024](https://www.fingrid.fi/contentassets/abc55e11878044a98ee3c67cab3140d4/siirtojenhallinta-2024.pdf) says that it limited plants on the west coast during outages from May to October, but not how much energy that was. The "low single-digit TWh a year" that this page used to give as Fingrid's figure had no document behind it, and is gone.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- What plants give up at low prices is in [`finland-low-prices-wind`](finland-low-prices-wind.md). If ACER's figure has some of it, it is counted twice, which would be a small volume.
- The rate is a share for the whole year, for wind and solar together, and two years old. The row has the ±50% band of its tier.
- ACER does not define the cuts, and it is not clear whether hydro is in the 100%. If it is, the share of wind and solar that is lost is higher than the rate.
<!-- END MANUAL -->

## Links

- Loader source: [`entsoe.json.ts`](../../src/data/entsoe.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
