import { buildEiaIsoRegionPerFuel } from "../lib/eia-iso.js";

// GWh curtailed in 2025 (ISO New England's market monitor, 2025 Annual Markets
// Report, Figure 2-13) over GWh generated in 2025 (EIA-930, ISNE). The report
// gives the same shares: about 2% of wind and 1.2% of solar.
// https://www.iso-ne.com/static-assets/documents/100035/2025-annual-markets-report.pdf
const loader = buildEiaIsoRegionPerFuel({
  regionId: "iso-ne-rest",
  respondent: "ISNE",
  displayName: "ISO-NE",
  windRate: 94 / 4_531,
  solarRate: 19 / 1_577,
  rateSource: "GWh curtailed in 2025 (ISO-NE market monitor) over output (EIA-930)",
  fallbackSplit: { wind: 0.83, solar: 0.17 },
});

export const parseIsoNeRestPerFuel = loader.parsePerFuel;

if (loader.isMain(import.meta.url)) {
  loader.runCli().catch((err) => {
    console.error("iso-ne-rest loader failed", err);
    process.exit(1);
  });
}
