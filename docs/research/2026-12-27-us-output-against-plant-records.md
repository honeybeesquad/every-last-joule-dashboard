# The United States' output: the EIA's hourly feed against the record of every power plant (2026-12-27)

The site's US rows rest on the EIA's hourly feed, which the grids fill in themselves (Form EIA-930). It says how much wind and solar each grid makes, and nobody had checked it here. Every power plant of 1 MW or more also reports what it made in each month (Form EIA-923). So the feed can be held against the plants.

## Method

- **The files** are open copies by the Public Utility Data Liberation project ([AWS Open Data](https://registry.opendata.aws/catalyst-cooperative-pudl/)): the hourly feed, the monthly reports, and the EIA's monthly list of generators (Form EIA-860M) with the capacity, the place and the grid of each. The hourly figures are the "adjusted" ones, which the EIA's API gives too.
- **The year** is 2025, the latest with reports from all plants. In 2026 only the larger ones report each month.
- **The script** is `scripts/research/us_output_against_plants.py`. It takes a year and writes [the table of all grids](./2026-12-27-us-output-against-plant-records-2025.csv).
- **A plant counts for the grid that the list names.** The feed can have it under another one, so a gap in one grid is often a surplus in its neighbour. For the differences below, plants were matched with the feed month by month.

## Result for 2025

| | Hourly feed, TWh | Plants' reports, TWh | Feed / plants |
|---|---:|---:|---:|
| Wind | 463.2 | 461.2 | 100% |
| Solar, plants without a battery | 269.5 | | |
| Solar, plants with a battery | 4.4 | | |
| Solar together | 273.9 | 298.4 | 92% |

- **The feed has all of the wind.** Texas, the Southwest Power Pool, MISO, PJM and New York agree within 3%. Elsewhere the list files wind farms under a neighbour. Against the plants, the feed has 4.8 TWh more in California, 2.6 in Colorado and 2.0 in PacifiCorp East, and 1.8 less in New Mexico and 1.7 at Bonneville.
- **It lacks a twelfth of the solar**, most of it in three regions: PJM (4.4 TWh), New York (4.0, all of it) and New England (3.6). These grids give only what they meter themselves. Plants under 1 MW and rooftops are in neither record.

## What was wrong on the site, and what changed

1. **Twelve grids had no row.** For 2025 the feed or the plants have 16.3 TWh of wind and 2.5 of solar for them, without Black Hills Energy, which the EIA lists since April 2026. They have 18 rows now. None has a figure for lost energy: a search found none for a single grid.

   | Grid | Code | Feed 2025, TWh | Plants 2025, TWh | What was found |
   |---|---|---:|---:|---|
   | Avangrid Renewables | `AVRN` | 5.28 wind | 3.64 wind, 1.16 solar | The EIA files its solar farms under wind: one row for both |
   | NorthWestern Energy | `NWMT` | 4.48 wind, 0.34 solar | 4.45 wind, 0.35 solar | With Clearwater Wind I and III, which the list files under Puget Sound Energy and Avista |
   | Gridforce | `GRID` | 2.00 wind, 0.41 solar | 2.00 wind, 0.41 solar | The EIA puts it in the Northwest. Its wind farms, Broadview and Grady, are in New Mexico and its solar farm, Sun Streams, is in Arizona |
   | Puget Sound Energy | `PSEI` | 1.25 wind, 0.03 solar | 1.24 wind, 0.03 solar | |
   | Avista | `AVA` | 0.69 wind, 0.04 solar | 0.72 wind, 0.04 solar | |
   | Black Hills Energy | `BHBA` | | | July and August 2026 agree within 1% with four wind farms near Cheyenne and two solar farms, in Wyoming and South Dakota |
   | Santee Cooper | `SC` | 0.68 solar | 0.62 solar | From December with SR Lambert I and II, which the list files under Duke Energy |
   | Florida Municipal Power Pool | `FMPP` | 0.54 solar | 0.40 solar | From August with Storey Bend and Harmony Florida Solar II, which the list files under Duke Energy Florida |
   | Tallahassee | `TAL` | 0.11 solar | 0.11 solar | |
   | JEA (Jacksonville) | `JEA` | 0.06 solar | 0.06 solar | |
   | Portland General Electric | `PGE` | 0 | 1.64 wind, 0.32 solar | The feed has only zeros, so the rows show the plants' year |
   | NaturEner | `GWA` | 0.41 wind | 0.94 wind | The feed agreed with the wind farms Glacier 1 and 2 until October 2025, when Rim Rock joined them from a grid of its own (`WWA`). Since then it cannot be right: 85 GWh in August 2026, when the three reported 37. The row shows the plants' year |

2. **Solar plants with a battery were left out.** Since July 2024 the EIA lists them under a code of their own, `SNB`, and the site asked only for `SUN`. From December 2025 to November 2026 they made 5.8 TWh: 1.4 in Los Angeles, 1.3 in the Tennessee Valley, 1.2 at Southern Company, and 0.02 to 0.5 in eight more grids. For Los Angeles and the Tennessee Valley that is a third of the solar output, and for the Western Area Power Administration's desert grid 78%. Their figure is the output less what charges the battery. The Salt River Project's is negative over the year, because its batteries charge from the grid, so it is not added.

3. **Some hours are impossible.** The EIA corrects many faults, but not all: 20,738 MW on 27 August 2026 and 35,545 on 18 September from the Tennessee Valley's solar plants with batteries, which reach 550, or 7,681 on 3 December from Arizona Public Service's solar plants, which reach 2,900. The first two would have added a seventh to the Tennessee Valley's output of those 30 days. The site now leaves out an hour that is more than twice the top of the fourth best day of the 45 days it asks for.
   - Over two years and all grids the rule takes out 87 hours. In the large fleets all of them are faults. 31 were real, at El Paso Electric, LG&E and KU, and Duke Energy Progress West, whose fleets were small or growing.
   - With 1.5 or 1.75 instead of 2, real hours go too, among them PJM's best days of wind.
   - It does not catch smaller faults, such as ten hours in Florida's municipal pool at 1.6 to 1.75 times the usual top.

4. **Two rows stood 700 km from their wind and solar farms.** `swpw-wind` and `swpw-solar` were in the Texas Panhandle. Their plants are in Wyoming, Nebraska and Colorado. Four more were 320 to 380 km off: `pacw-wind`, `pace-wind`, `nevp-wind` and `aeci-wind`. All six stand at the middle of their plants now, weighted by capacity.

5. **New York's solar was zero for longer than the site said.** The feed had only zeros for it from 2018 until 23 November 2026, 13:00 UTC, and has real values since. The Southwest Power Pool's solar was zero for 27 days, from 18 February to 16 March 2026, and on four single days before that: 24 March, 28 May and 13 October 2025 and 16 January 2026. These are days of the grid's own time.

6. **Texas was divided 66 to 34 in everything.** The site shows ERCOT's grid in two parts, and gave West Texas and the Panhandle 66% of the wind and of the solar, lost or used. In 2025 the plants there made 81.6 of 118.1 TWh of wind, 69%, but only 24.1 of 64.7 TWh of solar, 37%. `scripts/research/texas_west_and_east.py` adds them up. The loss has shares of its own now, from other sources ([source log](../data-source-log.md), "ERCOT").

## What is still missing

- **The losses of the western grids.** The market monitor of the California ISO counts what the Western Energy Imbalance Market turns down: about 4.4 TWh of wind and solar in 2024 ([annual report](https://www.caiso.com/documents/2024-annual-report-on-market-issues-and-performance-aug-07-2025.pdf), p. 2) and 5.4 in 2025 ([annual report](https://www.caiso.com/documents/2025-annual-report-on-market-issues-and-performance.pdf), p. 2). In its own area the ISO counted 3.4 and 3.8 TWh. So the other grids of the market lost about 0.9 and 1.6 TWh, which are in no row here. The report for 2025 has them by region and month on pages 62 to 64. Those pages could not be read for this note.
- **Small grids that have no row:** Chelan County (`CHPD`, 16 GWh of wind a year in the feed, none in the plants' reports), Seminole Electric (`SEC`, 0.20 TWh of solar in the plants' reports, 0.002 in the feed), and 50 MW of wind at El Paso Electric (0.12 TWh).
- **Plants that the list files under a grid without wind or solar in the feed**, 2.2 TWh at the Southwestern and Southeastern Power Administrations. They are probably in the feeds of the Southwest Power Pool and Southern Company.
- **The middle of a fleet is not a place where power is lost.** For a grid as wide as PacifiCorp East, one position says little.
