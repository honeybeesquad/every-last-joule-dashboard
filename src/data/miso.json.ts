import { buildEiaIsoRegionPerFuel } from "../lib/eia-iso.js";

/** Average MW curtailed and produced over a quarter. */
type Quarter = Record<"wind" | "solar", { cut: number; output: number }>;

/**
 * From the quarterly reports of MISO's market monitor, Potomac Economics. The
 * wind figures are its own. So are summer's for solar. The other solar figures
 * are its totals for wind and solar less wind. docs/data-source-log.md lists
 * the reports. Replace each quarter when the next report for it is out.
 */
const fall: Quarter = { wind: { cut: 460, output: 10_739 }, solar: { cut: 501 - 460, output: 14_172 - 10_739 } }; // Sep - Nov 2025
const winter: Quarter = { wind: { cut: 512, output: 13_721 }, solar: { cut: 539 - 512, output: 16_396 - 13_721 } }; // Dec 2025 - Feb 2026
const spring: Quarter = { wind: { cut: 798, output: 13_796 }, solar: { cut: 936 - 798, output: 19_115 - 13_796 } }; // Mar - May 2026
const summer: Quarter = { wind: { cut: 187, output: 7_564 }, solar: { cut: 67, output: 6_830 } }; // Jun - Aug 2026

/** January to December. */
const MONTHS = [winter, winter, spring, spring, spring, summer, summer, summer, fall, fall, fall, winter];

const byMonth = (fuel: "wind" | "solar") => MONTHS.map((quarter) => quarter[fuel].cut / quarter[fuel].output);

/** How a month's curtailment divides between wind and solar. Solar is sized with it when the EIA has a gap. */
export function curtailedSplit(month: number): { wind: number; solar: number } {
  const { wind, solar } = MONTHS[month];
  return { wind: wind.cut / (wind.cut + solar.cut), solar: solar.cut / (wind.cut + solar.cut) };
}

const loader = buildEiaIsoRegionPerFuel({
  regionId: "miso",
  respondent: "MISO",
  displayName: "MISO",
  windRate: byMonth("wind"),
  solarRate: byMonth("solar"),
  rateSource: "curtailed over actual output in the same quarter, MISO market monitor's reports for fall 2025 to summer 2026",
  fallbackSplit: curtailedSplit(new Date().getUTCMonth()),
});

export const parseMiso = loader.parsePerFuel;

if (loader.isMain(import.meta.url)) {
  loader.runCli().catch((err) => {
    console.error("miso loader failed", err);
    process.exit(1);
  });
}
