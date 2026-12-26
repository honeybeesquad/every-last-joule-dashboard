import { describe, expect, it } from "vitest";
import { buildChinaHainanData } from "../../src/data/china-hainan.json";

describe("china-hainan loader", () => {
  it("returns T3 solar fallback data", async () => {
    const data = await buildChinaHainanData();
    expect(data.solar.regionId).toBe("china-hainan");
    expect(data.wind.regionId).toBe("china-hainan-wind");
    expect(data.solar.profile).toHaveLength(24);
    expect(data.solar.confidenceTier).toBe("T3-modelled");
    expect(data.solar.latestProfile).toBeNull();
    expect(Math.min(...data.solar.profile)).toBeCloseTo(0, 8);
  });
});
