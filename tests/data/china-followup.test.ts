import { describe, expect, it } from "vitest";
import { buildQinghaiData } from "../../src/data/qinghai.json";
import { buildYunnanData } from "../../src/data/yunnan.json";
import { buildChinaShandongData } from "../../src/data/china-shandong.json";

// The store (data/china-anchors.json) carries refreshed 2026 anchors for these
// regions, so each loads as T3-modelled. china-anchor-coverage.test.ts checks
// every region's total against the store.
describe("China loader anchor refresh (post-PR #815 follow-up)", () => {
  it("qinghai consumes the refreshed store, stays T3-modelled", async () => {
    const d = await buildQinghaiData();
    expect(d.wind.confidenceTier).toBe("T3-modelled");
    expect(d.wind.sourceProvenance).toBe("modelled-fallback");
    expect(d.wind.sourceStatus).toBe("cached");
    expect(d.wind.peakGW).toBeGreaterThanOrEqual(d.wind.uncertaintyLowGW ?? 0);
    expect(d.wind.peakGW).toBeLessThanOrEqual(d.wind.uncertaintyHighGW ?? 0);
  });

  it("yunnan consumes the refreshed store, stays T3-modelled", async () => {
    const d = await buildYunnanData();
    expect(d.wind.confidenceTier).toBe("T3-modelled");
    expect(d.solar.confidenceTier).toBe("T3-modelled");
  });

  it("shandong wind + solar both consume the refreshed store", async () => {
    const d = await buildChinaShandongData();
    expect(d.solar.confidenceTier).toBe("T3-modelled");
    expect(d.wind.confidenceTier).toBe("T3-modelled");
  });
});
