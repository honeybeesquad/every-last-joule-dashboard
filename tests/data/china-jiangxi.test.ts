import { describe, it, expect } from "vitest";
import { buildChinaJiangxiData } from "../../src/data/china-jiangxi.json.js";

describe("china-jiangxi consumes the refreshed store", () => {
  it.each(["wind", "solar"] as const)("is T3-modelled, cached, modelled-fallback with the anchor's note: %s", async (fuel) => {
    const d = (await buildChinaJiangxiData())[fuel];
    expect(d.regionId).toBe({ wind: "china-jiangxi-wind", solar: "china-jiangxi" }[fuel]);
    expect(d.confidenceTier).toBe("T3-modelled");
    expect(d.sourceStatus).toBe("cached");
    expect(d.sourceProvenance).toBe("modelled-fallback");
    expect(d.sourceNote).toContain("Ember China subnational generation");
  });
});
