# Validation — Saint Helena (`saint-helena`)

Last updated: 2026-12-27 · Sprint: Small territories without a row · Paper section: Technical Validation §4.2

## Source

- **Region id:** `saint-helena`
- **Country:** SHN
- **Tier:** estimated
- **Kind:** mixed
- **Source:** Utilities Regulatory Authority, report 2023-24: the share of wind and solar in the island's power. Waste unpublished.
- **Source URL:** [https://www.sainthelena.gov.sh/wp-content/uploads/2024/07/URA-Report-23-24-FINAL-1.pdf](https://www.sainthelena.gov.sh/wp-content/uploads/2024/07/URA-Report-23-24-FINAL-1.pdf)
- **Loader:** [`tso-grid-markers.json.ts`](../../src/data/tso-grid-markers.json.ts), which reads the list in [`tso-grid-markers.ts`](../../src/lib/tso-grid-markers.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero.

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

New on 2026-12-27. Ember's yearly data, which decides which country gets a row, leaves the territory out. Wind and solar made 1,423 MWh in the year to March 2024, 13% of the island's power ([Utilities Regulatory Authority](https://www.sainthelena.gov.sh/wp-content/uploads/2024/07/URA-Report-23-24-FINAL-1.pdf), pp. 19 and 57). Only 3 of the 12 wind turbines were in service.

The reports of that year do not divide the two. In 2021-22 wind made 1,258 MWh and solar 971 ([Audit Saint Helena](https://audit.gov.sh/wp-content/uploads/2026/03/Audit-SH_Implementation-of-SHs-Energy-Strategy-Mar-2026.pdf), p. 19), so the row is drawn as 56% wind and 44% solar.

## Known limitations

- No figure for curtailed wind or solar is collected, so the waste is marked unpublished, not zero.
- Wind's share was probably smaller in the year shown, because fewer turbines worked than in 2021-22.
- Only the yearly output is served, no hourly series.

## Links

- Backfill archive: `data/historical/backfill/*_saint-helena_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
