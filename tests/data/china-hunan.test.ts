import { describe, expect, it } from "vitest";
import { buildChinaHunanData } from "../../src/data/china-hunan.json";

describe("china-hunan loader", () => {
  it("returns wind and solar", async () => {
    const data = await buildChinaHunanData();
    expect(data.wind.regionId).toBe("china-hunan-wind");
    expect(data.solar.regionId).toBe("china-hunan-solar");
    expect(data.wind.confidenceTier).toBe("T3-modelled");
    expect(data.wind.sourceProvenance).toBe("modelled-fallback");
    expect(data.wind.sourceStatus).toBe("cached");
    expect(data.solar.confidenceTier).toBe("T3-modelled");
    expect(data.solar.sourceProvenance).toBe("modelled-fallback");
    expect(data.solar.sourceStatus).toBe("cached");
  });
});
