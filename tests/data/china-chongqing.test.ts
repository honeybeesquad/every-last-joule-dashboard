import { describe, expect, it } from "vitest";
import { buildChinaChongqingData } from "../../src/data/china-chongqing.json";

describe("china-chongqing loader", () => {
  it("returns solar", async () => {
    const data = await buildChinaChongqingData();
    expect(data.solar.regionId).toBe("china-chongqing-solar");
    expect(data.wind.regionId).toBe("china-chongqing-wind");
    expect(data.solar.confidenceTier).toBe("T3-modelled");
  });
});
