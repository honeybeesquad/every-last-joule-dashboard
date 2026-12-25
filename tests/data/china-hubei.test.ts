import { describe, expect, it } from "vitest";
import { buildChinaHubeiData } from "../../src/data/china-hubei.json";

describe("china-hubei loader", () => {
  it("returns wind and solar", async () => {
    const data = await buildChinaHubeiData();
    expect(data.wind.regionId).toBe("china-hubei-wind");
    expect(data.solar.regionId).toBe("china-hubei-solar");
    expect(data.wind.confidenceTier).toBe("T3-modelled");
    expect(data.wind.sourceProvenance).toBe("modelled-fallback");
    expect(data.wind.sourceStatus).toBe("cached");
    expect(data.solar.confidenceTier).toBe("T3-modelled");
    expect(data.solar.sourceProvenance).toBe("modelled-fallback");
    expect(data.solar.sourceStatus).toBe("cached");
  });
});
