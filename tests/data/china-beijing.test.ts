import { describe, expect, it } from "vitest";
import { buildChinaBeijingData } from "../../src/data/china-beijing.json";

describe("china-beijing loader", () => {
  it("returns T3 solar fallback data", async () => {
    const data = await buildChinaBeijingData();
    expect(data.solar.regionId).toBe("china-beijing");
    expect(data.wind.regionId).toBe("china-beijing-wind");
    expect(data.solar.profile).toHaveLength(24);
    expect(data.solar.confidenceTier).toBe("T3-modelled");
    expect(data.solar.latestProfile).toBeNull();
    expect(Math.min(...data.solar.profile)).toBeCloseTo(0, 8);
  });
});
