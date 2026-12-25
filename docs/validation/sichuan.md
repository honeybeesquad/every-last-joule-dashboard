# Validation — Sichuan (`sichuan`)

Last updated: 2026-12-24 · Sprint: S1 + HB integration · Paper section: Technical Validation §4.2

## Source

- **Region id:** `sichuan`
- **Country:** CHN
- **Tier:** estimated
- **Kind:** hydro
- **Source:** Estimate: about 10 TWh/yr of hydro spill, likely 7 to 13. The energy regulator (NEA) put the spill on Sichuan's main rivers at 20.2 TWh in 2020, the last full-year volume found. Scaled by its later river rates: in 2025 the Dadu left 7.4% of its usable water power unused and the Yalong 3.1%, against 13.2% and 6.5% in 2020. Spread over a typical wet season (NEA's volumes for 2020 and 2021), not measured.
- **Source URL:** [https://www.nea.gov.cn/2021-01/30/c_139708580.htm](https://www.nea.gov.cn/2021-01/30/c_139708580.htm)
- **Loader:** [`sichuan.json.ts`](../../src/data/sichuan.json.ts)
- **Structural gap:** no

## Calibration

- **Rate source documented in:** `docs/methodology/` (see links below)
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill or TSO anchors yet — will be populated after HB fan-out completes)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** NEA: 20.2 TWh spilled on Sichuan's main rivers in 2020, the last full-year volume found (27.9 in 2019, and 10.2 in the first nine months of 2021). Unverified: an AI pass on 2026-04-26 recorded ~8 TWh (2024, method inferred, credited to Ember) with no page behind it.
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

No backfill. The served 10 TWh/yr scales NEA's volume for 2020 by its later river rates: the Dadu went from 86.81% of its usable water power used to 92.58% in 2025, the Yalong from 93.54% to 96.90%. The same method gives 9.8 TWh for 2021, where NEA's figures leave 10.2 to 12.3, and 7.1 for 2023, where they leave 5 to 6 for all of China. The working, the sources and the counts that disagree are in [`docs/methodology/china-provinces.md`](../methodology/china-provinces.md), "Sichuan".

Until 24 December 2026 the region served 30 TWh/yr, an upper bound: the Dadu's rate on all of Sichuan's hydro output.

## Known limitations

- **An estimate, not a series.** No spill volume for Sichuan was found after the first nine months of 2021. Likely range 7 to 13 TWh/yr, within the ±40% envelope of T3-modelled.
- **The season is typical, not measured.** `HYDRO_SEASONAL_SHARES.sichuan` puts 14% of the year in the first half, 69% in the third quarter and 17% in the fourth, between NEA's volumes for 2020 and 2021. A dry or a wet year does not show.
- **The day is flat** because nobody publishes spill by the hour. The grid's own count is of water spilled when demand is low (调峰弃水), so nights are probably worse than the row shows.
- **The 2025 rates are second-hand.** They come from a broker's report that quotes NEA. Its earlier years agree with NEA's bulletins.
- See also `docs/known-limitations.md`, item 10.

## Links

- Loader source: [`sichuan.json.ts`](../../src/data/sichuan.json.ts)
- Backfill archive: `data/historical/backfill/*_sichuan_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
