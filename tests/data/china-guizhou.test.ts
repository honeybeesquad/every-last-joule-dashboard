import { describe, expect, it } from "vitest";
import { buildChinaGuizhouData } from "../../src/data/china-guizhou.json";

describe("china-guizhou loader", () => {
  it("returns solar", async () => {
    const data = await buildChinaGuizhouData();
    expect(data.solar.regionId).toBe("china-guizhou-solar");
    expect(data.wind.regionId).toBe("china-guizhou-wind");
    expect(data.solar.confidenceTier).toBe("T3-modelled");
  });
});
