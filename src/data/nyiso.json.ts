import { buildEiaIsoRegionPerFuel } from "../lib/eia-iso.js";

// The state's curtailment in 2025 as a share of production, from NYISO's
// "2025 NYCA Renewables" presentation: 1.1% of wind and 2.1% of solar.
const loader = buildEiaIsoRegionPerFuel({
  regionId: "nyiso-rest",
  respondent: "NYIS",
  displayName: "NYISO",
  windRate: 0.011,
  solarRate: 0.021,
  rateSource: "NYISO, 2025 NYCA Renewables",
  fallbackSplit: { wind: 0.7, solar: 0.3 },
});

export const parseNyisoRestPerFuel = loader.parsePerFuel;

if (loader.isMain(import.meta.url)) {
  loader.runCli().catch((err) => {
    console.error("nyiso-rest loader failed", err);
    process.exit(1);
  });
}
