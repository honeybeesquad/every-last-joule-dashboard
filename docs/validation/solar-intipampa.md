# Validation — Intipampa Solar (`solar-intipampa`)

Last updated: 2026-12-25 · Sprint: Every figure with a source · Paper section: Technical Validation §4.2

## Source

- **Region id:** `solar-intipampa`
- **Country:** PER
- **Tier:** estimated
- **Kind:** solar
- **Source:** COES: the solar output by day of the company behind the plant. Waste unpublished: the operator COES only decides on claims for single events
- **Source URL:** [https://www.coes.org.pe/Portal/portalinformacion/generacion](https://www.coes.org.pe/Portal/portalinformacion/generacion)
- **Loader:** [`peru-output.json.ts`](../../src/data/peru-output.json.ts)
- **Structural gap:** no
- **Waste status:** unpublished. Missing ≠ zero. Collected generation does not make waste T1a.

## Calibration

- **Rate source documented in:** none. No curtailment rate is applied.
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

<!-- BEGIN MANUAL -->
Until 2026-12-25 the row multiplied the output by an assumed 2%, worked out from "about 0.8 TWh a year", a figure without a document. The output came from a file that ended on 1 August 2026: 18.3 GWh per 30 days, so 0.37 GWh of waste. Its hours were the average over the plant's two units, so they showed half of what it made.

The operator COES decides on claims for energy that a plant could not feed in (*energía dejada de inyectar*). Two were found: 71.63 MWh at Repartición, granted in February 2026, and 3.904 at Majes, in November 2025. No total was found. In April 2026 the president of COES said that cuts can happen in single places, for lack of lines, and are not a problem of the whole system ([Energiminas](https://energiminas.com/2026/04/17/peru-enfrentara-vertimiento-localizado-si-no-se-acelera-inversion-en-transmision/)). A survey of Latin America from 24 December 2026 has volumes for Brazil, Chile, the Dominican Republic and Argentina, and none for Peru ([Energía Estratégica](https://www.energiaestrategica.com/es/notes/el-mapa-del-curtailment-en-latam-brasil-22-dominicana-14-y-chile-preve-77-menos-en-diciembre)).
<!-- END MANUAL -->

## Known limitations

- No published volume was found in December 2026 (see [`docs/data-source-log.md`](../data-source-log.md), "Peru COES generation"), so the waste is marked unpublished, not zero. Do not read its zero `profile` as a finding.
- COES gives output by company, not by plant. Engie has no other solar plant yet, but is [building one, Hanaqpampa](https://energiminas.com/2026/06/23/engie-energia-peru-inicio-construccion-de-central-solar-hanaqpampa/) (140.8 MW, due in early 2028). Then `part` in the loader has to go down.
- COES gives solar output by the day. The hours follow the metered output of seven plants from 24 June to 31 July 2026, so a day in December is a little too short.
- When COES lists no output under the company's name for three days, the row keeps its last good record, and is marked as degraded after another 24 hours. The name may have changed, or the plant stands still.

## Links

- Loader source: [`peru-output.json.ts`](../../src/data/peru-output.json.ts)
- Backfill archive: `data/historical/backfill/*_solar-intipampa_*.parquet` (0 years)
- Cross-cutting methodology: [`docs/methodology/historical-backfill.md`](../methodology/historical-backfill.md)
- Data source log: [`docs/data-source-log.md`](../data-source-log.md)
- Known limitations index: [`docs/known-limitations.md`](../known-limitations.md)
