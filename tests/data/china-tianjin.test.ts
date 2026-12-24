import { describe, expect, it } from "vitest";
import { buildChinaTianjinData } from "../../src/data/china-tianjin.json";

describe("china-tianjin loader", () => {
  it("returns T3 mixed fallback data", async () => {
    const data = await buildChinaTianjinData();
    expect(data.regionId).toBe("china-tianjin");
    expect(data.profile).toHaveLength(24);
    expect(data.confidenceTier).toBe("T3-modelled");
    expect(data.fuelProfiles?.wind).toHaveLength(24);
    expect(data.fuelProfiles?.solar).toHaveLength(24);
    // Anchored split: the share is the anchors', as in the hours attributed from fuelProfiles.
    const energy = (fuel: "wind" | "solar") => data.fuelProfiles![fuel]!.reduce((a, b) => a + b, 0);
    expect(data.fuelShare!.wind! + data.fuelShare!.solar!).toBeCloseTo(1, 10);
    expect(data.fuelShare!.wind).toBeCloseTo(energy("wind") / (energy("wind") + energy("solar")), 6);
  });
});
