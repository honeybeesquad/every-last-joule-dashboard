import { buildEiaIsoRegionPerFuel } from "../lib/eia-iso.js";

/**
 * Curtailed over actual output, both in average MW, from the quarterly reports
 * of MISO's market monitor, Potomac Economics. The wind figures are its own.
 * So are summer's for solar. The other solar figures are its totals for wind
 * and solar less wind. docs/data-source-log.md lists the reports. Replace each
 * quarter when the next report for it is out.
 */
const QUARTERS = {
  winter: { wind: 512 / 13_721, solar: (539 - 512) / (16_396 - 13_721) }, // Dec 2025 - Feb 2026
  spring: { wind: 798 / 13_796, solar: (936 - 798) / (19_115 - 13_796) }, // Mar - May 2026
  summer: { wind: 187 / 7_564, solar: 67 / 6_830 }, // Jun - Aug 2026
  fall: { wind: 460 / 10_739, solar: (501 - 460) / (14_172 - 10_739) }, // Sep - Nov 2025
};

function byMonth(fuel: "wind" | "solar"): number[] {
  const { winter, spring, summer, fall } = QUARTERS;
  return [winter, winter, spring, spring, spring, summer, summer, summer, fall, fall, fall, winter].map((q) => q[fuel]);
}

const loader = buildEiaIsoRegionPerFuel({
  regionId: "miso",
  respondent: "MISO",
  displayName: "MISO",
  windRate: byMonth("wind"),
  solarRate: byMonth("solar"),
  rateSource: "curtailed over actual output in the same quarter, MISO market monitor's reports for fall 2025 to summer 2026",
  fallbackSplit: { wind: 0.85, solar: 0.15 },
});

export const parseMiso = loader.parsePerFuel;

if (loader.isMain(import.meta.url)) {
  loader.runCli().catch((err) => {
    console.error("miso loader failed", err);
    process.exit(1);
  });
}
