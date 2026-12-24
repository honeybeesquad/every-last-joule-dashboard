import { afterEach, describe, expect, it, vi } from "vitest";
import { buildChinaTianjinData } from "../../src/data/china-tianjin.json";

describe("china-tianjin loader", () => {
  afterEach(() => void vi.useRealTimers());

  it("returns T3 mixed data, split by the anchors", async () => {
    // A fixed date: Tianjin curtailed nothing in July and August, so there is no split then.
    vi.useFakeTimers({ now: new Date("2026-06-30T12:00:00Z"), toFake: ["Date"] });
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
