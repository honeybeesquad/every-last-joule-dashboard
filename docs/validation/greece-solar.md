# Validation — Greece Solar (`greece-solar`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `greece-solar`
- **Country:** GRC
- **Tier:** estimated
- **Kind:** solar
- **Source:** The Green Tank, monthly bulletins, from the grid operator's schedules: wind and solar output that plants were told to cut, 2,343 GWh in the year to October 2026. Three quarters of it is taken as solar, by the consultancy Ricardo's estimate for 2025.
- **Source URL:** [https://thegreentank.gr/en/trends_electricity_en/](https://thegreentank.gr/en/trends_electricity_en/)
- **Loader:** [`greece.json.ts`](../../src/data/greece.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **Volumes:** the Green Tank, a think tank in Athens, adds up every month the wind and solar output that plants were told to cut, from the schedules of the grid operator IPTO (ADMIE). It counts 2,343 GWh from November 2025 to October 2026. This row has three quarters of it, 1,757 GWh.
- **Last 30 days:** each day has an even share of the latest volume for its month, so this December reads as the last one did until its own volume is out: 6.3 GWh in the 30 days to 25 December 2026.
- **Output:** the solar output that IPTO reports to ENTSO-E (B16): 734 GWh in the same days. The volume does not depend on it.
- **Source provenance:** `official-lead` — a count from the operator's schedules, and our estimate of its spread over days and fuels.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Greece — the Green Tank's monthly volumes"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** Green Tank: 899 GWh of wind and solar in 2024, 1,867 in 2025, 2,313.5 from January to October 2026

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The Green Tank adds up output that the operator's schedule told plants to cut, not deviations from a plan |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volumes are energy, in GWh |
| 3 | Instruction percentage without a generation denominator | no | No rate is used |
| 4 | Blank or dash treated as zero | no | The volumes are typed in from the bulletins |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

<!-- BEGIN MANUAL -->
The bulletins do not say how much was wind. The consultancy [Ricardo](https://www.ricardo.com/en/news-and-insights/industry-insights/renewable-curtailments-at-7-in-2025-mounting-pressure-on-greek-renewables-and-the-case-for-storage) puts the loss of 2025 at about 4% of what an average wind farm could have made, and 10% for a solar plant. On Ember's output for that year, 10.5 TWh of wind and 11.5 of solar, that is 0.44 and 1.28 TWh. So a quarter goes to wind.

Until 2026-12-25 the row was the output × 2%, a rate without a source: 14.7 GWh in those 30 days. That was too much for a December and too little for a year. The two rows came to 0.64 TWh in the twelve months to November 2026, about a quarter of the volume.

The operator's schedules for every day are public too, at `www.admie.gr`. No loader reads them yet. They would give every hour.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- No day or hour is measured. The hours follow the height of the sun around noon in Athens, which is when the bulletins put most cuts, in wind as well.
- Greece keeps adding solar, so a volume of a year ago is probably too low.
- A month can be split differently from the year. The share of [`greece-wind`](greece-wind.md) moves with this one.
- ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build, and the note says up to which day.
- Every month the new volume goes into `LOST_GWH`, `src/data/greece.json.ts`, and the same month a year older comes out.
<!-- END MANUAL -->

## Links

- Loader source: [`greece.json.ts`](../../src/data/greece.json.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
