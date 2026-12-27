import { buildEiaIsoRegionPerFuel, divideGrid, keepStoppedFuels, type EIAResponse, type GridPart } from "../lib/eia-iso.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";

// TWh lost in 2025 over TWh made in 2025 (EIA-930, ERCO). S&P Global counted 9.8
// TWh in ERCOT's data, "nearly 42%" of it solar. ERCOT's market monitor prints
// shares only, "roughly 4.7%" of wind and "roughly 6%" of solar. They fit the
// count as shares of what the plants could have made.
// https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/05/renewable-energy-curtailment-offers-a-surplus-opportunity-for-texas-data-centers
// https://www.potomaceconomics.com/wp-content/uploads/2026/06/2025-State-of-the-Market-Report-for-ERCOT.pdf
const grid = buildEiaIsoRegionPerFuel({
  regionId: "ercot",
  respondent: "ERCO",
  displayName: "ERCOT",
  windRate: 5.7 / 114.8,
  solarRate: 4.1 / 67.5,
  rateSource: "TWh lost in 2025 (S&P Global, from ERCOT's data) over output (EIA-930)",
});

// The lost wind by place is of 2023, the latest count found: 46.6% at ERCOT's
// West hub and 18.2% at the Panhandle hub (University of Massachusetts, table 1 of
// https://doi.org/10.1145/3679240.3734627). The lost solar is of 2025:
// "approximately half" in West Texas, after about two thirds in 2024 (Berkeley Lab,
// slide 58 of
// https://emp.lbl.gov/sites/default/files/2026-10/Utility%20Scale%20Solar%202026%20Edition%20Slides.pdf).
// The Massachusetts study has 82% for 2023. The output by place is what the plants
// reported for 2025 (scripts/research/texas_west_and_east.py).
export const ERCOT_PARTS: Record<"wind" | "solar", readonly GridPart[]> = {
  wind: [
    {
      regionId: "ercot-west-wind",
      wasteShare: 0.65,
      outputShare: 0.69,
      note: "West Texas and the Panhandle: 65% of the grid's lost wind in 2023 (University of Massachusetts), and 69% of its output in 2025 (the plants' reports to the EIA)",
    },
    {
      regionId: "ercot-east-wind",
      wasteShare: 0.35,
      outputShare: 0.31,
      note: "The rest of Texas: 35% of the grid's lost wind in 2023 (University of Massachusetts), and 31% of its output in 2025 (the plants' reports to the EIA)",
    },
  ],
  solar: [
    {
      regionId: "ercot-west-solar",
      wasteShare: 0.5,
      outputShare: 0.37,
      note: "West Texas and the Panhandle: about half of the grid's lost solar in 2025 (Berkeley Lab), and 37% of its output (the plants' reports to the EIA)",
    },
    {
      regionId: "ercot-east-solar",
      wasteShare: 0.5,
      outputShare: 0.63,
      note: "The rest of Texas: about half of the grid's lost solar in 2025 (Berkeley Lab), and 63% of its output (the plants' reports to the EIA)",
    },
  ],
};

export const parseErcotPerFuel = (windRaw: EIAResponse, solarRaw: EIAResponse): Record<string, RegionData> =>
  divideGrid(grid.parsePerFuel(windRaw, solarRaw), ERCOT_PARTS);

const CACHE_NAME = "ercot";

export const run = async (): Promise<Record<string, RegionData>> =>
  keepStoppedFuels(CACHE_NAME, divideGrid(await grid.run(), ERCOT_PARTS));

if (grid.isMain(import.meta.url)) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, run, { regionTier: "live-domestic-anchored" })
    .then((data) => {
      process.stdout.write(JSON.stringify(data));
    })
    .catch((err) => {
      console.error("ercot loader failed", err);
      process.exit(1);
    });
}
