import { describe, expect, it } from "vitest";
import { buildChinaShanghaiData } from "../../src/data/china-shanghai.json";

describe("china-shanghai loader", () => {
  it("returns T3 solar fallback data", async () => {
    const data = await buildChinaShanghaiData();
    expect(data.solar.regionId).toBe("china-shanghai");
    expect(data.wind.regionId).toBe("china-shanghai-wind");
    expect(data.solar.profile).toHaveLength(24);
    expect(data.solar.confidenceTier).toBe("T3-modelled");
    expect(data.solar.latestProfile).toBeNull();
    expect(Math.min(...data.solar.profile)).toBeCloseTo(0, 8);
  });
});
