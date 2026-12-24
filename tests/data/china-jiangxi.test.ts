import { describe, it, expect } from "vitest";
import { buildChinaJiangxiData } from "../../src/data/china-jiangxi.json.js";

describe("china-jiangxi (solar) consumes the refreshed store", () => {
  it("is T3-modelled, cached, modelled-fallback with the anchor's note", async () => {
    const d = await buildChinaJiangxiData();
    expect(d.confidenceTier).toBe("T3-modelled");
    expect(d.sourceStatus).toBe("cached");
    expect(d.sourceProvenance).toBe("modelled-fallback");
    expect(d.sourceNote).toContain("Ember China subnational generation");
  });
});
