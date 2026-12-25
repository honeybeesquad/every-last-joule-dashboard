import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildDominicanFromOcJson, parseOcGeneration } from "../../src/data/dominican-republic.json";

function ocDay(date: string) {
  return {
    GetGeneracionReprogramada: Array.from({ length: 24 }, (_, i) => ({
      FECHA: `${date}T${String(i).padStart(2, "0")}:00:00`,
      PERIODO: i + 1,
      PROGRAMADO: 3500,
      GENERACION: 3600 + i * 10,
      DESVIACION: 100,
    })),
  };
}

describe("dominican OC SENI", () => {
  it("treats naive FECHA as Atlantic time (UTC−4)", () => {
    const points = parseOcGeneration(ocDay("2026-09-19"));
    expect(points[0].utcTimestamp).toBe("2026-09-19T04:00:00.000Z");
    expect(points[0].mw).toBe(3600);
  });

  it("puts the lost wind and solar and the whole system's output on dominican-republic, and nothing on the wind row", () => {
    const data = buildDominicanFromOcJson([ocDay("2026-09-18"), ocDay("2026-09-19")]);
    const system = data["dominican-republic"];
    // 546 GWh in the 273 days of January to September 2026 is 2 GWh a day.
    expect(system.totalTWh).toBeCloseTo(0.06, 12);
    expect(system.profile.indexOf(system.peakGW)).toBe(16);
    expect(system.profile[4]).toBe(0);
    expect(system.generationTotalTWh).toBeGreaterThan(0);
    // The output is not only wind and solar, so the site shows no share.
    expect(system.generationBasis).toBe("anchor-implied");
    expect(system.wasteStatus).toBeUndefined();
    expect(system.sourceNote).toContain("the whole system, not only wind and solar");
    // Without a split by fuel, the page would neither draw the row nor list it.
    expect(system.fuelShare?.solar).toBeCloseTo(0.78, 2);
    expect(system.fuelShare?.wind).toBeCloseTo(0.22, 2);
    const wind = data["dominican-republic-wind"];
    expect(wind.wasteStatus).toBe("unpublished");
    expect(wind.generationTotalTWh).toBe(0);
  });

  it("skips hours OC has not measured yet instead of reading null as zero", () => {
    const row = (hour: string, GENERACION: number | null) => ({
      FECHA: `2026-12-16T${hour}:00:00`,
      PERIODO: Number(hour) + 1,
      PROGRAMADO: 3500,
      GENERACION,
      DESVIACION: null,
    });
    const points = parseOcGeneration({
      GetGeneracionReprogramada: [row("03", 3138.69), row("04", null), row("05", 0)],
    });
    expect(points).toEqual([
      { utcTimestamp: "2026-12-16T07:00:00.000Z", mw: 3138.69 },
      { utcTimestamp: "2026-12-16T09:00:00.000Z", mw: 0 },
    ]);
  });

  it("ships a last-good snapshot that is OC SENI data, not this file's fixture", () => {
    const snapshot = JSON.parse(readFileSync("data/snapshots/last-good/dominican-republic.json", "utf8"));
    const fixture = buildDominicanFromOcJson([ocDay("2026-09-18"), ocDay("2026-09-19")]);
    const id = "dominican-republic";
    expect(snapshot[id].generationProfile).toHaveLength(24);
    expect(snapshot[id].generationProfile).not.toEqual(fixture[id].generationProfile);
  });
});
