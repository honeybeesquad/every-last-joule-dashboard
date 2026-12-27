# Validation — Russia Wind (`russia-wind`)

Last updated: 2026-12-27 · Sprint: Every row shows its output · Paper section: Technical Validation §4.2

## Source

- **Region id:** `russia-wind`
- **Country:** RUS
- **Tier:** estimated
- **Kind:** wind
- **Source:** Output in 2025 of the wind farms with capacity contracts on the wholesale market, from the system operator's report (SO UPS), without the one near Murmansk, which has a row of its own. No figure for curtailed wind is collected, so the waste is unpublished.
- **Source URL:** [https://www.so-ups.ru/fileadmin/files/company/markets/2025/res/res_dec_25.pdf](https://www.so-ups.ru/fileadmin/files/company/markets/2025/res/res_dec_25.pdf)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. The row shows the output. Missing ≠ zero.

## Calibration

- **Rate source documented in:** n/a — no rate, the row has no waste figure
- **Uniform across backfill years:** n/a — no backfill

## Multi-year backfill annual totals

| Year | Backfill rows | Backfill annual TWh | Published TSO annual TWh | Δ % | Source |
|---|---|---|---|---|---|
| _(no backfill)_ | | | | | |

## Published anchors

- **TSO annual curtailment (latest published):** —
- **Ember annual:** —
- **IRENA annual:** —
- **Other:** —

## Discrepancy analysis

The system operator (SO UPS) counts 5,641 GWh of wind output for 2025 from the plants with capacity contracts on the wholesale market ([report for December 2025](https://www.so-ups.ru/fileadmin/files/company/markets/2025/res/res_dec_25.pdf)). Without the 443 GWh of the wind farm near Murmansk, which has [a row of its own](./russia-murmansk-wind.md), that is 5,198 GWh. Stavropol made 1,727, Rostov 1,469, Astrakhan 829 and Kalmykia 441, so the row stands between these four.

Ember's yearly table has 3.89 TWh of wind for all of Russia in 2025, a third less than the operator counts for these plants alone. The row has the operator's figure.

No figure for lost output is collected here, so do not read the zero `profile` as a finding.

## Known limitations

- The output is that of one year, so it has no hours and no 30-day total.
- Wind farms without such a contract are not in it.

## Links

- Backfill archive: `data/historical/backfill/*_russia-wind_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
