# Hydro-Québec's spilled and turbined flows, by the hour

Hydro-Québec publishes how much water each of its dams spills and each of its power stations uses, by the hour, in one open data file. The file holds about ten days and has no archive. [`hydro-quebec-capture.yml`](../../../.github/workflows/hydro-quebec-capture.yml) reads it every second day since December 2026 and keeps the hours here, one file a month.

**No figure on the site uses these files yet.** They are water, not energy. [The research note](../../../docs/research/2026-11-18-hydro-quebec-spill-flows.md) says what it takes to work out the lost energy: each station's head and largest flow, and which spill passed by turbines that had room.

- **Source:** Hydro-Québec, "Débits et apports naturels aux installations d'Hydro-Québec", [Données Québec](https://www.donneesquebec.ca/recherche/fr/dataset/donnees-hydrometriques).
- **Licence:** [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): name Hydro-Québec, no commercial use. This is not the licence of the rest of the dataset.
- **Changed here:** only the layout, and zeros at the end of a decimal ("3.80" is "3.8"). The file's total flows and daily inflows are not kept.

## Columns

| Column | Content |
|---|---|
| `date` | UTC day |
| `site_id`, `site` | the number and name of the site (`identifiant`, `nom`) |
| `flow` | `spilled` (débit déversé) or `turbined` (débit turbiné) |
| `structure` | the dam, spillway or station that the series belongs to |
| `h00` to `h23` | the mean flow of each UTC hour in m³/s |
| `captured_at` | when the capture ran that last changed the line |

## Before you use them

- **Blank is not zero.** Blank means that the file had no value for the hour, or that the job did not run in time.
- **Hydro-Québec works the flows out.** Spill comes from water levels and gate openings, turbined flow from the output and the units that run. It revises recent hours, so the last days of the newest file can change.
- **The north comes later.** Stations in the Nord-du-Québec and Côte-Nord regions are three to five days behind the others.
- **Much of the spill is not lost energy.** Many series are control dams whose water still passes a station downstream, and the Rupert tunnel, which feeds other stations, is filed under spill.
