# Validation — Netherlands Wind (`netherlands-wind`)

Last updated: 2026-12-25 · Sprint: Europe on published volumes · Paper section: Technical Validation §4.2

## Source

- **Region id:** `netherlands-wind`
- **Country:** NLD
- **Tier:** live-domestic-anchored
- **Kind:** wind
- **Source:** Hours with a day-ahead price of zero or below × the loss per hour that gives 41% of the wind and solar that Energieopwek.nl counts as lost in the first half of 2026; the hours are an estimate
- **Source URL:** [https://solarmagazine.nl/nieuws-zonne-energie/i44195/opwek-duurzame-energie-vertraagt-door-afname-nieuw-vermogen](https://solarmagazine.nl/nieuws-zonne-energie/i44195/opwek-duurzame-energie-vertraagt-door-afname-nieuw-vermogen)
- **Loader:** [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- **Structural gap:** no

<!-- BEGIN MANUAL -->
- **What it counts:** wind output that was lost for any reason: plants that stop at a low price, and cuts that grid operators order. The count does not tell them apart, so the country has no other row for cuts.
- **Volume:** 0.63 TWh for the first half of 2026. Energieopwek.nl (Entrance, Gasunie and TenneT) counts about [1 PJ in the first quarter](https://solarmagazine.nl/nieuws-zonne-energie/i43384/nederland-produceert-in-eerste-kwartaal-11-procent-meer-duurzame-energie) and [4.5 in the second](https://solarmagazine.nl/nieuws-zonne-energie/i44195/opwek-duurzame-energie-vertraagt-door-afname-nieuw-vermogen), 1.53 TWh in all: what the plants could have made less what they made. 41% of it goes to wind.
- **Loss:** 2.4 GWh in every hour with a day-ahead price of zero or below, and nothing in any other hour. It is that volume over the 259 such hours of the half-year.
- **A zero:** means that no hour of the 30 days had such a price. The record's note says so.
- **Output:** what the grid operator TenneT reports to ENTSO-E, wind at sea and on land (B18 and B19). ENTSO-E leaves some builds without an answer. Then the row keeps the output of an earlier build, and the note says up to which day.
- **Why T1b:** the prices are live, and the count is the one that the state agency RVO gives in its [solar monitor](https://www.solar365.nl/365-nl/_sitefiles/file/zon-pv-2026-monitoring-rvo.pdf) (p. 18). The hours are modelled.
<!-- END MANUAL -->
## Calibration

- **Rate source documented in:** [`docs/data-source-log.md`](../data-source-log.md), "Spain, the Netherlands, Belgium, Finland, Switzerland and Hungary"
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** TenneT, 2025: 1,026 GWh of wind and solar, from the bids in the day-ahead auction
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** RVO, Monitor Zon-PV 2026: 4.7 TWh of wind and solar in 2025, by Entrance's count

<!-- BEGIN MANUAL -->
## Bad-conversions check

| # | Item | Verdict | Reason |
|---|------|---------|--------|
| 1 | DSM / deviation values used as curtailment | no | The count is what plants could have made less what they made |
| 2 | Capacity-at-risk MW used as curtailed energy MWh | no | The volume is energy, in PJ |
| 3 | Instruction percentage without a generation denominator | no | No percentage is used: the loss per hour is a volume over a number of hours |
| 4 | Blank or dash treated as zero | no | An hour without a price is left out, and a window with under 660 hours is refused |
| 5 | Modelled fallback labelled as verified measurement | no | If a feed fails, the last good copy is served as cached or degraded; there is no modelled fallback |
<!-- END MANUAL -->
## Discrepancy analysis

<!-- BEGIN MANUAL -->
The two rows give 1.35 TWh for the second quarter of 2026, where Energieopwek.nl counts 1.25 (4.5 PJ), and 0.90 for the third, where it has [about 0.6](https://solarmagazine.nl/nieuws-zonne-energie/i44958/minder-wind-en-zonne-energie-in-derde-kwartaal-biomassabijstook-enige-motor-achter-hernieuwbare-groei). For 2025 they would give 3.8, where it has 4.4 and RVO 4.7.
<!-- END MANUAL -->

## Known limitations

<!-- BEGIN MANUAL -->
- There are two counts for 2025, and RVO calls the subject very uncertain. TenneT has 1,026 GWh, from the bids in the auction ([Annual Market Update 2025](https://tennet-drupal.s3.eu-central-1.amazonaws.com/default/2026-04/Annual%20Market%20Update%202025.pdf), p. 26). If that is right, the row is more than four times too high. The row uses the count that compares what plants could have made with what they made, because a bid shows only part of what stops.
- Every such hour counts the same, whatever the price and the weather. So the row has a band of ±50%.
- The split is Martien Visser's [for 2024](https://energiepodium.nl/artikel/afschakelen-doet-pijn): 59% solar and 41% wind.
- Until 2026-12-25 the row was the output × 4.5% on land and 4.9% at sea, IEEFA's rate for 2024, whatever the price. It had 111 GWh in 30 days of December 2026 without a single hour at zero or below.
<!-- END MANUAL -->

## Links

- Loader source: [`europe-low-prices.json.ts`](../../src/data/europe-low-prices.json.ts)
- Method: [`negative-prices.ts`](../../src/lib/negative-prices.ts)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
