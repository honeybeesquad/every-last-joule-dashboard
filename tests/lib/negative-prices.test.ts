import { describe, expect, it } from "vitest";
import { negativePriceRegion } from "../../src/lib/negative-prices.js";

const HOUR = 3_600_000;
const START = Date.parse("2026-05-01T00:00:00Z");
const NOW = new Date("2026-05-31T01:30:00Z");

/** 30 days by the hour, with a value for each hour of the day. */
const month = (value: (hour: number, day: number) => number) =>
  new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, value(i % 24, Math.floor(i / 24))]));

const RATES = { lossPerMWh: 0.25, annualWasteTWh: 2 };

const build = (price: Map<number, number>, output = month(() => 8_000)) =>
  negativePriceRegion("somewhere-solar", { output, price, ...RATES }, "A note.", { now: NOW, staleAfterDays: 3 });

describe("negativePriceRegion", () => {
  it("loses a share of the output in the hours with a negative price, and nothing in the others", () => {
    // Noon and one o'clock on every third day.
    const region = build(month((hour, day) => (day % 3 === 0 && (hour === 12 || hour === 13) ? -5 : 60)));
    expect(region.totalTWh).toBeCloseTo((20 * 8_000 * 0.25) / 1e6, 12);
    // Over 30 days, noon loses 2 GW on ten of them.
    expect(region.profile[12]).toBeCloseTo(2 / 3, 12);
    expect(region.profile[11]).toBe(0);
    expect(region.peakGW).toBeCloseTo(2 / 3, 12);
    expect(region.sourceNote).toBe("20 of the 720 hours had a negative price. A note.");
  });

  it("gives the output beside it, and says that the two make no share", () => {
    const region = build(month(() => 60));
    expect(region.generationTotalTWh).toBeCloseTo((720 * 8_000) / 1e6, 12);
    expect(region.generationProfile).toEqual(Array(24).fill(8));
    expect(region.generationBasis).toBe("anchor-implied");
  });

  it("explains a month without a negative price, and still gives the year's waste", () => {
    const region = build(month(() => 0));
    expect([region.totalTWh, region.peakGW, region.annualWasteTWh]).toEqual([0, 0, 2]);
    expect(region.sourceNote).toBe("No hour of these 30 days had a negative price, so nothing was cut for that reason. A note.");
  });

  it("leaves out an hour that has no price or no output, and refuses a window with too few", () => {
    const price = month(() => -5);
    const output = month(() => 8_000);
    price.delete(START + 100 * HOUR);
    output.delete(START + 200 * HOUR);
    expect(build(price, output).totalTWh).toBeCloseTo((718 * 8_000 * 0.25) / 1e6, 12);
    for (let i = 0; i < 100; i++) price.delete(START + i * HOUR);
    expect(() => build(price, output)).toThrow("somewhere-solar: 618 hours of data in 30 days, and a 30-day total needs 660");
  });

  it("is degraded when either feed has stopped", () => {
    const price = month(() => 60);
    for (let i = 670; i < 720; i++) price.delete(START + i * HOUR);
    expect(build(price)).toMatchObject({ sourceStatus: "live", lastUpdated: "2026-05-28T21:00:00.000Z" });
    const late = negativePriceRegion(
      "somewhere-solar",
      { output: month(() => 8_000), price, ...RATES },
      "A note.",
      { now: new Date("2026-06-02T01:30:00Z"), staleAfterDays: 3 },
    );
    expect(late.sourceStatus).toBe("degraded");
  });
});
