import { buildEiaIsoRegionPerFuel, divideWind, keepStoppedFuels, type EIAResponse, type WindPart } from "../lib/eia-iso.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";

// The state's curtailment in 2025, from NYISO's "2025 NYCA Renewables"
// presentation: 1.1% of wind (76.6 GWh) and 2.1% of solar (20.2 GWh).
// https://www.nyiso.com/documents/20142/29609937/2025-NYCA-Renewables-Presentation.pdf/eec3027f-e47a-92e9-4b33-d83e4c547cc6
const state = buildEiaIsoRegionPerFuel({
  regionId: "nyiso-rest",
  respondent: "NYIS",
  displayName: "NYISO",
  windRate: 0.011,
  solarRate: 0.021,
  rateSource: "NYISO, 2025 NYCA Renewables",
  fallbackSplit: { wind: 0.79, solar: 0.21 },
});

// The same presentation has the wind by zone. Curtailed in 2025 (slide 30): 25.1
// of 74.4 GWh in zones D and E, 47.8 in the Central zone and 1.5 in the West.
// Installed at the end of 2025 (slides 6 and 7): 1,485 of 2,861 MW in zones D
// and E. There is no output by zone, so the output is divided by capacity.
export const NYISO_WIND_PARTS: readonly WindPart[] = [
  {
    regionId: "nyiso-zones-d-e",
    wasteShare: 0.34,
    outputShare: 0.52,
    note: "Zones D and E: 34% of the state's wind curtailment in 2025, and 52% of its output, their share of its wind capacity (NYISO)",
  },
  {
    regionId: "nyiso-rest-wind",
    wasteShare: 0.66,
    outputShare: 0.48,
    note: "The other zones: 66% of the state's wind curtailment in 2025, and 48% of its output, their share of its wind capacity (NYISO)",
  },
];

export function parseNyiso(windRaw: EIAResponse, solarRaw?: EIAResponse): Record<string, RegionData> {
  return divideWind(state.parsePerFuel(windRaw, solarRaw), NYISO_WIND_PARTS);
}

const CACHE_NAME = "nyiso-by-zone";

async function main(): Promise<void> {
  const data = await withFallback<Record<string, RegionData>>(
    CACHE_NAME,
    async () => keepStoppedFuels(CACHE_NAME, divideWind(await state.run(), NYISO_WIND_PARTS)),
    { regionTier: "live-domestic-anchored" },
  );
  process.stdout.write(JSON.stringify(data));
}

if (state.isMain(import.meta.url)) {
  main().catch((err) => {
    console.error("nyiso loader failed", err);
    process.exit(1);
  });
}
