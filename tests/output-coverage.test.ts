import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { outputCoverage } from "../scripts/lib/output-coverage";

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");
const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

const NAMES: Record<string, string> = {
  ARE: "United Arab Emirates",
  CAN: "Canada",
  CHN: "China",
  DNK: "Denmark",
  EGY: "Egypt",
  GBR: "United Kingdom",
  IDN: "Indonesia",
  IND: "India",
  ISL: "Iceland",
  ITA: "Italy",
  JPN: "Japan",
  MEX: "Mexico",
  NOR: "Norway",
  NZL: "New Zealand",
  PAK: "Pakistan",
  PHL: "Philippines",
  RUS: "Russia",
  SAU: "Saudi Arabia",
  SLV: "El Salvador",
  TUR: "Türkiye",
  TWN: "Taiwan",
  USA: "United States",
  VNM: "Vietnam",
};

function share(fuel: Parameters<typeof outputCoverage>[0]): string {
  const { worldTWh, coveredTWh } = outputCoverage(fuel);
  return `${whole.format((100 * coveredTWh) / worldTWh)}%`;
}

describe("the share of the world's output that has a loss figure", () => {
  it.each([
    ["Wind", "wind"],
    ["Solar", "solar"],
    ["Hydro", "hydro"],
    ["Geothermal and tidal", "geo"],
  ] as const)("is the one in the table of gaps: %s", (label, fuel) => {
    const { worldTWh, coveredTWh, gaps } = outputCoverage(fuel);
    const largest = gaps.slice(0, 8).map(({ country, twh }) => `${NAMES[country] ?? country} ${whole.format(twh)}`);
    expect(read("docs/known-limitations.md")).toContain(
      `| ${label} | ${whole.format(worldTWh)} | ${whole.format(coveredTWh)} | ${share(fuel)} | ${largest.join(", ")} |`,
    );
  });

  it("is the one on the method page", () => {
    expect(read("src/methodology.md")).toContain(
      `${share("wind")} of the world’s wind power, ${share("solar")} of its solar power, ${share("hydro")} of its hydropower and ${share("geo")} of its geothermal power`,
    );
  });
});
