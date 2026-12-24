import { describe, expect, it } from "vitest";
import { buildTibetData } from "../../src/data/tibet.json";

describe("tibet loader", () => {
  it("returns per-fuel data with wind and solar entries, refreshed from the store", async () => {
    const data = await buildTibetData();
    expect(data.wind.regionId).toBe("tibet-wind");
    expect(data.solar.regionId).toBe("tibet-solar");
    expect(data.wind.profile).toHaveLength(24);
    expect(data.solar.profile).toHaveLength(24);
    expect(data.wind.latestProfile).toBeNull();
    expect(data.solar.latestProfile).toBeNull();
    // Refreshed anchor (data/china-anchors.json) replaces the hardcoded fallback.
    expect(data.wind.confidenceTier).toBe("T3-modelled");
    expect(data.solar.confidenceTier).toBe("T3-modelled");
  });
});
