import { buildEiaIsoRegionPerFuel, divideWind, keepStoppedFuels, type EIAResponse, type WindPart } from "../lib/eia-iso.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";

// GWh curtailed in 2025 (ISO New England's market monitor, 2025 Annual Markets
// Report, Figure 2-13) over GWh generated in 2025 (EIA-930, ISNE). The report
// gives the same shares: about 2% of wind and 1.2% of solar.
// https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf
const grid = buildEiaIsoRegionPerFuel({
  regionId: "iso-ne-rest",
  respondent: "ISNE",
  displayName: "ISO-NE",
  windRate: 94 / 4_531,
  solarRate: 19 / 1_577,
  rateSource: "GWh curtailed in 2025 (ISO-NE market monitor) over output (EIA-930)",
  fallbackSplit: { wind: 0.83, solar: 0.17 },
});

// Maine and Vermont had 93% of the curtailed renewable capacity of 2020 to 2024
// (the market monitor's 2024 report; the one for 2025 has no split). They made
// 3.26 TWh of wind in 2025 (the EIA's output by state, in Ember's file), 72% of
// the 4.53 TWh above.
// https://storage.googleapis.com/emb-prod-bkt-publicdata/public-downloads/generation/outputs/release_us_subnational_generation_yearly.csv
export const ISO_NE_WIND_PARTS: readonly WindPart[] = [
  {
    regionId: "iso-ne-maine-vermont",
    wasteShare: 0.93,
    outputShare: 0.72,
    note: "Maine and Vermont: 93% of New England's curtailed renewable capacity in 2020-2024 (ISO-NE market monitor), and 72% of its wind output in 2025 (EIA)",
  },
  {
    regionId: "iso-ne-rest-wind",
    wasteShare: 0.07,
    outputShare: 0.28,
    note: "The other states: 7% of New England's curtailed renewable capacity in 2020-2024 (ISO-NE market monitor), and 28% of its wind output in 2025 (EIA)",
  },
];

export function parseIsoNe(windRaw: EIAResponse, solarRaw?: EIAResponse): Record<string, RegionData> {
  return divideWind(grid.parsePerFuel(windRaw, solarRaw), ISO_NE_WIND_PARTS);
}

const CACHE_NAME = "iso-ne-by-state";

async function main(): Promise<void> {
  const data = await withFallback<Record<string, RegionData>>(
    CACHE_NAME,
    async () => keepStoppedFuels(CACHE_NAME, divideWind(await grid.run(), ISO_NE_WIND_PARTS)),
    { regionTier: "live-domestic-anchored" },
  );
  process.stdout.write(JSON.stringify(data));
}

if (grid.isMain(import.meta.url)) {
  main().catch((err) => {
    console.error("iso-ne loader failed", err);
    process.exit(1);
  });
}
